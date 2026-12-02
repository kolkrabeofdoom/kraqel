//! Transaktionales Repository für Kapitel, Szenen und versionierte Editorinhalte.

use std::{
    collections::BTreeSet,
    error::Error,
    fmt,
    time::{SystemTime, UNIX_EPOCH},
};

use kraqel_domain::{
    DocumentKind, DocumentNode, EDITOR_DOCUMENT_VERSION, EditorDocument, EntityId, ProjectId,
};
use rusqlite::{Connection, OptionalExtension, Transaction, params};
use serde_json::{Value, json};

use crate::{Database, StorageError};

mod copy_receipt;
mod copying;
pub(crate) use copy_receipt::COPY_RECEIPT_SCHEMA;
pub use copying::ManuscriptPlacement;
mod deletion;
pub use deletion::DeletePreview;
mod search;
pub use search::ManuscriptTextMatches;

pub(crate) const MAX_EDITOR_DOCUMENT_BYTES: usize = 5 * 1024 * 1024;

/// Requested change to a reviewed native project outline.
#[derive(Clone, Copy)]
pub enum OutlineMove {
    Earlier,
    Later,
    /// Final zero-based position in the selected list of siblings.
    AtIndex(usize),
    AppendToChapter(EntityId),
    /// Final zero-based position in the reviewed destination chapter.
    IntoChapterAt(EntityId, usize),
}

/// Vollständiger gespeicherter Dokumentstand.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredDocument {
    /// Baum- und Revisionsmetadaten.
    pub node: DocumentNode,
    /// Versionierter Tiptap-Inhalt.
    pub content: EditorDocument,
    /// Für Suche und Wortzählung abgeleiteter Klartext.
    pub plain_text: String,
}

/// Kapitel einer vollständig geprüften neuen Manuskriptkopie, ohne Quellkennungen.
pub struct ImportedChapter {
    /// Unveränderter Titel, einschließlich eines leeren Titels.
    pub title: String,
    /// Geordnete Szenen mit unverändertem Titel und versioniertem Editorinhalt.
    pub scenes: Vec<(String, EditorDocument)>,
}

/// Fachlich unterscheidbare Fehler des Dokument-Repositorys.
#[derive(Debug)]
pub enum DocumentError {
    /// Titel oder Editorinhalt verletzt den öffentlichen Vertrag.
    InvalidInput,
    /// Ein Kapitel darf keinen Elternknoten besitzen.
    ChapterMustBeRoot,
    /// Eine Szene benötigt ein vorhandenes Kapitel desselben Projekts.
    InvalidParent,
    /// Projekt oder Dokument wurde nicht gefunden.
    NotFound,
    /// Der gespeicherte Stand wurde seit dem Laden verändert.
    RevisionConflict,
    /// Gespeicherte Daten verletzen den erwarteten internen Vertrag.
    InvalidStoredData,
    /// SQLite- oder Verbindungsfehler der Speicherschicht.
    Storage(StorageError),
    /// Die Systemzeit liegt vor der Unix-Epoche.
    InvalidSystemTime,
}

impl fmt::Display for DocumentError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidInput => formatter.write_str("Die Dokumentdaten sind ungültig."),
            Self::ChapterMustBeRoot => {
                formatter.write_str("Kapitel müssen auf der Wurzelebene liegen.")
            }
            Self::InvalidParent => {
                formatter.write_str("Die Szene benötigt ein vorhandenes Kapitel.")
            }
            Self::NotFound => formatter.write_str("Das Dokument wurde nicht gefunden."),
            Self::RevisionConflict => {
                formatter.write_str("Das Dokument wurde zwischenzeitlich verändert.")
            }
            Self::InvalidStoredData => {
                formatter.write_str("Gespeicherte Dokumentdaten sind ungültig.")
            }
            Self::Storage(error) => error.fmt(formatter),
            Self::InvalidSystemTime => formatter.write_str("Die Systemzeit ist ungültig."),
        }
    }
}

impl Error for DocumentError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            Self::Storage(error) => Some(error),
            Self::InvalidInput
            | Self::ChapterMustBeRoot
            | Self::InvalidParent
            | Self::NotFound
            | Self::RevisionConflict
            | Self::InvalidStoredData
            | Self::InvalidSystemTime => None,
        }
    }
}

impl From<rusqlite::Error> for DocumentError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Storage(StorageError::from(error))
    }
}

impl From<StorageError> for DocumentError {
    fn from(error: StorageError) -> Self {
        Self::Storage(error)
    }
}

#[derive(Clone, Copy)]
pub(crate) enum SaveGuard<'a> {
    Any,
    Prose,
    ExactProse(&'a EditorDocument),
}

/// Repository über einer bereits verwalteten Projektdatenbank.
pub struct DocumentRepository<'database> {
    database: &'database mut Database,
}

