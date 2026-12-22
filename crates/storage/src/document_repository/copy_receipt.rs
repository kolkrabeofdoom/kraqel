use super::{
    Connection, DocumentError, DocumentNode, EntityId, OptionalExtension, Transaction, load_node,
    params,
};
use kraqel_domain::ProjectId;
use sha2::{Digest, Sha256};

// No foreign key on copy_id: deleting a copy must not release its operation ID.
pub(crate) const COPY_RECEIPT_SCHEMA: &str = "CREATE TABLE manuscript_copy_receipt (
    project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    operation_id TEXT NOT NULL,
    fingerprint BLOB NOT NULL CHECK(length(fingerprint) = 32),
    copy_id TEXT NOT NULL,
    PRIMARY KEY (project_id, operation_id)
) WITHOUT ROWID, STRICT";

pub(super) struct Receipt {
    project: ProjectId,
    operation: EntityId,
    fingerprint: [u8; 32],
}

impl Receipt {
    pub(super) fn new(
        project: ProjectId,
        operation: EntityId,
        parameters: &impl serde::Serialize,
    ) -> Result<Self, DocumentError> {
        let mut digest = Sha256::new();
        digest.update(b"kraqel.manuscript-copy.v4\0");
        serde_json::to_writer(&mut digest, parameters).map_err(|_| DocumentError::InvalidInput)?;
        Ok(Self {
            project,
            operation,
            fingerprint: digest.finalize().into(),
        })
    }

    fn table_exists(db: &Connection) -> Result<bool, DocumentError> {
        let mut objects = db.prepare(
            "SELECT type,name,sql FROM main.sqlite_schema WHERE tbl_name='manuscript_copy_receipt' COLLATE NOCASE",
        )?;
        let mut rows = objects.query([])?;
        if let Some(row) = rows.next()? {
            if row.get::<_, String>(0)? != "table"
                || row.get::<_, String>(1)? != "manuscript_copy_receipt"
                || row.get::<_, Option<String>>(2)?.as_deref() != Some(COPY_RECEIPT_SCHEMA)
                || rows.next()?.is_some()
            {
                return Err(DocumentError::InvalidStoredData);
            }
            return Ok(true);
        }
        Ok(false)
    }

    pub(super) fn resolve(&self, db: &Connection) -> Result<Option<DocumentNode>, DocumentError> {
        if !Self::table_exists(db)? {
            return Ok(None);
        }
        let existing: Option<(Vec<u8>, String)> = db.query_row(
            "SELECT fingerprint,copy_id FROM main.manuscript_copy_receipt WHERE project_id=?1 AND operation_id=?2",
            params![self.project.to_string(), self.operation.to_string()],
            |r| Ok((r.get(0)?, r.get(1)?)),
        ).optional()?;
        let Some((hash, id)) = existing else {
            return Ok(None);
        };
        if hash.as_slice() != self.fingerprint {
            return Err(DocumentError::RevisionConflict);
        }
        load_node(
            db,
            self.project,
            EntityId::parse(&id).ok_or(DocumentError::InvalidStoredData)?,
        )
        .map(Some)
    }

    pub(super) fn store(&self, tx: &Transaction<'_>, id: EntityId) -> Result<(), DocumentError> {
        if !Self::table_exists(tx)? {
            tx.execute_batch(COPY_RECEIPT_SCHEMA)?;
        }
        tx.execute(
            "INSERT INTO main.manuscript_copy_receipt (project_id,operation_id,fingerprint,copy_id) VALUES (?1,?2,?3,?4)",
            params![self.project.to_string(), self.operation.to_string(), self.fingerprint.as_slice(), id.to_string()],
        )?;
        Ok(())
    }
}
