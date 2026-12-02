use super::{
    DocumentError, DocumentKind, DocumentNode, DocumentRepository, EditorDocument, EntityId,
    MAX_EDITOR_DOCUMENT_BYTES, OptionalExtension, Transaction, current_timestamp, kind_name,
    list_nodes, load_node, params, plain_text, sibling_ids, validate_content,
    validate_reorder_parent, validate_title, write_order,
};

/// Reviewed destination order and optional v4 retry identity.
pub struct ManuscriptPlacement<'a> {
    pub index: usize,
    pub siblings: &'a [DocumentNode],
    pub operation_id: Option<EntityId>,
}

impl ManuscriptPlacement<'_> {
    fn receipt(
        &self,
        source: &DocumentNode,
        children: &[&DocumentNode],
        parent: Option<&DocumentNode>,
        target: Option<&DocumentNode>,
        title: &str,
    ) -> Result<Option<super::copy_receipt::Receipt>, DocumentError> {
        self.operation_id
            .map(|op| {
                super::copy_receipt::Receipt::new(
                    source.project_id,
                    op,
                    &(
                        (source, children, parent, target, title),
                        self.index,
                        self.siblings,
                    ),
                )
            })
            .transpose()
    }
}

impl DocumentRepository<'_> {
    /// Looks up an existing v4 copy in one read-only snapshot of its original project.
    ///
    /// # Errors
    /// Rejects unreadable projects, incompatible schemas, changed requests and deleted copies.
    pub fn confirm_manuscript_copy(
        &self,
        source: &DocumentNode,
        children: &[&DocumentNode],
        parent: Option<&DocumentNode>,
        destination: Option<&DocumentNode>,
        title: &str,
        placement: &ManuscriptPlacement<'_>,
    ) -> Result<Option<DocumentNode>, DocumentError> {
        validate_copy_parents(source, parent, destination)?;
        let receipt = placement
            .receipt(source, children, parent, destination.or(parent), title)?
            .ok_or(DocumentError::InvalidInput)?;
        // Deferred read transaction, including receipt and live node in one snapshot.
        let tx = self.database.connection().unchecked_transaction()?;
        let version = tx.pragma_query_value(None, "user_version", |r| r.get(0))?;
        let single_project: bool = tx.query_row(
            "SELECT count(*)=1 AND min(id)=?1 FROM project",
            [source.project_id.to_string()],
            |r| r.get(0),
        )?;
        if !crate::supported_current_schema(version) || !single_project {
            return Err(DocumentError::InvalidStoredData);
        }
        receipt.resolve(&tx)
    }
    /// Copies manuscript documents into new rows. Metadata links stay with the original IDs.
    ///
    /// # Errors
    /// The displayed source, ordered children and destination must still match in one transaction.
    /// An invalid title, unsupported source or any insert failure leaves the outline intact.
    pub fn duplicate_manuscript(
        &mut self,
        source: &DocumentNode,
        listed_children: &[&DocumentNode],
        destination: Option<&DocumentNode>,
        title: &str,
    ) -> Result<DocumentNode, DocumentError> {
        self.copy_reviewed_documents(source, listed_children, None, destination, title, None)
    }

    /// Copies a scene between distinct chapters after checking both displayed chapters.
    ///
    /// # Errors
    /// Returns a conflict for a stale source or destination. Invalid chapter bindings are rejected.
    pub fn duplicate_scene_to_chapter(
        &mut self,
        source: &DocumentNode,
        source_parent: &DocumentNode,
        destination: &DocumentNode,
        title: &str,
    ) -> Result<DocumentNode, DocumentError> {
        if source.kind != DocumentKind::Scene
            || source.parent_id != Some(source_parent.id)
            || source_parent.project_id != source.project_id
            || source_parent.kind != DocumentKind::Chapter
            || source_parent.parent_id.is_some()
            || source_parent.id == destination.id
        {
            return Err(DocumentError::InvalidParent);
        }
        self.copy_reviewed_documents(
            source,
            &[],
            Some(source_parent),
            Some(destination),
            title,
            None,
        )
    }

    /// Inserts a copy into the reviewed destination order.
    ///
    /// # Errors
    /// Invalid bindings and a changed outline reject the entire transaction.
    pub fn duplicate_manuscript_at(
        &mut self,
        source: &DocumentNode,
        listed_children: &[&DocumentNode],
        source_parent: Option<&DocumentNode>,
        destination: Option<&DocumentNode>,
        title: &str,
        placement: (usize, &[DocumentNode]),
    ) -> Result<DocumentNode, DocumentError> {
        self.copy_at_placement(
            source,
            listed_children,
            source_parent,
            destination,
            title,
            ManuscriptPlacement {
                index: placement.0,
                siblings: placement.1,
                operation_id: None,
            },
        )
    }

    /// Resolves a previously committed copy or inserts it at the reviewed position.
    ///
    /// # Errors
    /// Changed bindings, a deleted copy, or an incompatible receipt reject the transaction.
    pub fn copy_at_placement(
        &mut self,
        source: &DocumentNode,
        listed_children: &[&DocumentNode],
        source_parent: Option<&DocumentNode>,
        destination: Option<&DocumentNode>,
        title: &str,
        placement: ManuscriptPlacement<'_>,
    ) -> Result<DocumentNode, DocumentError> {
        validate_copy_parents(source, source_parent, destination)?;
        self.copy_reviewed_documents(
            source,
            listed_children,
            source_parent,
            destination.or(source_parent),
            title,
            Some(placement),
        )
    }

    fn copy_reviewed_documents(
        &mut self,
        source: &DocumentNode,
        listed_children: &[&DocumentNode],
        source_parent: Option<&DocumentNode>,
        destination: Option<&DocumentNode>,
        title: &str,
        placement: Option<ManuscriptPlacement<'_>>,
    ) -> Result<DocumentNode, DocumentError> {
        validate_title(title)?;
        let transaction = self.database.transaction()?;
        let project = source.project_id;
        let schema =
            transaction.pragma_query_value(None, "user_version", |r| r.get::<_, u32>(0))?;
        if !crate::supported_current_schema(schema) {
            return Err(DocumentError::InvalidStoredData);
        }
        let receipt = placement
            .as_ref()
            .map(|p| p.receipt(source, listed_children, source_parent, destination, title))
            .transpose()?
            .flatten();
        if let Some(receipt) = &receipt
            && let Some(copy) = receipt.resolve(&transaction)?
        {
            return Ok(copy);
        }
        let placement = placement.map(|p| (p.index, p.siblings));
        if load_node(&transaction, project, source.id)? != *source {
            return Err(DocumentError::RevisionConflict);
        }
        let parent = reviewed_parent(
            &transaction,
            source,
            listed_children,
            source_parent,
            destination,
        )?;
        let actual_children = sibling_ids(&transaction, project, Some(source.id))?;
        if !actual_children
            .iter()
            .copied()
            .eq(listed_children.iter().map(|child| child.id))
        {
            return Err(DocumentError::RevisionConflict);
        }

        validate_placement(&transaction, project, parent, placement)?;
        let position: u32 = transaction.query_row(
            "SELECT COALESCE(MAX(position) + 1, 0) FROM document
             WHERE project_id = ?1 AND parent_id IS ?2",
            params![project.to_string(), parent.map(|id| id.to_string())],
            |r| r.get(0),
        )?;
        if source.kind == DocumentKind::Chapter
            && transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM document child JOIN document grandchild
             ON grandchild.project_id = child.project_id AND grandchild.parent_id = child.id
             WHERE child.project_id = ?1 AND child.parent_id = ?2)",
                params![project.to_string(), source.id.to_string()],
                |r| r.get::<_, bool>(0),
            )?
        {
            return Err(DocumentError::InvalidStoredData);
        }
        let timestamp = current_timestamp()?;
        let mut copy = copy_document(
            &transaction,
            source,
            parent,
            title.trim(),
            position,
            &timestamp,
            schema,
        )?;
        for (position, &child) in listed_children.iter().enumerate() {
            if child.kind != DocumentKind::Scene
                || child.parent_id != Some(source.id)
                || load_node(&transaction, project, child.id)? != *child
            {
                return Err(DocumentError::RevisionConflict);
            }
            copy_document(
                &transaction,
                child,
                Some(copy.id),
                &child.title,
                u32::try_from(position).map_err(|_| DocumentError::InvalidStoredData)?,
                &timestamp,
                schema,
            )?;
        }
        if let Some((index, siblings)) = placement {
            let mut ids: Vec<_> = siblings.iter().map(|node| node.id).collect();
            ids.insert(index, copy.id);
            write_order(&transaction, project, parent, &ids, &timestamp)?;
            copy.position = u32::try_from(index).map_err(|_| DocumentError::InvalidInput)?;
        }
        if let Some(receipt) = receipt {
            receipt.store(&transaction, copy.id)?;
        }
        transaction.commit()?;
        Ok(copy)
    }
}

