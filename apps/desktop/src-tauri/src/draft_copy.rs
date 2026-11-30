//! Session-local proof that an explicit save created the requested conflict copy.
use super::{
    AppState, CommandError, DocumentRepository, EntityId, SaveSceneDraftCopyRequest,
    StoredDocumentResponse, manager, map_document_error, map_project_error, parse_entity_id,
    parse_project_id,
};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{collections::VecDeque, sync::Mutex};
use uuid::Uuid;

const RECEIPT_LIMIT: usize = 128;
type Fingerprint = [u8; 32];

struct Receipt {
    copy: EntityId,
    request: Fingerprint,
    result: Fingerprint,
}

#[derive(Default)]
pub(super) struct Receipts(Mutex<VecDeque<Receipt>>);

#[derive(Clone, Copy)]
pub(super) enum Action {
    Save,
    Confirm,
}

fn digest<T: Serialize>(value: &T, id: Uuid) -> Result<Fingerprint, CommandError> {
    let mut hash = Sha256::new();
    serde_json::to_writer(&mut hash, value).map_err(|_| CommandError::internal(id))?;
    Ok(hash.finalize().into())
}

impl Receipts {
    pub(super) fn handle(
        &self,
        state: &AppState,
        id: Uuid,
        request: SaveSceneDraftCopyRequest,
        action: Action,
    ) -> Result<StoredDocumentResponse, CommandError> {
        let project = parse_project_id(id, &request.project_id)?;
        let source = parse_entity_id(id, &request.document_id)?;
        let copy = parse_entity_id(id, &request.copy_id)?;
        let fingerprint = digest(
            &(
                project,
                source,
                request.expected_revision,
                copy,
                &request.content,
            ),
            id,
        )?;
        // Hold the lock through commit and publication so that concurrent retries see one result.
        let mut receipts = self.0.lock().map_err(|_| CommandError::internal(id))?;
        if let Some(receipt) = receipts.iter().find(|r| r.copy == copy) {
            if receipt.request != fingerprint {
                return Err(CommandError::conflict(id));
            }
            let mut opened = manager(state, id)?
                .open_project_read_only(project.to_string())
                .map_err(|_| CommandError::conflict(id))?;
            let stored = DocumentRepository::new(opened.database_mut())
                .load(project, copy)
                .map_err(|_| CommandError::conflict(id))?;
            let response = StoredDocumentResponse {
                node: stored.node,
                content: stored.content,
                plain_text: stored.plain_text,
            };
            if receipt.result != digest(&response, id)? {
                return Err(CommandError::conflict(id));
            }
            return Ok(response);
        }
        if matches!(action, Action::Confirm) {
            return Err(CommandError::conflict(id));
        }
        let mut opened = manager(state, id)?
            .open_project(project.to_string())
            .map_err(|error| map_project_error(id, &error))?;
        let stored = DocumentRepository::new(opened.database_mut())
            .save_conflict_copy(
                project,
                source,
                request.expected_revision,
                copy,
                request.content,
            )
            .map_err(|error| map_document_error(id, &error))?;
        let response = StoredDocumentResponse {
            node: stored.node,
            content: stored.content,
            plain_text: stored.plain_text,
        };
        let result = digest(&response, id)?;
        if receipts.len() == RECEIPT_LIMIT {
            receipts.pop_front();
        }
        receipts.push_back(Receipt {
            copy,
            request: fingerprint,
            result,
        });
        Ok(response)
    }
}