impl<'database> DocumentRepository<'database> {
    /// Befüllt ausschließlich ein leeres Projekt in einer einzigen Transaktion.
    /// Neue Kennungen werden lokal vergeben; Titel werden nicht getrimmt oder ersetzt.
    ///
    /// # Errors
    /// Lehnt nichtleere Projekte, ungültige Inhalte und überschrittene Speichergrenzen ab.
    pub fn import_manuscript(
        &mut self,
        project_id: ProjectId,
        chapters: &[ImportedChapter],
    ) -> Result<(), DocumentError> {
        let timestamp = current_timestamp()?;
        let transaction = self.database.transaction()?;
        validate_project_and_parent(&transaction, project_id, None, DocumentKind::Chapter)?;
        let count: i64 = transaction.query_row(
            "SELECT COUNT(*) FROM document WHERE project_id = ?1",
            [project_id.to_string()],
            |row| row.get(0),
        )?;
        if count != 0 {
            return Err(DocumentError::InvalidInput);
        }
        let mut nodes = 0;
        for (position, chapter) in chapters.iter().enumerate() {
            let chapter_id = EntityId::new();
            let chapter_content = empty_editor_document();
            let entries = std::iter::once((
                chapter_id,
                None,
                DocumentKind::Chapter,
                position,
                &chapter.title,
                &chapter_content,
            ))
            .chain(chapter.scenes.iter().enumerate().map(
                |(position, (title, content))| {
                    (
                        EntityId::new(),
                        Some(chapter_id),
                        DocumentKind::Scene,
                        position,
                        title,
                        content,
                    )
                },
            ));
            for (id, parent, kind, position, title, content) in entries {
                nodes += 1;
                if nodes > 4096 {
                    return Err(DocumentError::InvalidInput);
                }
                validate_imported_title(title)?;
                validate_content(content)?;
                crate::require_editor_schema(&transaction, content.version)?;
                let json =
                    serde_json::to_string(content).map_err(|_| DocumentError::InvalidInput)?;
                if json.len() > MAX_EDITOR_DOCUMENT_BYTES {
                    return Err(DocumentError::InvalidInput);
                }
                transaction.execute(
                    "INSERT INTO document (id, project_id, parent_id, kind, title, position, revision,
                     content_json, plain_text, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, ?8, ?9, ?9)",
                    params![id.to_string(), project_id.to_string(), parent.map(|p| p.to_string()),
                        kind_name(kind), title, i64::try_from(position).map_err(|_| DocumentError::InvalidInput)?,
                        json, plain_text(content), timestamp],
                )?;
            }
        }
        transaction.commit()?;
        Ok(())
    }

    /// Bindet das Repository an eine Projektdatenbank.
    pub const fn new(database: &'database mut Database) -> Self {
        Self { database }
    }

    /// Listet alle Baumknoten mit stabiler Reihenfolge nach Elternknoten, Position und UUID.
    ///
    /// # Errors
    ///
    /// Liefert einen Fehler bei SQLite-Problemen oder ungültigen gespeicherten Werten.
    pub fn list(&self, project_id: ProjectId) -> Result<Vec<DocumentNode>, DocumentError> {
        list_nodes(self.database.connection(), project_id)
    }

    /// Lädt einen vollständigen Kapitel- oder Szenenstand.
    ///
    /// # Errors
    ///
    /// Liefert `NotFound`, wenn der Knoten nicht zum Projekt gehört, sowie einen Fehler bei
    /// ungültigen gespeicherten Daten.
    pub fn load(
        &self,
        project_id: ProjectId,
        document_id: EntityId,
    ) -> Result<StoredDocument, DocumentError> {
        let raw = self
            .database
            .connection()
            .query_row(
                "SELECT id, project_id, parent_id, kind, title, position, revision,
                        content_json, plain_text
                 FROM document WHERE project_id = ?1 AND id = ?2",
                params![project_id.to_string(), document_id.to_string()],
                |row| {
                    Ok((
                        RawDocumentNode {
                            id: row.get(0)?,
                            project_id: row.get(1)?,
                            parent_id: row.get(2)?,
                            kind: row.get(3)?,
                            title: row.get(4)?,
                            position: row.get(5)?,
                            revision: row.get(6)?,
                        },
                        row.get::<_, String>(7)?,
                        row.get::<_, String>(8)?,
                    ))
                },
            )
            .optional()?
            .ok_or(DocumentError::NotFound)?;
        let node = raw.0.parse()?;
        let content: EditorDocument =
            serde_json::from_str(&raw.1).map_err(|_| DocumentError::InvalidStoredData)?;
        validate_content(&content).map_err(|_| DocumentError::InvalidStoredData)?;
        Ok(StoredDocument {
            node,
            content,
            plain_text: raw.2,
        })
    }

    /// Reads only the confirmed document bodies from one SQLite snapshot. A scene's
    /// parent contributes its heading metadata, never its editor contents.
    ///
    /// # Errors
    /// Refuses a project name, selected subtree or revision that changed since confirmation.
    pub fn load_export_snapshot(
        &self,
        project: ProjectId,
        project_name: &str,
        expected: &[DocumentNode],
        chapter_headings_only: bool,
        select: impl FnOnce(&[DocumentNode]) -> Option<Vec<DocumentNode>>,
    ) -> Result<Vec<EditorDocument>, DocumentError> {
        let tx = self.database.connection().unchecked_transaction()?;
        let project_matches: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM project WHERE id = ?1 AND name = ?2)",
            params![project.to_string(), project_name],
            |r| r.get(0),
        )?;
        let outline = list_nodes(&tx, project)?;
        if !project_matches || select(&outline).as_deref() != Some(expected) {
            return Err(DocumentError::RevisionConflict);
        }
        let mut contents = Vec::with_capacity(expected.len());
        {
            let mut body = tx.prepare(
                "SELECT content_json FROM document WHERE project_id = ?1 AND id = ?2
                 AND length(CAST(content_json AS BLOB)) <= ?3",
            )?;
            let limit = i64::try_from(MAX_EDITOR_DOCUMENT_BYTES)
                .map_err(|_| DocumentError::InvalidInput)?;
            for node in expected {
                if chapter_headings_only && node.kind == DocumentKind::Chapter {
                    if node.parent_id.is_some() {
                        return Err(DocumentError::InvalidParent);
                    }
                    contents.push(empty_editor_document());
                } else {
                    let json: String = body
                        .query_row(
                            params![project.to_string(), node.id.to_string(), limit],
                            |r| r.get(0),
                        )
                        .optional()?
                        .ok_or(DocumentError::InvalidStoredData)?;
                    let document = serde_json::from_str(&json)
                        .map_err(|_| DocumentError::InvalidStoredData)?;
                    validate_content(&document).map_err(|_| DocumentError::InvalidStoredData)?;
                    contents.push(document);
                }
            }
        }
        tx.commit()?;
        Ok(contents)
    }

    /// Erstellt ein Kapitel oder eine Szene an der letzten stabilen Geschwisterposition.
    ///
    /// # Errors
    ///
    /// Liefert einen Fehler bei ungültigem Titel, unzulässigem Elternknoten, fehlendem Projekt oder
    /// fehlgeschlagener Transaktion.
    pub fn create(
        &mut self,
        project_id: ProjectId,
        parent_id: Option<EntityId>,
        kind: DocumentKind,
        title: &str,
    ) -> Result<DocumentNode, DocumentError> {
        validate_title(title)?;
        let transaction = self.database.transaction()?;
        validate_project_and_parent(&transaction, project_id, parent_id, kind)?;

        let position: i64 = transaction.query_row(
            "SELECT COALESCE(MAX(position) + 1, 0) FROM document
             WHERE project_id = ?1 AND parent_id IS ?2",
            params![project_id.to_string(), parent_id.map(|id| id.to_string())],
            |row| row.get(0),
        )?;
        let id = EntityId::new();
        let timestamp = current_timestamp()?;
        let content = empty_editor_document();
        let content_json =
            serde_json::to_string(&content).map_err(|_| DocumentError::InvalidInput)?;
        transaction.execute(
            "INSERT INTO document (
                id, project_id, parent_id, kind, title, position, revision,
                content_json, plain_text, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, '', ?8, ?8)",
            params![
                id.to_string(),
                project_id.to_string(),
                parent_id.map(|parent| parent.to_string()),
                kind_name(kind),
                title.trim(),
                position,
                content_json,
                timestamp
            ],
        )?;
        transaction.commit()?;

        Ok(DocumentNode {
            id,
            project_id,
            parent_id,
            kind,
            title: title.trim().to_owned(),
            position: u32::try_from(position).map_err(|_| DocumentError::InvalidStoredData)?,
            revision: 0,
        })
    }

    /// Erstellt eine Szene samt Inhalt atomar an der letzten Geschwisterposition.
    ///
    /// # Errors
    ///
    /// Liefert einen Fehler bei ungültigem Titel oder Inhalt, unzulässigem Elternknoten,
    /// fehlendem Projekt oder fehlgeschlagener Transaktion.
    pub fn create_scene_with_content(
        &mut self,
        project_id: ProjectId,
        parent_id: EntityId,
        title: &str,
        content: &EditorDocument,
    ) -> Result<DocumentNode, DocumentError> {
        let transaction = self.database.transaction()?;
        let (node, _) = insert_scene_content(
            &transaction,
            project_id,
            parent_id,
            EntityId::new(),
            title,
            content,
        )?;
        transaction.commit()?;
        Ok(node)
    }

    /// Speichert einen veralteten lokalen Entwurf als eigenständige Szene im aktuellen Quellkapitel.
    ///
    /// # Errors
    /// Der Quellstand muss neuer sein als die Entwurfsbasis. Eine belegte Zielkennung,
    /// ungültige Inhalte oder eine fehlende Quellszene brechen die Transaktion ab.
    pub fn save_conflict_copy(
        &mut self,
        project_id: ProjectId,
        source_id: EntityId,
        expected_revision: u64,
        copy_id: EntityId,
        content: EditorDocument,
    ) -> Result<StoredDocument, DocumentError> {
        let transaction = self.database.transaction()?;
        let source = load_node(&transaction, project_id, source_id)?;
        if source.kind != DocumentKind::Scene || source.revision <= expected_revision {
            return Err(DocumentError::RevisionConflict);
        }
        let parent = source.parent_id.ok_or(DocumentError::InvalidStoredData)?;
        let title = conflict_copy_title(&transaction, project_id, parent, &source.title)?;
        let (node, plain_text) =
            insert_scene_content(&transaction, project_id, parent, copy_id, &title, &content)?;
        transaction.commit()?;
        Ok(StoredDocument {
            node,
            content,
            plain_text,
        })
    }

    /// Speichert eine Szene nur dann, wenn ihre erwartete Revision noch aktuell ist.
    ///
    /// Der Klartext wird serverseitig aus dem Tiptap-JSON abgeleitet und zusammen mit Inhalt,
    /// Revision und FTS-Triggern in einer Transaktion geschrieben.
    ///
    /// # Errors
    ///
    /// Liefert einen Validierungs-, Nicht-gefunden- oder Revisionskonflikt sowie SQLite-Fehler.
    pub fn save_scene(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        expected_revision: u64,
        content: &EditorDocument,
    ) -> Result<u64, DocumentError> {
        self.save_content(
            project_id,
            document_id,
            expected_revision,
            content,
            SaveGuard::Any,
        )
    }

    /// V1-Schreibzug. Auch eine gültige Prosa-Anfrage darf keine vorhandene v2-Szene ersetzen.
    ///
    /// # Errors
    /// Lehnt unzulässigen Bestand, Revision oder Inhalt atomar ab.
    pub fn save_prose_scene(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        expected_revision: u64,
        content: &EditorDocument,
    ) -> Result<u64, DocumentError> {
        if content.version != EDITOR_DOCUMENT_VERSION {
            return Err(DocumentError::InvalidInput);
        }
        self.save_content(
            project_id,
            document_id,
            expected_revision,
            content,
            SaveGuard::Prose,
        )
    }

    pub(crate) fn save_content(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        expected_revision: u64,
        content: &EditorDocument,
        guard: SaveGuard<'_>,
    ) -> Result<u64, DocumentError> {
        validate_content(content)?;
        let content_json =
            serde_json::to_string(content).map_err(|_| DocumentError::InvalidInput)?;
        if content_json.len() > MAX_EDITOR_DOCUMENT_BYTES {
            return Err(DocumentError::InvalidInput);
        }
        let plain_text = plain_text(content);
        let next_revision = expected_revision
            .checked_add(1)
            .ok_or(DocumentError::InvalidInput)?;
        let timestamp = current_timestamp()?;
        let transaction = self.database.transaction()?;
        if let SaveGuard::ExactProse(expected) = guard {
            let stored: Option<String> = transaction.query_row(
                "SELECT content_json FROM document WHERE project_id = ?1 AND id = ?2 AND revision = ?3 AND kind = 'scene'",
                params![project_id.to_string(), document_id.to_string(), i64::try_from(expected_revision).map_err(|_| DocumentError::InvalidInput)?],
                |row| row.get(0),
            ).optional()?;
            let stored: EditorDocument =
                serde_json::from_str(stored.as_deref().ok_or(DocumentError::RevisionConflict)?)
                    .map_err(|_| DocumentError::InvalidStoredData)?;
            if &stored != expected {
                return Err(DocumentError::RevisionConflict);
            }
        }
        crate::require_editor_schema(&transaction, content.version)?;
        let changed = transaction.execute(
            "UPDATE document
             SET content_json = ?1, plain_text = ?2, revision = ?3, updated_at = ?4
             WHERE project_id = ?5 AND id = ?6 AND kind = 'scene' AND revision = ?7
             AND (NOT ?8 OR json_extract(content_json,'$.version') = 1)",
            params![
                content_json,
                plain_text,
                i64::try_from(next_revision).map_err(|_| DocumentError::InvalidInput)?,
                timestamp,
                project_id.to_string(),
                document_id.to_string(),
                i64::try_from(expected_revision).map_err(|_| DocumentError::InvalidInput)?,
                !matches!(guard, SaveGuard::Any)
            ],
        )?;
        if changed == 0 {
            let exists: bool = transaction.query_row(
                "SELECT EXISTS(
                    SELECT 1 FROM document
                    WHERE project_id = ?1 AND id = ?2 AND kind = 'scene'
                 )",
                params![project_id.to_string(), document_id.to_string()],
                |row| row.get(0),
            )?;
            return Err(if exists {
                DocumentError::RevisionConflict
            } else {
                DocumentError::NotFound
            });
        }
        transaction.commit()?;
        Ok(next_revision)
    }

    /// Benennt ein Kapitel oder eine Szene nur vom zuletzt angezeigten Titel aus um.
    ///
    /// Die Inhaltsrevision bleibt unverändert, damit eine reine Metadatenänderung keinen laufenden
    /// Autosave verfälscht. Der erwartete Titel bildet dafür einen eigenen Compare-and-swap-Schutz.
    ///
    /// # Errors
    ///
    /// Liefert `RevisionConflict`, wenn der Titel zwischenzeitlich geändert wurde.
    pub fn rename(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        expected_title: &str,
        title: &str,
    ) -> Result<DocumentNode, DocumentError> {
        self.rename_checked(project_id, document_id, expected_title, None, title)
    }

    /// Renames the displayed node only while its title and place in the project tree still match.
    ///
    /// # Errors
    /// Returns a conflict if another operation renamed or moved the selected node.
    pub fn rename_selected(
        &mut self,
        selected: &DocumentNode,
        title: &str,
    ) -> Result<DocumentNode, DocumentError> {
        self.rename_checked(
            selected.project_id,
            selected.id,
            &selected.title,
            Some((selected.kind, selected.parent_id)),
            title,
        )
    }

    /// Renames a scene only while its reviewed chapter and title still match.
    ///
    /// # Errors
    /// Returns a conflict if another operation renamed, moved or removed the scene.
    pub fn rename_scene_in_chapter(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        chapter_id: EntityId,
        expected_title: &str,
        title: &str,
    ) -> Result<DocumentNode, DocumentError> {
        self.rename_checked(
            project_id,
            document_id,
            expected_title,
            Some((DocumentKind::Scene, Some(chapter_id))),
            title,
        )
        .map_err(|error| match error {
            DocumentError::NotFound => DocumentError::RevisionConflict,
            other => other,
        })
    }

    fn rename_checked(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        expected_title: &str,
        location: Option<(DocumentKind, Option<EntityId>)>,
        title: &str,
    ) -> Result<DocumentNode, DocumentError> {
        validate_imported_title(expected_title)?;
        validate_title(title)?;
        let title = title.trim();
        let timestamp = current_timestamp()?;
        let transaction = self.database.transaction()?;
        let mut node = load_node(&transaction, project_id, document_id)?;
        if node.title != expected_title
            || location.is_some_and(|p| p != (node.kind, node.parent_id))
        {
            return Err(DocumentError::RevisionConflict);
        }
        let changed = transaction.execute(
            "UPDATE document SET title = ?1, updated_at = ?2
             WHERE project_id = ?3 AND id = ?4 AND title = ?5",
            params![
                title,
                timestamp,
                project_id.to_string(),
                document_id.to_string(),
                expected_title
            ],
        )?;
        if changed != 1 {
            return Err(DocumentError::RevisionConflict);
        }
        transaction.commit()?;
        title.clone_into(&mut node.title);
        Ok(node)
    }

    /// Ordnet genau eine vollständige Geschwisterliste atomar neu.
    ///
    /// # Errors
    ///
    /// Liefert `RevisionConflict`, wenn sich Reihenfolge oder Menge seit der Anzeige geändert haben,
    /// sowie `InvalidInput` bei Duplikaten oder fremden Kennungen.
    pub fn reorder(
        &mut self,
        project_id: ProjectId,
        parent_id: Option<EntityId>,
        expected_order: &[EntityId],
        ordered_ids: &[EntityId],
    ) -> Result<(), DocumentError> {
        if expected_order.len() != ordered_ids.len()
            || expected_order
                .iter()
                .copied()
                .collect::<BTreeSet<_>>()
                .len()
                != expected_order.len()
            || ordered_ids.iter().copied().collect::<BTreeSet<_>>().len() != ordered_ids.len()
            || expected_order.iter().copied().collect::<BTreeSet<_>>()
                != ordered_ids.iter().copied().collect::<BTreeSet<_>>()
        {
            return Err(DocumentError::InvalidInput);
        }
        let timestamp = current_timestamp()?;
        let transaction = self.database.transaction()?;
        validate_reorder_parent(&transaction, project_id, parent_id)?;
        let current = sibling_ids(&transaction, project_id, parent_id)?;
        if current != expected_order {
            return Err(DocumentError::RevisionConflict);
        }
        write_order(&transaction, project_id, parent_id, ordered_ids, &timestamp)?;
        transaction.commit()?;
        Ok(())
    }

    /// Moves a document only if the reviewed outline still matches inside the write transaction.
    /// Text-only edits do not invalidate structural decisions.
    ///
    /// # Errors
    /// Rejects stale outlines, invalid destinations and movement beyond a list boundary.
    pub fn move_in_outline(
        &mut self,
        project_id: ProjectId,
        expected: &[DocumentNode],
        selected: EntityId,
        direction: OutlineMove,
    ) -> Result<(), DocumentError> {
        let transaction = self.database.transaction()?;
        let current = list_nodes(&transaction, project_id)?;
        if !matches_reviewed_outline(current.iter(), expected) {
            return Err(DocumentError::RevisionConflict);
        }
        let node = current
            .iter()
            .find(|n| n.id == selected)
            .ok_or(DocumentError::NotFound)?;
        let timestamp = current_timestamp()?;
        match direction {
            OutlineMove::AppendToChapter(target) => {
                place_scene(&transaction, node, target, None, &timestamp)?;
            }
            OutlineMove::IntoChapterAt(target, index) => {
                place_scene(&transaction, node, target, Some(index), &timestamp)?;
            }
            OutlineMove::Earlier | OutlineMove::Later | OutlineMove::AtIndex(_) => {
                let mut siblings: Vec<_> = current
                    .iter()
                    .filter(|n| n.parent_id == node.parent_id)
                    .map(|n| n.id)
                    .collect();
                let index = siblings
                    .iter()
                    .position(|id| *id == selected)
                    .ok_or(DocumentError::NotFound)?;
                let target = match direction {
                    OutlineMove::Earlier => index.checked_sub(1),
                    OutlineMove::AtIndex(target) => Some(target),
                    _ => index.checked_add(1),
                }
                .filter(|target| *target < siblings.len())
                .ok_or(DocumentError::InvalidInput)?;
                if index == target {
                    transaction.commit()?;
                    return Ok(());
                }
                siblings.remove(index);
                siblings.insert(target, selected);
                write_order(
                    &transaction,
                    project_id,
                    node.parent_id,
                    &siblings,
                    &timestamp,
                )?;
            }
        }
        transaction.commit()?;
        Ok(())
    }

    /// Löscht den exakt angezeigten Dokumentstand samt deklarierter Kindliste.
    ///
    /// Kapitelkinder und fachliche Referenzen werden durch die dokumentierten SQLite-Regeln
    /// kaskadiert. Eine neue Revision, Umbenennung oder abweichende Kindliste verhindert das
    /// Löschen.
    ///
    /// # Errors
    ///
    /// Liefert `RevisionConflict` bei einem veralteten Stand und `InvalidInput`, wenn für eine Szene
    /// Kinder angegeben werden.
    pub fn delete(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        expected_title: &str,
        expected_revision: u64,
        expected_children: &[(EntityId, &str, u64)],
    ) -> Result<(), DocumentError> {
        self.delete_checked(
            project_id,
            document_id,
            expected_title,
            expected_revision,
            expected_children,
            None,
        )
    }

    /// Deletes the reviewed scene only while it belongs to the reviewed chapter.
    ///
    /// # Errors
    /// Returns a conflict when the title, revision or chapter has changed.
    pub fn delete_scene_in_chapter(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        chapter_id: EntityId,
        expected_title: &str,
        expected_revision: u64,
    ) -> Result<(), DocumentError> {
        self.delete_checked(
            project_id,
            document_id,
            expected_title,
            expected_revision,
            &[],
            Some(chapter_id),
        )
    }

    fn delete_checked(
        &mut self,
        project_id: ProjectId,
        document_id: EntityId,
        expected_title: &str,
        expected_revision: u64,
        expected_children: &[(EntityId, &str, u64)],
        expected_parent: Option<EntityId>,
    ) -> Result<(), DocumentError> {
        validate_imported_title(expected_title)?;
        let transaction = self.database.transaction()?;
        let node = load_node(&transaction, project_id, document_id)?;
        if node.title != expected_title
            || node.revision != expected_revision
            || expected_parent.is_some_and(|parent| {
                node.kind != DocumentKind::Scene || node.parent_id != Some(parent)
            })
        {
            return Err(DocumentError::RevisionConflict);
        }
        if node.kind == DocumentKind::Scene && !expected_children.is_empty() {
            return Err(DocumentError::InvalidInput);
        }
        {
            let mut statement = transaction.prepare(
                "SELECT id, title, revision FROM document
                 WHERE project_id = ?1 AND parent_id = ?2 ORDER BY position, id",
            )?;
            let mut rows =
                statement.query(params![project_id.to_string(), document_id.to_string()])?;
            for &(id, title, revision) in expected_children {
                let row = rows.next()?.ok_or(DocumentError::RevisionConflict)?;
                if row.get::<_, String>(0)? != id.to_string()
                    || row.get::<_, String>(1)? != title
                    || u64::try_from(row.get::<_, i64>(2)?).ok() != Some(revision)
                {
                    return Err(DocumentError::RevisionConflict);
                }
            }
            if rows.next()?.is_some() {
                return Err(DocumentError::RevisionConflict);
            }
        }
        delete_node(&transaction, &node)?;
        transaction.commit()?;
        Ok(())
    }
}