fn validate_copy_parents(
    source: &DocumentNode,
    parent: Option<&DocumentNode>,
    destination: Option<&DocumentNode>,
) -> Result<(), DocumentError> {
    if source.parent_id != parent.map(|node| node.id)
        || parent.is_some_and(|node| {
            node.project_id != source.project_id
                || node.kind != DocumentKind::Chapter
                || node.parent_id.is_some()
        })
        || destination.is_some_and(|node| Some(node.id) == source.parent_id)
    {
        return Err(DocumentError::InvalidParent);
    }
    Ok(())
}

fn reviewed_parent(
    transaction: &Transaction<'_>,
    source: &DocumentNode,
    listed_children: &[&DocumentNode],
    source_parent: Option<&DocumentNode>,
    destination: Option<&DocumentNode>,
) -> Result<Option<EntityId>, DocumentError> {
    let project = source.project_id;
    Ok(match (source.kind, source.parent_id, destination) {
        (DocumentKind::Chapter, None, None) => None,
        (DocumentKind::Scene, Some(_), Some(target))
            if target.kind == DocumentKind::Chapter
                && target.parent_id.is_none()
                && target.project_id == project
                && listed_children.is_empty() =>
        {
            if let Some(reviewed) = source_parent {
                if load_node(transaction, project, reviewed.id)? != *reviewed {
                    return Err(DocumentError::RevisionConflict);
                }
            } else {
                validate_reorder_parent(transaction, project, source.parent_id)?;
            }
            if load_node(transaction, project, target.id)? != *target {
                return Err(DocumentError::RevisionConflict);
            }
            Some(target.id)
        }
        _ => return Err(DocumentError::InvalidParent),
    })
}

