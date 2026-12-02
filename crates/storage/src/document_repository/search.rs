use super::{DocumentError, DocumentRepository, EntityId, ProjectId, params};
use serde::Serialize;

const MATCH_LIMIT: u16 = 100;

/// IDs of matching scenes in manuscript order.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManuscriptTextMatches {
    pub scene_ids: Vec<EntityId>,
    pub truncated: bool,
}

impl DocumentRepository<'_> {
    /// Searches saved scene text using the project's FTS5 tokenizer and a literal phrase.
    ///
    /// # Errors
    /// Rejects invalid queries and propagates database errors.
    pub fn search_manuscript_text(
        &self,
        project: ProjectId,
        query: &str,
    ) -> Result<ManuscriptTextMatches, DocumentError> {
        if query.chars().any(char::is_control) {
            return Err(DocumentError::InvalidInput);
        }
        let query = query.trim();
        if query.is_empty() || query.chars().count() > 200 {
            return Err(DocumentError::InvalidInput);
        }
        let phrase = format!("\"{}\"", query.replace('"', "\"\""));
        let mut stmt = self.database.connection().prepare(
            "SELECT scene.id FROM document_fts
             JOIN document scene ON scene.rowid = document_fts.rowid
             JOIN document chapter ON chapter.id = scene.parent_id AND chapter.project_id = scene.project_id
             WHERE document_fts.plain_text MATCH ?1 AND scene.project_id = ?2
               AND scene.kind = 'scene' AND chapter.kind = 'chapter' AND chapter.parent_id IS NULL
             ORDER BY chapter.position, chapter.id, scene.position, scene.id LIMIT ?3",
        )?;
        let mut rows = stmt.query(params![phrase, project.to_string(), MATCH_LIMIT + 1])?;
        let mut scene_ids = Vec::new();
        while let Some(row) = rows.next()? {
            let id: String = row.get(0)?;
            scene_ids.push(EntityId::parse(&id).ok_or(DocumentError::InvalidStoredData)?);
        }
        let truncated = scene_ids.len() > usize::from(MATCH_LIMIT);
        scene_ids.truncate(usize::from(MATCH_LIMIT));
        Ok(ManuscriptTextMatches {
            scene_ids,
            truncated,
        })
    }
}