fn conflict_copy_title(
    transaction: &Transaction<'_>,
    project: ProjectId,
    chapter: EntityId,
    source_title: &str,
) -> Result<String, DocumentError> {
    let mut statement = transaction.prepare(
        "SELECT title FROM document
         WHERE project_id = ?1 AND parent_id = ?2 AND title GLOB '* (Entwurf*)'",
    )?;
    let occupied: BTreeSet<String> = statement
        .query_map(params![project.to_string(), chapter.to_string()], |row| {
            row.get(0)
        })?
        .collect::<Result<_, _>>()?;
    let base = match source_title.trim() {
        "" => "Ohne Titel",
        title => title,
    };
    let mut number = 1_usize;
    loop {
        let suffix = if number == 1 {
            " (Entwurf)".to_owned()
        } else {
            format!(" (Entwurf {number})")
        };
        let mut title: String = base.chars().take(240 - suffix.len()).collect();
        title.push_str(&suffix);
        if !occupied.contains(&title) {
            return Ok(title);
        }
        number += 1;
    }
}

fn insert_scene_content(
    transaction: &Transaction<'_>,
    project_id: ProjectId,
    parent_id: EntityId,
    id: EntityId,
    title: &str,
    content: &EditorDocument,
) -> Result<(DocumentNode, String), DocumentError> {
    validate_title(title)?;
    validate_content(content)?;
    let content_json = serde_json::to_string(content).map_err(|_| DocumentError::InvalidInput)?;
    if content_json.len() > MAX_EDITOR_DOCUMENT_BYTES {
        return Err(DocumentError::InvalidInput);
    }
    let plain_text = plain_text(content);
    let timestamp = current_timestamp()?;
    crate::require_editor_schema(transaction, content.version)?;
    validate_project_and_parent(
        transaction,
        project_id,
        Some(parent_id),
        DocumentKind::Scene,
    )?;
    let position: i64 = transaction.query_row(
        "SELECT COALESCE(MAX(position) + 1, 0) FROM document
             WHERE project_id = ?1 AND parent_id = ?2",
        params![project_id.to_string(), parent_id.to_string()],
        |row| row.get(0),
    )?;
    let inserted = transaction.execute(
        "INSERT INTO document (
                id, project_id, parent_id, kind, title, position, revision,
                content_json, plain_text, created_at, updated_at
             ) VALUES (?1, ?2, ?3, 'scene', ?4, ?5, 0, ?6, ?7, ?8, ?8) ON CONFLICT(id) DO NOTHING",
        params![
            id.to_string(),
            project_id.to_string(),
            parent_id.to_string(),
            title.trim(),
            position,
            content_json,
            plain_text,
            timestamp
        ],
    )?;
    if inserted != 1 {
        return Err(DocumentError::RevisionConflict);
    }

    Ok((
        DocumentNode {
            id,
            project_id,
            parent_id: Some(parent_id),
            kind: DocumentKind::Scene,
            title: title.trim().to_owned(),
            position: u32::try_from(position).map_err(|_| DocumentError::InvalidStoredData)?,
            revision: 0,
        },
        plain_text,
    ))
}

