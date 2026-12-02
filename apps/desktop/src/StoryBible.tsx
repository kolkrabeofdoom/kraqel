import { DeleteConfirmation } from "./DeleteConfirmation";
import type {
  DocumentNode,
  EntityId,
  EntityKind,
  ProjectId,
  StoryEntity,
  StoryEntityDetails,
} from "@kraqel/domain";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  createStoryEntity,
  createStoryRelation,
  deleteStoryEntity,
  deleteStoryRelation,
  linkStoryEntity,
  listStoryEntities,
  loadStoryEntity,
  mergeStoryEntities,
  updateStoryEntity,
} from "./commands";

interface StoryBibleProps {
  readonly projectId: ProjectId;
  readonly documents: readonly DocumentNode[];
  readonly activeDocumentId: EntityId | null;
  readonly onSelectDocument: (id: EntityId) => void;
}

interface PropertyDraft {
  readonly id: number;
  readonly key: string;
  readonly value: string;
}

function collectProperties(rows: readonly PropertyDraft[]): Record<string, string> | null {
  const values: Record<string, string> = Object.create(null);
  for (const row of rows) {
    const key = row.key.trim();
    if (!key || Object.hasOwn(values, key)) return null;
    values[key] = row.value;
  }
  return values;
}

const entityKinds: readonly EntityKind[] = ["character", "location", "faction", "item"];