fn validate_placement(
    transaction: &Transaction<'_>,
    project: kraqel_domain::ProjectId,
    parent: Option<EntityId>,
    placement: Option<(usize, &[DocumentNode])>,
) -> Result<(), DocumentError> {
    if let Some((index, siblings)) = placement {
        if index > siblings.len() {
            return Err(DocumentError::InvalidInput);
        }
        let nodes = list_nodes(transaction, project)?;
        if !super::matches_reviewed_outline(
            nodes.iter().filter(|n| n.parent_id == parent),
            siblings,
        ) {
            return Err(DocumentError::RevisionConflict);
        }
    }
    Ok(())
}

fn copy_document(
    transaction: &Transaction<'_>,
    source: &DocumentNode,
    parent_id: Option<EntityId>,
    title: &str,
    position: u32,
    timestamp: &str,
    schema: u32,
) -> Result<DocumentNode, DocumentError> {
    let json: String = transaction
        .query_row(
            "SELECT content_json FROM document WHERE project_id = ?1 AND id = ?2
         AND length(CAST(content_json AS BLOB)) <= ?3",
            params![
                source.project_id.to_string(),
                source.id.to_string(),
                i64::try_from(MAX_EDITOR_DOCUMENT_BYTES)
                    .map_err(|_| DocumentError::InvalidInput)?
            ],
            |r| r.get(0),
        )
        .optional()?
        .ok_or(DocumentError::InvalidStoredData)?;
    let content: EditorDocument =
        serde_json::from_str(&json).map_err(|_| DocumentError::InvalidStoredData)?;
    validate_content(&content).map_err(|_| DocumentError::InvalidStoredData)?;
    if content.version == kraqel_domain::SCREENPLAY_DOCUMENT_VERSION
        && (schema != crate::SCREENPLAY_DATABASE_VERSION.0 || source.kind != DocumentKind::Scene)
    {
        return Err(DocumentError::InvalidStoredData);
    }
    let id = EntityId::new();
    transaction.execute(
        "INSERT INTO document (id, project_id, parent_id, kind, title, position, revision,
          content_json, plain_text, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, ?8, ?9, ?9)",
        params![
            id.to_string(),
            source.project_id.to_string(),
            parent_id.map(|p| p.to_string()),
            kind_name(source.kind),
            title,
            position,
            json,
            plain_text(&content),
            timestamp
        ],
    )?;
    Ok(DocumentNode {
        id,
        project_id: source.project_id,
        parent_id,
        kind: source.kind,
        title: title.into(),
        position,
        revision: 0,
    })
}