fn delete_node(transaction: &Transaction<'_>, node: &DocumentNode) -> Result<(), DocumentError> {
    let changed = transaction.execute(
        "DELETE FROM document WHERE project_id = ?1 AND id = ?2 AND title = ?3 AND revision = ?4",
        params![
            node.project_id.to_string(),
            node.id.to_string(),
            node.title,
            i64::try_from(node.revision).map_err(|_| DocumentError::InvalidInput)?
        ],
    )?;
    if changed != 1 {
        return Err(DocumentError::RevisionConflict);
    }
    compact_siblings(transaction, node.project_id, node.parent_id)
}

struct RawDocumentNode {
    id: String,
    project_id: String,
    parent_id: Option<String>,
    kind: String,
    title: String,
    position: i64,
    revision: i64,
}

impl RawDocumentNode {
    fn parse(self) -> Result<DocumentNode, DocumentError> {
        Ok(DocumentNode {
            id: EntityId::parse(&self.id).ok_or(DocumentError::InvalidStoredData)?,
            project_id: ProjectId::parse(&self.project_id)
                .ok_or(DocumentError::InvalidStoredData)?,
            parent_id: match self.parent_id {
                Some(value) => {
                    Some(EntityId::parse(&value).ok_or(DocumentError::InvalidStoredData)?)
                }
                None => None,
            },
            kind: parse_kind(&self.kind)?,
            title: self.title,
            position: u32::try_from(self.position).map_err(|_| DocumentError::InvalidStoredData)?,
            revision: u64::try_from(self.revision).map_err(|_| DocumentError::InvalidStoredData)?,
        })
    }
}

fn matches_reviewed_outline<'a>(
    mut current: impl Iterator<Item = &'a DocumentNode>,
    expected: &[DocumentNode],
) -> bool {
    expected.iter().all(|reviewed| {
        current.next().is_some_and(|node| {
            node.id == reviewed.id
                && node.project_id == reviewed.project_id
                && node.parent_id == reviewed.parent_id
                && node.kind == reviewed.kind
                && node.position == reviewed.position
                && node.title == reviewed.title
        })
    }) && current.next().is_none()
}

fn list_nodes(
    connection: &Connection,
    project_id: ProjectId,
) -> Result<Vec<DocumentNode>, DocumentError> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, parent_id, kind, title, position, revision
             FROM document
             WHERE project_id = ?1
             ORDER BY parent_id IS NOT NULL, parent_id, position, id",
    )?;
    let rows = statement.query_map([project_id.to_string()], |row| {
        Ok(RawDocumentNode {
            id: row.get(0)?,
            project_id: row.get(1)?,
            parent_id: row.get(2)?,
            kind: row.get(3)?,
            title: row.get(4)?,
            position: row.get(5)?,
            revision: row.get(6)?,
        })
    })?;

    rows.map(|row| {
        row.map_err(DocumentError::from)
            .and_then(RawDocumentNode::parse)
    })
    .collect()
}

fn load_node(
    transaction: &Connection,
    project_id: ProjectId,
    document_id: EntityId,
) -> Result<DocumentNode, DocumentError> {
    transaction
        .query_row(
            "SELECT id, project_id, parent_id, kind, title, position, revision
             FROM document WHERE project_id = ?1 AND id = ?2",
            params![project_id.to_string(), document_id.to_string()],
            |row| {
                Ok(RawDocumentNode {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    parent_id: row.get(2)?,
                    kind: row.get(3)?,
                    title: row.get(4)?,
                    position: row.get(5)?,
                    revision: row.get(6)?,
                })
            },
        )
        .optional()?
        .ok_or(DocumentError::NotFound)?
        .parse()
}

fn place_scene(
    transaction: &Transaction<'_>,
    scene: &DocumentNode,
    target: EntityId,
    target_index: Option<usize>,
    timestamp: &str,
) -> Result<(), DocumentError> {
    let source = scene.parent_id.ok_or(DocumentError::InvalidParent)?;
    if scene.kind != DocumentKind::Scene || (source == target && target_index.is_none()) {
        return Err(DocumentError::InvalidParent);
    }
    let project = scene.project_id;
    validate_reorder_parent(transaction, project, Some(target))?;
    let mut order = sibling_ids(transaction, project, Some(target))?;
    if source == target {
        let old_index = order
            .iter()
            .position(|id| *id == scene.id)
            .ok_or(DocumentError::NotFound)?;
        if Some(old_index) == target_index {
            return Ok(());
        }
        order.remove(old_index);
    }
    let index = target_index.unwrap_or(order.len());
    if index > order.len() {
        return Err(DocumentError::InvalidInput);
    }
    if source != target {
        let position: u32 = transaction.query_row(
            "SELECT COALESCE(MAX(position) + 1, 0) FROM document WHERE project_id = ?1 AND parent_id = ?2",
            params![project.to_string(), target.to_string()],
            |row| row.get(0),
        )?;
        let changed = transaction.execute(
            "UPDATE document SET parent_id = ?1, position = ?2, updated_at = ?3
             WHERE project_id = ?4 AND id = ?5 AND parent_id = ?6",
            params![
                target.to_string(),
                position,
                timestamp,
                project.to_string(),
                scene.id.to_string(),
                source.to_string()
            ],
        )?;
        if changed != 1 {
            return Err(DocumentError::RevisionConflict);
        }
        compact_siblings(transaction, project, Some(source))?;
        if index == order.len() {
            return Ok(());
        }
    }
    order.insert(index, scene.id);
    write_order(transaction, project, Some(target), &order, timestamp)
}

fn write_order(
    transaction: &Transaction<'_>,
    project_id: ProjectId,
    parent_id: Option<EntityId>,
    ordered_ids: &[EntityId],
    timestamp: &str,
) -> Result<(), DocumentError> {
    for (position, id) in ordered_ids.iter().enumerate() {
        transaction.execute(
            "UPDATE document SET position = ?1, updated_at = ?2
                 WHERE project_id = ?3 AND id = ?4 AND parent_id IS ?5",
            params![
                i64::try_from(position).map_err(|_| DocumentError::InvalidInput)?,
                timestamp,
                project_id.to_string(),
                id.to_string(),
                parent_id.map(|value| value.to_string())
            ],
        )?;
    }
    Ok(())
}