export function StoryBible({
  projectId,
  documents,
  activeDocumentId,
  onSelectDocument,
}: StoryBibleProps) {
  const search = useRef<HTMLInputElement>(null);
  const [entities, setEntities] = useState<readonly StoryEntity[]>([]);
  const [allEntities, setAllEntities] = useState<readonly StoryEntity[]>([]);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<EntityKind | "">("");
  const [selectedId, setSelectedId] = useState<EntityId | null>(null);
  const [details, setDetails] = useState<StoryEntityDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [refreshVersion, setRefreshVersion] = useState(0);
  const activity = useRef(0);
  const refresh = () => setRefreshVersion((version) => version + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      listStoryEntities(projectId, query, kindFilter || null),
      listStoryEntities(projectId),
    ])
      .then(([result, complete]) => {
        if (!active) return;
        setEntities(result);
        setAllEntities(complete);
        setSelectedId((current) =>
          current && result.some(({ id }) => id === current) ? current : (result[0]?.id ?? null),
        );
      })
      .catch(() => active && setError("Die Story-Bibel konnte nicht durchsucht werden."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [kindFilter, projectId, query, refreshVersion]);

  useEffect(() => {
    if (!selectedId) {
      setDetails(null);
      return;
    }
    let active = true;
    setDetails((current) => (current?.entity.id === selectedId ? current : null));
    void loadStoryEntity(projectId, selectedId)
      .then((result) => active && setDetails(result))
      .catch(() => active && setError("Der Story-Bibel-Eintrag konnte nicht geladen werden."));
    return () => {
      active = false;
    };
  }, [projectId, selectedId, refreshVersion]);

  const create = async (name: string, kind: EntityKind) => {
    const before = activity.current;
    const entity = await createStoryEntity({ projectId, kind, name, properties: {} });
    if (activity.current === before) {
      setQuery("");
      setKindFilter("");
      setSelectedId(entity.id);
    }
    refresh();
  };

  return (
    <section className="story-bible" aria-labelledby="story-bible-title">
      <header className="story-bible-header">
        <div>
          <span className="eyebrow">Weltdaten</span>
          <h2 id="story-bible-title">Story-Bibel</h2>
        </div>
        <CreateEntityForm onCreate={create} onError={setError} />
      </header>

      {error ? (
        <p className="error-banner" role="alert">
          {error}
        </p>
      ) : null}

      <div className="story-bible-grid">
        <aside className="entity-browser" aria-label="Story-Bibel durchsuchen">
          <label htmlFor="entity-search">Suche</label>
          <input
            ref={search}
            id="entity-search"
            type="search"
            value={query}
            onChange={(event) => {
              activity.current++;
              setQuery(event.currentTarget.value);
            }}
            placeholder="Name oder Eigenschaft"
          />
          <label htmlFor="entity-kind-filter">Art</label>
          <select
            id="entity-kind-filter"
            value={kindFilter}
            onChange={(event) => {
              activity.current++;
              setKindFilter(event.currentTarget.value as EntityKind | "");
            }}
          >
            <option value="">Alle Arten</option>
            {entityKinds.map((kind) => (
              <option key={kind} value={kind}>
                {kindLabel(kind)}
              </option>
            ))}
          </select>
          <p className="result-count" aria-live="polite">
            {loading ? "Suche …" : `${entities.length} Einträge`}
          </p>
          <ul className="entity-list">
            {entities.map((entity) => (
              <li key={entity.id}>
                <button
                  type="button"
                  className={selectedId === entity.id ? "entity-button active" : "entity-button"}
                  aria-pressed={selectedId === entity.id}
                  onClick={() => {
                    activity.current++;
                    setSelectedId(entity.id);
                  }}
                >
                  <span>{entity.name}</span>
                  <small>{kindLabel(entity.kind)}</small>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div
          className="entity-details"
          onChangeCapture={() => {
            activity.current++;
          }}
        >
          {details && details.entity.id === selectedId ? (
            <EntityEditor
              key={details.entity.id}
              details={details}
              entities={allEntities}
              documents={documents}
              activeDocumentId={activeDocumentId}
              onSelectDocument={onSelectDocument}
              onChanged={refresh}
              onDeleted={(returnFocus) => {
                const removed = details.entity.id;
                setEntities((current) => current.filter((entity) => entity.id !== removed));
                setAllEntities((current) => current.filter((entity) => entity.id !== removed));
                setSelectedId((current) =>
                  current === removed
                    ? (entities.find((entity) => entity.id !== removed)?.id ?? null)
                    : current,
                );
                setDetails((current) => (current?.entity.id === removed ? null : current));
                refresh();
                if (returnFocus) search.current?.focus();
              }}
              onError={setError}
            />
          ) : (
            <p className="empty-editor">Lege einen Eintrag an oder wähle einen aus.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function CreateEntityForm({
  onCreate,
  onError,
}: {
  readonly onCreate: (name: string, kind: EntityKind) => Promise<void>;
  readonly onError: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<EntityKind>("character");
  const [creating, setCreating] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      await onCreate(name, kind);
      setName("");
    } catch {
      onError("Der Story-Bibel-Eintrag konnte nicht angelegt werden.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <form className="create-entity-form" onSubmit={(event) => void submit(event)}>
      <label htmlFor="new-entity-kind">Art</label>
      <select
        disabled={creating}
        id="new-entity-kind"
        value={kind}
        onChange={(event) => setKind(event.currentTarget.value as EntityKind)}
      >
        {entityKinds.map((value) => (
          <option key={value} value={value}>
            {kindLabel(value)}
          </option>
        ))}
      </select>
      <label htmlFor="new-entity-name">Name</label>
      <input
        readOnly={creating}
        id="new-entity-name"
        value={name}
        maxLength={240}
        required
        onChange={(event) => setName(event.currentTarget.value)}
      />
      <button type="submit" className="compact" disabled={creating}>
        + Eintrag
      </button>
    </form>
  );
}

function EntityEditor({
  details,
  entities,
  documents,
  activeDocumentId,
  onSelectDocument,
  onChanged,
  onDeleted,
  onError,
}: {
  readonly details: StoryEntityDetails;
  readonly entities: readonly StoryEntity[];
  readonly documents: readonly DocumentNode[];
  readonly activeDocumentId: EntityId | null;
  readonly onSelectDocument: (id: EntityId) => void;
  readonly onChanged: () => void;
  readonly onDeleted: (returnFocus: boolean) => void;
  readonly onError: (message: string) => void;
}) {
  const nameField = useRef<HTMLInputElement>(null);
  const relationsHeading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(details.entity.name);
  const [kind, setKind] = useState(details.entity.kind);
  const [properties, setProperties] = useState<readonly PropertyDraft[]>(() =>
    Object.entries(details.entity.properties).map(([key, value], id) => ({ id, key, value })),
  );
  const [nextPropertyId, setNextPropertyId] = useState(properties.length);
  const [relationKind, setRelationKind] = useState("");
  const relationTargets = useMemo(
    () => entities.filter(({ id }) => id !== details.entity.id),
    [details.entity.id, entities],
  );
  const [targetId, setTargetId] = useState<EntityId | "">(relationTargets[0]?.id ?? "");
  const mergeCandidates = useMemo(
    () =>
      entities.filter(
        ({ id, kind: candidateKind }) =>
          id !== details.entity.id && candidateKind === details.entity.kind,
      ),
    [details.entity.id, details.entity.kind, entities],
  );
  const [mergeSourceId, setMergeSourceId] = useState<EntityId | "">("");
  const [mergeStatus, setMergeStatus] = useState<string | null>(null);
  const selectedMergeSourceId = mergeCandidates.some(({ id }) => id === mergeSourceId)
    ? mergeSourceId
    : (mergeCandidates[0]?.id ?? "");
  const mergeSource = mergeCandidates.find(({ id }) => id === selectedMergeSourceId);
  const mergePropertyAdditions = mergeSource
    ? Object.keys(mergeSource.properties).filter(
        (key) => !Object.hasOwn(details.entity.properties, key),
      )
    : [];
  const mergePropertyConflicts = mergeSource
    ? Object.keys(mergeSource.properties).filter(
        (key) =>
          Object.hasOwn(details.entity.properties, key) &&
          mergeSource.properties[key] !== details.entity.properties[key],
      )
    : [];
  const sceneTitle = documents.find(({ id }) => id === activeDocumentId)?.title;

  const propertyMap = collectProperties(properties);
  const savedProperties = details.entity.properties;
  const hasDraft =
    name !== details.entity.name ||
    kind !== details.entity.kind ||
    !propertyMap ||
    Object.keys(savedProperties).length !== properties.length ||
    Object.entries(propertyMap).some(
      ([key, value]) => !Object.hasOwn(savedProperties, key) || savedProperties[key] !== value,
    );

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!propertyMap) {
      onError("Eigenschaftsnamen müssen eindeutig und nicht leer sein.");
      return;
    }
    setBusy(true);
    try {
      const saved = await updateStoryEntity({
        projectId: details.entity.projectId,
        entityId: details.entity.id,
        kind,
        name,
        properties: propertyMap,
      });
      setName(saved.name);
      setKind(saved.kind);
      setProperties(
        properties.map((row) => ({
          ...row,
          key: row.key.trim(),
          value: saved.properties[row.key.trim()] ?? row.value,
        })),
      );
      onChanged();
    } catch {
      onError("Der Story-Bibel-Eintrag konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  };

  const addRelation = async (event: FormEvent) => {
    event.preventDefault();
    if (!targetId) return;
    try {
      await createStoryRelation(
        details.entity.projectId,
        details.entity.id,
        targetId,
        relationKind,
      );
      setRelationKind("");
      onChanged();
    } catch {
      onError("Die Beziehung konnte nicht angelegt werden.");
    }
  };

  const mergeDuplicate = async () => {
    if (!mergeSource || busy || hasDraft) return;
    const trigger = document.activeElement;
    setBusy(true);
    setMergeStatus("Einträge werden zusammengeführt …");
    try {
      const merged = await mergeStoryEntities(
        details.entity.projectId,
        mergeSource.id,
        details.entity.id,
      );
      const mergedProperties = Object.entries(merged.entity.properties).map(([key, value], id) => ({
        id,
        key,
        value,
      }));
      setProperties(mergedProperties);
      setNextPropertyId(mergedProperties.length);
      setMergeSourceId("");
      setMergeStatus(`„${mergeSource.name}“ wurde in „${details.entity.name}“ zusammengeführt.`);
      if (document.activeElement === trigger) nameField.current?.focus();
      onChanged();
    } catch {
      setMergeStatus(null);
      onError("Die Einträge konnten nicht zusammengeführt werden. Es wurden keine Daten geändert.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <form className="entity-edit-form" onSubmit={(event) => void save(event)}>
        <div className="entity-title-row">
          <div>
            <span className="eyebrow">{kindLabel(details.entity.kind)}</span>
            <h3>{details.entity.name}</h3>
          </div>
          <DeleteConfirmation
            label="Löschen"
            confirmLabel={`„${details.entity.name}“ samt Beziehungen löschen`}
            busy={busy}
            onConfirm={async () => {
              const trigger = document.activeElement;
              setBusy(true);
              try {
                await deleteStoryEntity(details.entity.projectId, details.entity.id);
                onDeleted(document.activeElement === trigger);
              } catch {
                onError("Der Story-Bibel-Eintrag konnte nicht gelöscht werden.");
              } finally {
                setBusy(false);
              }
            }}
          />
        </div>
        <div className="form-row">
          <label htmlFor="edit-entity-kind">Art</label>
          <select
            disabled={busy}
            id="edit-entity-kind"
            value={kind}
            onChange={(event) => setKind(event.currentTarget.value as EntityKind)}
          >
            {entityKinds.map((value) => (
              <option key={value} value={value}>
                {kindLabel(value)}
              </option>
            ))}
          </select>
          <label htmlFor="edit-entity-name">Name</label>
          <input
            ref={nameField}
            readOnly={busy}
            id="edit-entity-name"
            value={name}
            maxLength={240}
            required
            onChange={(event) => setName(event.currentTarget.value)}
          />
        </div>
        <fieldset disabled={busy}>
          <legend>Freie Eigenschaften</legend>
          {properties.map((property) => (
            <div className="property-row" key={property.id}>
              <label className="visually-hidden" htmlFor={`property-key-${property.id}`}>
                Eigenschaftsname
              </label>
              <input
                id={`property-key-${property.id}`}
                placeholder="Eigenschaft"
                value={property.key}
                maxLength={80}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setProperties((current) =>
                    current.map((item) =>
                      item.id === property.id ? { ...item, key: value } : item,
                    ),
                  );
                }}
              />
              <label className="visually-hidden" htmlFor={`property-value-${property.id}`}>
                Eigenschaftswert
              </label>
              <input
                id={`property-value-${property.id}`}
                placeholder="Wert"
                value={property.value}
                maxLength={2000}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setProperties((current) =>
                    current.map((item) => (item.id === property.id ? { ...item, value } : item)),
                  );
                }}
              />
              <button
                type="button"
                className="secondary compact"
                aria-label={`Eigenschaft ${property.key || "ohne Namen"} entfernen`}
                onClick={() =>
                  setProperties((current) => current.filter(({ id }) => id !== property.id))
                }
              >
                −
              </button>
            </div>
          ))}
          <button
            type="button"
            className="secondary compact"
            onClick={() => {
              setProperties((current) => [...current, { id: nextPropertyId, key: "", value: "" }]);
              setNextPropertyId((current) => current + 1);
            }}
          >
            + Eigenschaft
          </button>
        </fieldset>
        <button type="submit" disabled={busy}>
          Eintrag speichern
        </button>
      </form>

      <section className="detail-section" aria-labelledby="merge-duplicates-title">
        <h4 id="merge-duplicates-title">Dublette zusammenführen</h4>
        <p className="muted">
          Der geöffnete Eintrag „{details.entity.name}“ bleibt erhalten. Fehlende Eigenschaften und
          alle Referenzen des gewählten Dubletts werden übernommen; bei unterschiedlichen Werten
          gewinnt der geöffnete Eintrag. Das gilt auch für visuelle Profile; Ausschlüsse werden
          vereinigt.
        </p>
        {mergeCandidates.length ? (
          <div className="merge-entity-panel">
            <label htmlFor="merge-source-entity">Doppelten Eintrag wählen</label>
            <select
              id="merge-source-entity"
              value={selectedMergeSourceId}
              onChange={(event) => {
                setMergeSourceId(event.currentTarget.value as EntityId);
                setMergeStatus(null);
              }}
            >
              {mergeCandidates.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.name}
                </option>
              ))}
            </select>
            {mergeSource ? (
              <div className="merge-preview" aria-live="polite">
                <p>
                  <strong>Vorschau:</strong> {mergePropertyAdditions.length} fehlende Eigenschaften
                  werden ergänzt; {mergePropertyConflicts.length} unterschiedliche Werte bleiben
                  beim geöffneten Eintrag.
                </p>
                {mergePropertyConflicts.length ? (
                  <ul>
                    {mergePropertyConflicts.map((key) => (
                      <li key={key}>
                        <strong>{key}:</strong> „{details.entity.properties[key]}“ bleibt statt „
                        {mergeSource.properties[key]}“
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            {hasDraft && (
              <p>
                Speichere die Änderungen am geöffneten Eintrag, bevor du die Dublette
                zusammenführst.
              </p>
            )}
            {mergeSource && (
              <DeleteConfirmation
                key={mergeSource.id}
                label={`Dublette in „${details.entity.name}“ zusammenführen`}
                confirmLabel={`„${mergeSource.name}“ in „${details.entity.name}“ übernehmen und Dublette löschen`}
                busy={busy || hasDraft}
                onConfirm={mergeDuplicate}
              />
            )}
          </div>
        ) : (
          <p className="muted">Kein weiterer Eintrag derselben Art ist vorhanden.</p>
        )}
        <p className="status-line" role="status" aria-live="polite">
          {mergeStatus}
        </p>
      </section>

      <section className="detail-section" aria-labelledby="relations-title">
        <h4 id="relations-title" ref={relationsHeading} tabIndex={-1}>
          Beziehungen
        </h4>
        <ul className="relation-list">
          {details.outgoingRelations.map((relation) => (
            <li key={relation.id}>
              <span>
                <small>Ausgehend:</small> {details.entity.name} → <strong>{relation.kind}</strong> →{" "}
                {entityName(entities, relation.targetEntityId)}
              </span>
              <DeleteConfirmation
                label="Entfernen"
                confirmLabel={`Beziehung „${relation.kind}“ zu „${entityName(entities, relation.targetEntityId)}“ entfernen`}
                busy={busy}
                onConfirm={async () => {
                  const trigger = document.activeElement;
                  setBusy(true);
                  try {
                    await deleteStoryRelation(details.entity.projectId, relation.id);
                    if (document.activeElement === trigger) relationsHeading.current?.focus();
                    onChanged();
                  } catch {
                    onError("Die Beziehung konnte nicht gelöscht werden.");
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </li>
          ))}
          {details.incomingRelations.map((relation) => (
            <li key={relation.id}>
              <span>
                <small>Eingehend:</small> {entityName(entities, relation.sourceEntityId)} →{" "}
                <strong>{relation.kind}</strong> → {details.entity.name}
              </span>
            </li>
          ))}
        </ul>
        {relationTargets.length ? (
          <form className="relation-form" onSubmit={(event) => void addRelation(event)}>
            <label htmlFor="relation-kind">Beziehungsart</label>
            <input
              id="relation-kind"
              value={relationKind}
              maxLength={80}
              required
              onChange={(event) => setRelationKind(event.currentTarget.value)}
              placeholder="z. B. kennt"
            />
            <label htmlFor="relation-target">Ziel</label>
            <select
              id="relation-target"
              value={targetId}
              required
              onChange={(event) => setTargetId(event.currentTarget.value as EntityId)}
            >
              {relationTargets.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.name}
                </option>
              ))}
            </select>
            <button type="submit" className="compact">
              Beziehung anlegen
            </button>
          </form>
        ) : (
          <p className="muted">Für eine Beziehung braucht es noch einen zweiten Eintrag.</p>
        )}
      </section>

      <section className="detail-section" aria-labelledby="backlinks-title">
        <div className="section-heading">
          <h4 id="backlinks-title">Szenen-Rückverweise</h4>
          {activeDocumentId && sceneTitle ? (
            <button
              type="button"
              className="compact"
              onClick={() =>
                void linkStoryEntity(details.entity.projectId, activeDocumentId, details.entity.id)
                  .then(onChanged)
                  .catch(() => onError("Die Szene konnte nicht verknüpft werden."))
              }
            >
              Mit „{sceneTitle}“ verknüpfen
            </button>
          ) : null}
        </div>
        <ul className="backlink-list">
          {details.backlinks.map((backlink) => (
            <li key={`${backlink.documentId}-${backlink.role}`}>
              <button
                type="button"
                className="secondary"
                onClick={() => onSelectDocument(backlink.documentId)}
              >
                {backlink.documentTitle}
              </button>
            </li>
          ))}
        </ul>
        {!details.backlinks.length ? (
          <p className="muted">Noch keine Szene verweist auf diesen Eintrag.</p>
        ) : null}
      </section>
    </div>
  );
}

function entityName(entities: readonly StoryEntity[], id: EntityId): string {
  return entities.find((entity) => entity.id === id)?.name ?? "Unbekannter Eintrag";
}

function kindLabel(kind: EntityKind): string {
  switch (kind) {
    case "character":
      return "Figur";
    case "location":
      return "Ort";
    case "faction":
      return "Fraktion";
    case "item":
      return "Gegenstand";
  }
}