fn sibling_ids(
    transaction: &Transaction<'_>,
    project_id: ProjectId,
    parent_id: Option<EntityId>,
) -> Result<Vec<EntityId>, DocumentError> {
    let mut statement = transaction.prepare(
        "SELECT id FROM document
         WHERE project_id = ?1 AND parent_id IS ?2
         ORDER BY position, id",
    )?;
    let rows = statement.query_map(
        params![
            project_id.to_string(),
            parent_id.map(|value| value.to_string())
        ],
        |row| row.get::<_, String>(0),
    )?;
    rows.map(|row| {
        row.map_err(DocumentError::from)
            .and_then(|value| EntityId::parse(&value).ok_or(DocumentError::InvalidStoredData))
    })
    .collect()
}

fn validate_reorder_parent(
    transaction: &Transaction<'_>,
    project_id: ProjectId,
    parent_id: Option<EntityId>,
) -> Result<(), DocumentError> {
    if let Some(parent_id) = parent_id {
        let parent = load_node(transaction, project_id, parent_id)?;
        if parent.kind != DocumentKind::Chapter || parent.parent_id.is_some() {
            return Err(DocumentError::InvalidParent);
        }
    } else {
        let exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM project WHERE id = ?1)",
            [project_id.to_string()],
            |row| row.get(0),
        )?;
        if !exists {
            return Err(DocumentError::NotFound);
        }
    }
    Ok(())
}

fn compact_siblings(
    transaction: &Transaction<'_>,
    project_id: ProjectId,
    parent_id: Option<EntityId>,
) -> Result<(), DocumentError> {
    let siblings = sibling_ids(transaction, project_id, parent_id)?;
    for (position, id) in siblings.iter().enumerate() {
        transaction.execute(
            "UPDATE document SET position = ?1 WHERE project_id = ?2 AND id = ?3",
            params![
                i64::try_from(position).map_err(|_| DocumentError::InvalidStoredData)?,
                project_id.to_string(),
                id.to_string()
            ],
        )?;
    }
    Ok(())
}

fn validate_project_and_parent(
    transaction: &Transaction<'_>,
    project_id: ProjectId,
    parent_id: Option<EntityId>,
    kind: DocumentKind,
) -> Result<(), DocumentError> {
    let project_exists: bool = transaction.query_row(
        "SELECT EXISTS(SELECT 1 FROM project WHERE id = ?1)",
        [project_id.to_string()],
        |row| row.get(0),
    )?;
    if !project_exists {
        return Err(DocumentError::NotFound);
    }

    match (kind, parent_id) {
        (DocumentKind::Chapter, None) => Ok(()),
        (DocumentKind::Chapter, Some(_)) => Err(DocumentError::ChapterMustBeRoot),
        (DocumentKind::Scene, None) => Err(DocumentError::InvalidParent),
        (DocumentKind::Scene, Some(parent)) => {
            let valid: bool = transaction.query_row(
                "SELECT EXISTS(
                    SELECT 1 FROM document
                    WHERE project_id = ?1 AND id = ?2 AND kind = 'chapter'
                 )",
                params![project_id.to_string(), parent.to_string()],
                |row| row.get(0),
            )?;
            if valid {
                Ok(())
            } else {
                Err(DocumentError::InvalidParent)
            }
        }
    }
}

/// Whether a newly entered chapter or scene title fits the repository.
#[must_use]
pub fn is_valid_document_title(title: &str) -> bool {
    (1..=240).contains(&title.trim().chars().count())
}

fn validate_title(title: &str) -> Result<(), DocumentError> {
    if is_valid_document_title(title) {
        Ok(())
    } else {
        Err(DocumentError::InvalidInput)
    }
}

fn validate_imported_title(title: &str) -> Result<(), DocumentError> {
    if title.chars().count() <= 240 && !title.contains('\0') {
        Ok(())
    } else {
        Err(DocumentError::InvalidInput)
    }
}

pub(crate) fn validate_content(content: &EditorDocument) -> Result<(), DocumentError> {
    if !content.is_valid() {
        return Err(DocumentError::InvalidInput);
    }
    Ok(())
}

fn empty_editor_document() -> EditorDocument {
    EditorDocument {
        version: EDITOR_DOCUMENT_VERSION,
        document: json!({"type": "doc", "content": [{"type": "paragraph"}]}),
    }
}

/// Leitet den durchsuchbaren Text aus der gespeicherten Szene ab.
#[must_use]
pub fn plain_text(content: &EditorDocument) -> String {
    let mut fragments = Vec::new();
    collect_text(&content.document, &mut fragments);
    fragments
        .join(" ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn collect_text(value: &Value, fragments: &mut Vec<String>) {
    if let Some(text) = value.get("text").and_then(Value::as_str) {
        fragments.push(text.to_owned());
    }
    if let Some(children) = value.get("content").and_then(Value::as_array) {
        for child in children {
            collect_text(child, fragments);
        }
    }
}

const fn kind_name(kind: DocumentKind) -> &'static str {
    match kind {
        DocumentKind::Chapter => "chapter",
        DocumentKind::Scene => "scene",
    }
}

fn parse_kind(value: &str) -> Result<DocumentKind, DocumentError> {
    match value {
        "chapter" => Ok(DocumentKind::Chapter),
        "scene" => Ok(DocumentKind::Scene),
        _ => Err(DocumentError::InvalidStoredData),
    }
}

fn current_timestamp() -> Result<String, DocumentError> {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| DocumentError::InvalidSystemTime)?
        .as_secs();
    Ok(format!("unix:{seconds}"))
}

#[cfg(test)]
mod tests {
    use kraqel_domain::{
        CURRENT_SCHEMA_VERSION, DocumentKind, EDITOR_DOCUMENT_VERSION, EditorDocument, Project,
        ProjectId,
    };
    use rusqlite::params;
    use serde_json::json;
    use tempfile::tempdir;

    use super::{DocumentError, DocumentRepository};
    use crate::project_manager::ProjectManager;

    #[test]
    fn text_search_reads_only_matching_scene_ids_in_outline_order() {
        let root = tempdir().unwrap();
        let manager = ProjectManager::new(root.path()).unwrap();
        let project = project();
        let mut opened = manager.create_project("projekt", &project).unwrap();
        let mut repo = DocumentRepository::new(opened.database_mut());
        let first = repo
            .create(project.id, None, DocumentKind::Chapter, "Eins")
            .unwrap();
        let second = repo
            .create(project.id, None, DocumentKind::Chapter, "Zwei")
            .unwrap();
        let phrase = content("Grün OR Blau");
        let later = repo
            .create_scene_with_content(project.id, second.id, "Später", &phrase)
            .unwrap();
        repo.create_scene_with_content(project.id, first.id, "Grün OR Blau", &content("Grün"))
            .unwrap();
        let mut expected = Vec::new();
        for _ in 0..100 {
            expected.push(
                repo.create_scene_with_content(project.id, first.id, "Szene", &phrase)
                    .unwrap()
                    .id,
            );
        }
        let mut opened = manager.open_project_read_only("projekt").unwrap();
        let repo = DocumentRepository::new(opened.database_mut());
        let matches = repo
            .search_manuscript_text(project.id, "  grun \"OR\" blau  ")
            .unwrap();
        assert!(matches.truncated);
        assert_eq!(matches.scene_ids, expected);
        assert!(!matches.scene_ids.contains(&later.id));
        assert!(
            repo.search_manuscript_text(ProjectId::new(), "blau")
                .unwrap()
                .scene_ids
                .is_empty()
        );
        assert!(
            repo.search_manuscript_text(project.id, "Zwei")
                .unwrap()
                .scene_ids
                .is_empty()
        );
        for invalid in [" ", "a\0b", &"ä".repeat(201)] {
            assert!(matches!(
                repo.search_manuscript_text(project.id, invalid),
                Err(DocumentError::InvalidInput)
            ));
        }
    }

    #[test]
    fn export_selection_reads_confirmed_bodies_from_one_snapshot() {
        let root = tempdir().unwrap();
        let manager = ProjectManager::new(root.path()).unwrap();
        let project = project();
        let mut opened = manager.create_project("projekt", &project).unwrap();
        let mut repo = DocumentRepository::new(opened.database_mut());
        let chapter = repo
            .create(project.id, None, DocumentKind::Chapter, "Kapitel")
            .unwrap();
        let approved = content("Bestätigt");
        let scene = repo
            .create_scene_with_content(project.id, chapter.id, "Auswahl", &approved)
            .unwrap();
        let sibling = repo
            .create_scene_with_content(project.id, chapter.id, "Andere Szene", &content("Privat"))
            .unwrap();
        let mut second = manager.open_project("projekt").unwrap();
        // Invalid bodies outside the authorized set must not even be deserialized.
        second
            .database()
            .connection()
            .execute(
                "UPDATE document SET content_json='{}' WHERE id IN (?1, ?2)",
                params![chapter.id.to_string(), sibling.id.to_string()],
            )
            .unwrap();
        let expected = vec![chapter.clone(), scene.clone()];
        let select = |outline: &[kraqel_domain::DocumentNode]| {
            Some(
                outline
                    .iter()
                    .filter(|n| n.id == chapter.id || n.id == scene.id)
                    .cloned()
                    .collect(),
            )
        };
        let bodies = repo
            .load_export_snapshot(project.id, &project.name, &expected, true, |outline| {
                DocumentRepository::new(second.database_mut())
                    .save_scene(project.id, scene.id, scene.revision, &content("Später"))
                    .unwrap();
                select(outline)
            })
            .unwrap();
        assert_eq!(bodies, [super::empty_editor_document(), approved]);
        assert!(matches!(
            repo.load_export_snapshot(project.id, &project.name, &expected, true, select),
            Err(DocumentError::RevisionConflict)
        ));
    }

    #[test]
    fn duplicates_manuscript_with_new_ids_ordered_content_and_search_index() {
        let root = tempdir().unwrap();
        let manager = ProjectManager::new(root.path()).unwrap();
        let project = project();
        let mut opened = manager.create_project("projekt", &project).unwrap();
        let mut repo = DocumentRepository::new(opened.database_mut());
        let chapter = repo
            .create(project.id, None, DocumentKind::Chapter, "Kapitel")
            .unwrap();
        let mut prose = content("Federkiel");
        prose.document["content"][0]["content"][0]["marks"] = json!([{"type":"bold"}]);
        let scene = repo
            .create_scene_with_content(project.id, chapter.id, "Prosa", &prose)
            .unwrap();
        let screenplay = EditorDocument {
            version: kraqel_domain::SCREENPLAY_DOCUMENT_VERSION,
            document: json!({"type":"doc","content":[{"type":"screenplayBlock","attrs":{"role":"action"},
                "content":[{"type":"text","text":"Zugbrücke"}]}]}),
        };
        let script = repo
            .create_scene_with_content(project.id, chapter.id, "Film", &screenplay)
            .unwrap();

        let copy = repo
            .duplicate_manuscript(&chapter, &[&scene, &script], None, "Variante")
            .unwrap();
        assert_ne!(copy.id, chapter.id);
        assert_eq!((copy.position, copy.revision), (1, 0));
        let tree = repo.list(project.id).unwrap();
        let children: Vec<_> = tree
            .iter()
            .filter(|n| n.parent_id == Some(copy.id))
            .collect();
        assert_eq!(children.len(), 2);
        for (child, original) in children.iter().zip([&scene, &script]) {
            assert_ne!(child.id, original.id);
            assert_eq!(
                (&child.title, child.position, child.revision),
                (&original.title, original.position, 0)
            );
            let template = repo.load(project.id, original.id).unwrap();
            assert_eq!(
                repo.load(project.id, child.id).unwrap().content,
                template.content
            );
        }
        let extra = repo
            .duplicate_manuscript(&scene, &[], Some(&copy), "Neue Szene")
            .unwrap();
        assert_eq!((extra.parent_id, extra.position), (Some(copy.id), 2));
        assert_eq!(repo.load(project.id, extra.id).unwrap().content, prose);
        repo.save_scene(project.id, extra.id, 0, &content("Eigenständig"))
            .unwrap();
        assert_eq!(repo.load(project.id, scene.id).unwrap().content, prose);
        let count: i64 = opened
            .database_mut()
            .connection()
            .query_row(
                "SELECT count(*) FROM document_fts WHERE document_fts MATCH 'Federkiel'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 2);
    }

    #[test]
    fn duplicate_manuscript_rolls_back_partial_chapter_and_rejects_stale_destination() {
        let root = tempdir().unwrap();
        let manager = ProjectManager::new(root.path()).unwrap();
        let project = project();
        let mut opened = manager.create_project("projekt", &project).unwrap();
        let mut repo = DocumentRepository::new(opened.database_mut());
        let chapter = repo
            .create(project.id, None, DocumentKind::Chapter, "Entwurf")
            .unwrap();
        let first = repo
            .create(project.id, Some(chapter.id), DocumentKind::Scene, "Erste")
            .unwrap();
        let last = repo
            .create(project.id, Some(chapter.id), DocumentKind::Scene, "Zweite")
            .unwrap();
        let target = repo
            .create(project.id, None, DocumentKind::Chapter, "Ziel")
            .unwrap();
        repo.save_scene(project.id, last.id, 0, &content("Neuer Stand"))
            .unwrap();
        repo.rename_selected(&target, "Anderes Ziel").unwrap();
        let before = repo.list(project.id).unwrap();

        // The first scene has already been inserted when the second revision check fails.
        assert!(matches!(
            repo.duplicate_manuscript(&chapter, &[&first, &last], None, "Kopie"),
            Err(DocumentError::RevisionConflict)
        ));
        assert!(matches!(
            repo.duplicate_manuscript(&chapter, &[&first], None, "Kopie"),
            Err(DocumentError::RevisionConflict)
        ));
        assert!(matches!(
            repo.duplicate_manuscript(&first, &[], Some(&target), "Kopie"),
            Err(DocumentError::RevisionConflict)
        ));
        assert_eq!(repo.list(project.id).unwrap(), before);
    }

    #[test]
    fn creates_scene_and_imported_content_in_one_repository_operation() {
        let root = tempdir().expect("temporary root should exist");
        let manager = ProjectManager::new(root.path()).expect("manager should open");
        let project = project();
        let mut opened = manager
            .create_project("projekt", &project)
            .expect("project should be created");
        let mut repository = DocumentRepository::new(opened.database_mut());
        let chapter = repository
            .create(project.id, None, DocumentKind::Chapter, "Kapitel")
            .expect("chapter should be created");

        let scene = repository
            .create_scene_with_content(
                project.id,
                chapter.id,
                "Import",
                &content("Angekommener Text"),
            )
            .expect("scene and content should be created atomically");
        let stored = repository
            .load(project.id, scene.id)
            .expect("imported scene should load");

        assert_eq!(stored.node, scene);
        assert_eq!(stored.plain_text, "Angekommener Text");
        assert_eq!(stored.content, content("Angekommener Text"));
    }

    #[test]
    fn creates_stably_sorted_tree_and_rejects_invalid_parents() {
        let root = tempdir().expect("temporary root should exist");
        let manager = ProjectManager::new(root.path()).expect("manager should open");
        let project = project();
        let mut opened = manager
            .create_project("projekt", &project)
            .expect("project should be created");
        let mut repository = DocumentRepository::new(opened.database_mut());
        let chapter = repository
            .create(project.id, None, DocumentKind::Chapter, "Kapitel 1")
            .expect("chapter should be created");
        let first = repository
            .create(project.id, Some(chapter.id), DocumentKind::Scene, "Szene 1")
            .expect("scene should be created");
        let second = repository
            .create(project.id, Some(chapter.id), DocumentKind::Scene, "Szene 2")
            .expect("scene should be created");

        let nodes = repository.list(project.id).expect("tree should load");
        assert_eq!(nodes, vec![chapter, first, second]);
        assert!(matches!(
            repository.create(project.id, None, DocumentKind::Scene, "Verwaist"),
            Err(DocumentError::InvalidParent)
        ));
    }

    #[test]
    fn saves_with_optimistic_revision_and_server_derived_plain_text() {
        let root = tempdir().expect("temporary root should exist");
        let manager = ProjectManager::new(root.path()).expect("manager should open");
        let project = project();
        let mut opened = manager
            .create_project("projekt", &project)
            .expect("project should be created");
        let content = content("Die Stadt erwacht.");
        let scene = {
            let mut repository = DocumentRepository::new(opened.database_mut());
            let chapter = repository
                .create(project.id, None, DocumentKind::Chapter, "Kapitel")
                .expect("chapter should be created");
            let scene = repository
                .create(project.id, Some(chapter.id), DocumentKind::Scene, "Szene")
                .expect("scene should be created");

            assert_eq!(
                repository
                    .save_scene(project.id, scene.id, 0, &content)
                    .expect("scene should save"),
                1
            );
            let loaded = repository
                .load(project.id, scene.id)
                .expect("scene should load");
            assert_eq!(loaded.plain_text, "Die Stadt erwacht.");
            assert_eq!(loaded.content, content);
            assert!(matches!(
                repository.save_scene(project.id, scene.id, 0, &content),
                Err(DocumentError::RevisionConflict)
            ));
            scene
        };

        opened
            .database()
            .connection()
            .execute(
                "UPDATE document SET content_json = ?1 WHERE id = ?2",
                params![
                    r#"{"version":1,"document":{"type":"not-a-doc"}}"#,
                    scene.id.to_string()
                ],
            )
            .expect("malformed contract should be stored for the corruption test");
        let repository = DocumentRepository::new(opened.database_mut());
        assert!(matches!(
            repository.load(project.id, scene.id),
            Err(DocumentError::InvalidStoredData)
        ));
    }

    #[test]
    #[allow(
        clippy::too_many_lines,
        reason = "The integration scenario checks successive states of the same fixture"
    )]
    fn renames_reorders_and_deletes_only_the_displayed_tree_state() {
        let root = tempdir().expect("temporary root should exist");
        let manager = ProjectManager::new(root.path()).expect("manager should open");
        let project = project();
        let mut opened = manager
            .create_project("projekt", &project)
            .expect("project should be created");
        let mut repository = DocumentRepository::new(opened.database_mut());
        let first_chapter = repository
            .create(project.id, None, DocumentKind::Chapter, "Kapitel 1")
            .expect("chapter should be created");
        let second_chapter = repository
            .create(project.id, None, DocumentKind::Chapter, "Kapitel 2")
            .expect("chapter should be created");
        let first_scene = repository
            .create(
                project.id,
                Some(first_chapter.id),
                DocumentKind::Scene,
                "Szene 1",
            )
            .expect("scene should be created");
        let second_scene = repository
            .create(
                project.id,
                Some(first_chapter.id),
                DocumentKind::Scene,
                "Szene 2",
            )
            .expect("scene should be created");

        let moved = repository
            .create(
                project.id,
                Some(first_chapter.id),
                DocumentKind::Scene,
                "Transfer",
            )
            .unwrap();
        let outline = repository.list(project.id).unwrap();
        repository
            .move_in_outline(
                project.id,
                &outline,
                moved.id,
                super::OutlineMove::AppendToChapter(second_chapter.id),
            )
            .unwrap();
        assert!(matches!(
            repository.delete_scene_in_chapter(
                project.id,
                moved.id,
                first_chapter.id,
                &moved.title,
                moved.revision
            ),
            Err(DocumentError::RevisionConflict)
        ));
        repository
            .delete_scene_in_chapter(
                project.id,
                moved.id,
                second_chapter.id,
                &moved.title,
                moved.revision,
            )
            .expect("deletion after reviewing the new chapter should succeed");

        let outline = repository.list(project.id).unwrap();
        repository
            .rename(project.id, second_chapter.id, "Kapitel 2", "Ziel")
            .unwrap();
        for movement in [
            super::OutlineMove::Later,
            super::OutlineMove::AtIndex(0),
            super::OutlineMove::AppendToChapter(second_chapter.id),
        ] {
            assert!(matches!(
                repository.move_in_outline(project.id, &outline, first_scene.id, movement),
                Err(DocumentError::RevisionConflict)
            ));
        }
        assert_eq!(
            repository.load(project.id, first_scene.id).unwrap().node,
            first_scene
        );
        let stale_location = kraqel_domain::DocumentNode {
            parent_id: Some(second_chapter.id),
            ..first_scene.clone()
        };
        assert!(matches!(
            repository.rename_selected(&stale_location, "Ankunft"),
            Err(DocumentError::RevisionConflict)
        ));
        let renamed = repository
            .rename_selected(&first_scene, "Ankunft")
            .expect("current title should rename");
        assert_eq!(renamed.title, "Ankunft");
        assert_eq!(renamed.revision, first_scene.revision);
        assert!(matches!(
            repository.rename(project.id, first_scene.id, "Szene 1", "Veraltet"),
            Err(DocumentError::RevisionConflict)
        ));

        repository
            .reorder(
                project.id,
                None,
                &[first_chapter.id, second_chapter.id],
                &[second_chapter.id, first_chapter.id],
            )
            .expect("chapters should reorder");
        assert!(matches!(
            repository.reorder(
                project.id,
                None,
                &[first_chapter.id, second_chapter.id],
                &[second_chapter.id, first_chapter.id],
            ),
            Err(DocumentError::RevisionConflict)
        ));
        repository
            .reorder(
                project.id,
                Some(first_chapter.id),
                &[first_scene.id, second_scene.id],
                &[second_scene.id, first_scene.id],
            )
            .expect("scenes should reorder");

        assert!(matches!(
            repository.delete(
                project.id,
                first_chapter.id,
                "Kapitel 1",
                0,
                &[
                    (first_scene.id, &renamed.title, renamed.revision),
                    (second_scene.id, &second_scene.title, second_scene.revision)
                ],
            ),
            Err(DocumentError::RevisionConflict)
        ));
        repository
            .delete(
                project.id,
                first_chapter.id,
                "Kapitel 1",
                0,
                &[
                    (second_scene.id, &second_scene.title, second_scene.revision),
                    (first_scene.id, &renamed.title, renamed.revision),
                ],
            )
            .expect("exactly displayed chapter should delete");

        let remaining = repository.list(project.id).expect("tree should load");
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, second_chapter.id);
        assert_eq!(remaining[0].position, 0);

        check_direct_position(&mut repository, project.id, second_chapter.id);
    }

    fn check_direct_position(
        repository: &mut DocumentRepository<'_>,
        project: ProjectId,
        first: kraqel_domain::EntityId,
    ) {
        let middle = repository
            .create(project, None, DocumentKind::Chapter, "Mitte")
            .unwrap();
        let last = repository
            .create(project, None, DocumentKind::Chapter, "Ende")
            .unwrap();
        let outline = repository.list(project).unwrap();
        let move_first = |repo: &mut DocumentRepository<'_>, index| {
            repo.move_in_outline(project, &outline, first, super::OutlineMove::AtIndex(index))
        };
        assert!(matches!(
            move_first(repository, 3),
            Err(DocumentError::InvalidInput)
        ));
        move_first(repository, 0).unwrap();
        move_first(repository, 2).unwrap();
        let nodes = repository.list(project).unwrap();
        assert_eq!(
            nodes.iter().map(|n| (n.id, n.position)).collect::<Vec<_>>(),
            [(middle.id, 0), (last.id, 1), (first, 2)]
        );
    }

    #[test]
    #[allow(
        clippy::too_many_lines,
        reason = "Die Integrationsfixture belegt alle dokumentbezogenen Kaskaden gemeinsam"
    )]
    fn scene_delete_cascades_all_document_references() {
        let root = tempdir().expect("temporary root should exist");
        let manager = ProjectManager::new(root.path()).expect("manager should open");
        let project = project();
        let mut opened = manager
            .create_project("projekt", &project)
            .expect("project should be created");
        let (scene, entity, event, asset, draft) = {
            let mut repository = DocumentRepository::new(opened.database_mut());
            let chapter = repository
                .create(project.id, None, DocumentKind::Chapter, "Kapitel")
                .expect("chapter should be created");
            let scene = repository
                .create(project.id, Some(chapter.id), DocumentKind::Scene, "Szene")
                .expect("scene should be created");
            (
                scene,
                kraqel_domain::EntityId::new(),
                kraqel_domain::EntityId::new(),
                kraqel_domain::EntityId::new(),
                kraqel_domain::EntityId::new(),
            )
        };
        let timeline = kraqel_domain::EntityId::new();
        let connection = opened.database().connection();
        connection
            .execute(
                "INSERT INTO entity (
                    id, project_id, kind, name, properties_json, created_at, updated_at
                 ) VALUES (?1, ?2, 'character', 'Rhea', '{}', 't', 't')",
                params![entity.to_string(), project.id.to_string()],
            )
            .expect("entity fixture");
        connection
            .execute(
                "INSERT INTO link (id, project_id, document_id, entity_id, role, created_at)
                 VALUES (?1, ?2, ?3, ?4, 'reference', 't')",
                params![
                    kraqel_domain::EntityId::new().to_string(),
                    project.id.to_string(),
                    scene.id.to_string(),
                    entity.to_string()
                ],
            )
            .expect("story link fixture");
        connection
            .execute(
                "INSERT INTO plot_card (
                    project_id, document_id, status, position, updated_at
                 ) VALUES (?1, ?2, 'planned', 0, 't')",
                params![project.id.to_string(), scene.id.to_string()],
            )
            .expect("plot card fixture");
        connection
            .execute(
                "INSERT INTO timeline (
                    id, project_id, name, mode, position, created_at, updated_at
                 ) VALUES (?1, ?2, 'Zeit', 'relative', 0, 't', 't')",
                params![timeline.to_string(), project.id.to_string()],
            )
            .expect("timeline fixture");
        connection
            .execute(
                "INSERT INTO event (
                    id, project_id, timeline_id, title, description, position, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, 'Ereignis', '', 0, 't', 't')",
                params![
                    event.to_string(),
                    project.id.to_string(),
                    timeline.to_string()
                ],
            )
            .expect("event fixture");
        connection
            .execute(
                "INSERT INTO event_document_link (project_id, event_id, document_id, created_at)
                 VALUES (?1, ?2, ?3, 't')",
                params![
                    project.id.to_string(),
                    event.to_string(),
                    scene.id.to_string()
                ],
            )
            .expect("timeline link fixture");
        connection
            .execute(
                "INSERT INTO media_asset (
                    id, project_id, kind, relative_path, thumbnail_path, original_name, title,
                    mime_type, checksum, byte_count, width, height, provenance, tags_json,
                    created_at, updated_at
                 ) VALUES (
                    ?1, ?2, 'image', ?3, ?4, 'rabe.png', 'Rabe', 'image/png', ?5,
                    1, 1, 1, 'imported', '[]', 't', 't'
                 )",
                params![
                    asset.to_string(),
                    project.id.to_string(),
                    format!("assets/{asset}.png"),
                    format!("assets/thumbnails/{asset}.png"),
                    "a".repeat(64)
                ],
            )
            .expect("asset fixture");
        connection
            .execute(
                "INSERT INTO asset_link (
                    project_id, asset_id, target_type, target_id, role, created_at
                 ) VALUES (?1, ?2, 'document', ?3, 'reference', 't')",
                params![
                    project.id.to_string(),
                    asset.to_string(),
                    scene.id.to_string()
                ],
            )
            .expect("asset link fixture");
        connection
            .execute(
                "INSERT INTO visual_profile (
                    entity_id, project_id, traits_json, exclusions_json, created_at, updated_at
                 ) VALUES (?1, ?2, '{}', '[]', 't', 't')",
                params![entity.to_string(), project.id.to_string()],
            )
            .expect("profile fixture");
        connection
            .execute(
                "INSERT INTO image_prompt_draft (
                    id, project_id, name, source_document_id, source_document_revision,
                    prompt_text, created_at, updated_at
                 ) VALUES (?1, ?2, 'Prompt', ?3, 0, 'Rabe', 't', 't')",
                params![
                    draft.to_string(),
                    project.id.to_string(),
                    scene.id.to_string()
                ],
            )
            .expect("prompt fixture");
        connection
            .execute(
                "INSERT INTO image_prompt_draft_profile (
                    draft_id, project_id, entity_id, position
                 ) VALUES (?1, ?2, ?3, 0)",
                params![
                    draft.to_string(),
                    project.id.to_string(),
                    entity.to_string()
                ],
            )
            .expect("prompt profile fixture");

        let chapter = DocumentRepository::new(opened.database_mut())
            .list(project.id)
            .unwrap()
            .into_iter()
            .find(|n| n.id == scene.parent_id.unwrap())
            .unwrap();
        let mut repository = DocumentRepository::new(opened.database_mut());
        let chapter_preview = repository.preview_delete(&chapter).unwrap();
        assert_eq!(chapter_preview.children(), std::slice::from_ref(&scene));
        assert_eq!(chapter_preview.related_counts(), [1; 6]);
        // A changed dependent row must not be deleted using stale, numerically identical counts.
        repository
            .database
            .connection()
            .execute(
                "UPDATE image_prompt_draft SET prompt_text='Neuer Entwurf' WHERE id=?1",
                [draft.to_string()],
            )
            .unwrap();
        assert!(matches!(
            repository.confirm_delete(&chapter_preview),
            Err(DocumentError::RevisionConflict)
        ));
        let chapter_preview = repository.preview_delete(&chapter).unwrap();
        repository
            .database
            .connection()
            .execute(
                "UPDATE document SET revision=1 WHERE id=?1",
                [scene.id.to_string()],
            )
            .unwrap();
        assert!(matches!(
            repository.confirm_delete(&chapter_preview),
            Err(DocumentError::RevisionConflict)
        ));
        let current = repository.load(project.id, scene.id).unwrap().node;
        let preview = repository.preview_delete(&current).unwrap();
        assert_eq!(preview.parent(), Some(&chapter));
        repository
            .confirm_delete(&preview)
            .expect("current scene should delete");

        for table in [
            "link",
            "plot_card",
            "event_document_link",
            "asset_link",
            "image_prompt_draft",
            "image_prompt_draft_profile",
        ] {
            let count: i64 = opened
                .database()
                .connection()
                .query_row(&format!("SELECT count(*) FROM {table}"), [], |row| {
                    row.get(0)
                })
                .expect("cascade count");
            assert_eq!(count, 0, "{table} should cascade");
        }
        let surviving: i64 = opened
            .database()
            .connection()
            .query_row(
                "SELECT
                    (SELECT count(*) FROM entity) +
                    (SELECT count(*) FROM event) +
                    (SELECT count(*) FROM media_asset)",
                [],
                |row| row.get(0),
            )
            .expect("surviving records");
        assert_eq!(surviving, 3);
    }

    #[test]
    fn one_hundred_scenes_survive_backup_and_recovery() {
        let root = tempdir().expect("temporary root should exist");
        let manager = ProjectManager::new(root.path()).expect("manager should open");
        let project = project();
        let mut opened = manager
            .create_project("quelle", &project)
            .expect("project should be created");
        {
            let mut repository = DocumentRepository::new(opened.database_mut());
            let chapter = repository
                .create(project.id, None, DocumentKind::Chapter, "Kapitel")
                .expect("chapter should be created");
            for index in 0..100 {
                repository
                    .create(
                        project.id,
                        Some(chapter.id),
                        DocumentKind::Scene,
                        &format!("Szene {index:03}"),
                    )
                    .expect("scene should be created");
            }
        }
        drop(opened);

        manager
            .backup_project("quelle", "m1")
            .expect("backup should be created");
        let mut restored = manager
            .restore_backup("quelle", "m1", "wiederhergestellt")
            .expect("backup should restore");
        let repository = DocumentRepository::new(restored.database_mut());
        assert_eq!(
            repository.list(project.id).expect("tree should load").len(),
            101
        );
    }

    #[test]
    fn imported_titles_are_exact_and_empty_titles_can_be_renamed_or_deleted() {
        use super::ImportedChapter;
        let mut database = crate::Database::open_in_memory().unwrap();
        let project = project();
        database.connection().execute("INSERT INTO project (id,name,schema_version,created_at,updated_at) VALUES (?1,?2,1,'now','now')", params![project.id.to_string(),project.name]).unwrap();
        let mut repository = DocumentRepository::new(&mut database);
        let chapters = [ImportedChapter {
            title: String::new(),
            scenes: vec![("  Titel  ".to_owned(), content("Probe"))],
        }];
        repository.import_manuscript(project.id, &chapters).unwrap();
        let nodes = repository.list(project.id).unwrap();
        let chapter = nodes
            .iter()
            .find(|n| n.kind == DocumentKind::Chapter)
            .unwrap();
        let scene = nodes
            .iter()
            .find(|n| n.kind == DocumentKind::Scene)
            .unwrap();
        assert_eq!(scene.title, "  Titel  ");
        assert!(repository.import_manuscript(project.id, &chapters).is_err());
        repository
            .rename(project.id, scene.id, "  Titel  ", "Benannt")
            .unwrap();
        repository
            .delete(
                project.id,
                chapter.id,
                "",
                0,
                &[(scene.id, "Benannt", scene.revision)],
            )
            .unwrap();
        assert_eq!(repository.list(project.id).unwrap(), []);
    }

    #[test]
    fn native_scene_grants_preserve_structure_and_refuse_stale_revisions() {
        use crate::native_scene::{SceneEditGrant, SceneReadGrant};
        let root = tempdir().unwrap();
        let manager = ProjectManager::new(root.path()).unwrap();
        let project = project();
        let mut opened = manager.create_project("projekt", &project).unwrap();
        let mut repository = DocumentRepository::new(opened.database_mut());
        let chapter = repository
            .create(project.id, None, DocumentKind::Chapter, "Kapitel")
            .unwrap();
        assert!(SceneReadGrant::from_node(&chapter).is_err());
        let scene = repository
            .create_scene_with_content(project.id, chapter.id, "Szene", &content("Vorher"))
            .unwrap();
        let grant = || SceneReadGrant::from_node(&scene).unwrap();
        let mut first = grant()
            .read(&repository)
            .unwrap()
            .edit
            .unwrap()
            .into_session();
        let stale = grant().read(&repository).unwrap().edit.unwrap();
        assert_eq!(first.save(&mut repository, "Zwischenstand").unwrap(), 1);
        assert_eq!(first.save(&mut repository, "Kolkrabe\n\nΔ").unwrap(), 2);
        let competing_node = repository.load(project.id, scene.id).unwrap().node;
        let confirmed = SceneReadGrant::from_node(&competing_node)
            .unwrap()
            .read(&repository)
            .unwrap();
        assert_eq!(confirmed.text, "Kolkrabe\n\nΔ");
        let competing = confirmed.edit.unwrap();
        assert_eq!(competing.save(&mut repository, "Dritter Stand").unwrap(), 3);
        assert!(matches!(
            first.save(&mut repository, "Veralteter Folgezug"),
            Err(DocumentError::RevisionConflict)
        ));
        assert!(matches!(
            stale.save(&mut repository, "veraltet"),
            Err(DocumentError::RevisionConflict)
        ));
        assert!(matches!(
            grant().read(&repository),
            Err(DocumentError::RevisionConflict)
        ));
        drop(opened);
        let mut reopened = manager.open_project("projekt").unwrap();
        let repository = DocumentRepository::new(reopened.database_mut());
        let node = repository.load(project.id, scene.id).unwrap().node;
        let snapshot = SceneReadGrant::from_node(&node)
            .unwrap()
            .read(&repository)
            .unwrap();
        assert_eq!(snapshot.text, "Dritter Stand");
        // A restored/imported copy may present the same IDs and revision with different markup.
        let edit = snapshot.edit.unwrap();
        let mut rich = content("Kolkrabe");
        rich.document["content"][0]["content"][0]["marks"] = json!([{"type":"bold"}]);
        reopened
            .database()
            .connection()
            .execute(
                "UPDATE document SET content_json=?1 WHERE id=?2",
                params![serde_json::to_string(&rich).unwrap(), scene.id.to_string()],
            )
            .unwrap();
        let mut repository = DocumentRepository::new(reopened.database_mut());
        assert!(SceneReadGrant::latest_prose(project.id, scene.id, &repository).is_err());
        assert!(matches!(
            SceneEditGrant::save_reviewed(
                &mut repository,
                project.id,
                scene.id,
                node.revision,
                "Kolkrabe",
                "Auswahl",
            ),
            Err(DocumentError::RevisionConflict)
        ));
        assert!(matches!(
            edit.save(&mut repository, "überschreiben"),
            Err(DocumentError::RevisionConflict)
        ));
        let snapshot = SceneReadGrant::from_node(&node)
            .unwrap()
            .read(&repository)
            .unwrap();
        assert_eq!(snapshot.text, "Kolkrabe");
        assert!(snapshot.edit.is_none());
        assert_eq!(repository.load(project.id, scene.id).unwrap().content, rich);
    }

    fn project() -> Project {
        Project {
            id: ProjectId::new(),
            name: "Morgenrot".to_owned(),
            schema_version: CURRENT_SCHEMA_VERSION,
        }
    }

    fn content(text: &str) -> EditorDocument {
        EditorDocument {
            version: EDITOR_DOCUMENT_VERSION,
            document: json!({
                "type": "doc",
                "content": [{"type": "paragraph", "content": [{"type": "text", "text": text}]}]
            }),
        }
    }
}
