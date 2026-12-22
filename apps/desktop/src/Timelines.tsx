import type {
  DocumentNode,
  EntityId,
  ProjectId,
  StoryEntity,
  Timeline,
  TimelineDetails,
  TimelineMode,
} from "@kraqel/domain";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DeleteConfirmation } from "./DeleteConfirmation";
import {
  createTimeline,
  createTimelineEvent,
  deleteTimeline,
  deleteTimelineEvent,
  linkTimelineEvent,
  listStoryEntities,
  listTimelines,
  loadTimeline,
  reorderTimelineEvents,
} from "./commands";

type EventDraft = { title: string; time: string };
const emptyDraft: EventDraft = { title: "", time: "" };

export function Timelines({
  projectId,
  documents,
  activeDocumentId,
  onSelectDocument,
}: {
  readonly projectId: ProjectId;
  readonly documents: readonly DocumentNode[];
  readonly activeDocumentId: EntityId | null;
  readonly onSelectDocument: (id: EntityId) => void;
}) {
  const [timelines, setTimelines] = useState<readonly Timeline[]>([]);
  const [selectedId, setSelectedId] = useState<EntityId | null>(null);
  const [details, setDetails] = useState<TimelineDetails | null>(null);
  const [entities, setEntities] = useState<readonly StoryEntity[]>([]);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<TimelineMode>("relative");
  const [drafts, setDrafts] = useState<ReadonlyMap<EntityId, EventDraft>>(new Map());
  const draft = selectedId ? (drafts.get(selectedId) ?? emptyDraft) : emptyDraft;
  const selectionActivity = useRef(0);
  const [detailsVersion, setDetailsVersion] = useState(0);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [linkEntityId, setLinkEntityId] = useState<EntityId | "">("");
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const busy = writing || initializing || detailsLoading;

  function select(id: EntityId) {
    if (id !== selectedId) {
      setDetails(null);
      setSelectedId(id);
    } else if (!details && !detailsLoading) {
      reloadDetails();
    }
    selectionActivity.current++;
  }

  function editDraft(change: Partial<EventDraft>) {
    if (!selectedId) return;
    selectionActivity.current++;
    setDrafts((current) =>
      new Map(current).set(selectedId, { ...(current.get(selectedId) ?? emptyDraft), ...change }),
    );
  }

  async function write(operation: () => Promise<void>, failure: string) {
    if (busy) return;
    setWriting(true);
    setError(null);
    try {
      await operation();
    } catch {
      setError(failure);
    } finally {
      setWriting(false);
    }
  }

  function reloadDetails() {
    setDetailsLoading(true);
    setDetailsVersion((version) => version + 1);
  }

  useEffect(() => {
    let active = true;
    void Promise.all([listTimelines(projectId), listStoryEntities(projectId)])
      .then(([lines, lore]) => {
        if (active) {
          setTimelines(lines);
          setEntities(lore);
          setSelectedId(lines[0]?.id ?? null);
          setLinkEntityId(lore[0]?.id ?? "");
        }
      })
      .catch(() => active && setError("Die Zeitebenen konnten nicht geladen werden."))
      .finally(() => active && setInitializing(false));
    return () => {
      active = false;
    };
  }, [projectId]);
  useEffect(() => {
    if (!selectedId) {
      setDetails(null);
      setDetailsLoading(false);
      return;
    }
    let active = true;
    setDetailsLoading(true);
    void loadTimeline(projectId, selectedId)
      .then((value) => active && setDetails(value))
      .catch(() => {
        if (active) {
          setDetails(null);
          setError("Die Zeitebene konnte nicht geladen werden.");
        }
      })
      .finally(() => active && setDetailsLoading(false));
    return () => {
      active = false;
    };
  }, [projectId, selectedId, detailsVersion]);

  const addTimeline = async (event: FormEvent) => {
    event.preventDefault();
    const activity = selectionActivity.current;
    await write(async () => {
      const created = await createTimeline(projectId, name, mode);
      setTimelines((current) => [...current, created]);
      setName("");
      if (selectionActivity.current === activity) select(created.id);
    }, "Die Zeitebene konnte nicht angelegt werden.");
  };

  const addEvent = async (event: FormEvent) => {
    event.preventDefault();
    if (!details || details.timeline.id !== selectedId) return;
    const { id, mode } = details.timeline;
    await write(async () => {
      await createTimelineEvent(
        projectId,
        id,
        draft.title,
        "",
        mode === "absolute" ? draft.time : null,
      );
      setDrafts((current) => {
        if (current.get(id) !== draft) return current;
        const next = new Map(current);
        next.delete(id);
        return next;
      });
      reloadDetails();
    }, "Das Ereignis konnte nicht angelegt werden.");
  };

  const move = async (id: EntityId, delta: number) => {
    if (!details) return;
    const ids = details.events.map((item) => item.id);
    const index = ids.indexOf(id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    await write(async () => {
      await reorderTimelineEvents(projectId, details.timeline.id, ids);
      reloadDetails();
    }, "Die Reihenfolge der Ereignisse konnte nicht gespeichert werden.");
  };

  const link = async (id: EntityId, documentId: EntityId | null, entityId: EntityId | null) => {
    if (!details) return;
    await write(async () => {
      await linkTimelineEvent(projectId, details.timeline.id, id, documentId, entityId);
      reloadDetails();
    }, "Die Verknüpfung konnte nicht gespeichert werden.");
  };
  const sceneTitle = documents.find(({ id }) => id === activeDocumentId)?.title;
  const entityName = (id: EntityId) =>
    entities.find((item) => item.id === id)?.name ?? "Unbekannter Eintrag";
  const documentTitle = (id: EntityId) =>
    documents.find((item) => item.id === id)?.title ?? "Unbekannte Szene";

  return (
    <section className="structure-view" aria-labelledby="timeline-title">
      <header className="structure-header">
        <div>
          <span className="eyebrow">Zeitmodell</span>
          <h2 id="timeline-title">Parallele Timelines</h2>
        </div>
        <form className="inline-form" onSubmit={(event) => void addTimeline(event)}>
          <label htmlFor="timeline-name">Zeitebene</label>
          <input
            ref={nameInput}
            readOnly={writing}
            id="timeline-name"
            value={name}
            required
            maxLength={120}
            onChange={(event) => setName(event.currentTarget.value)}
          />
          <label htmlFor="timeline-mode">Ordnung</label>
          <select
            disabled={writing}
            id="timeline-mode"
            value={mode}
            onChange={(event) => setMode(event.currentTarget.value as TimelineMode)}
          >
            <option value="relative">Relativ</option>
            <option value="absolute">Absolut</option>
          </select>
          <button type="submit" className="compact" disabled={busy}>
            + Zeitebene
          </button>
        </form>
      </header>
      {error ? (
        <p className="error-banner" role="alert">
          {error}
        </p>
      ) : null}
      <div className="timeline-layout">
        <aside className="timeline-list" aria-label="Zeitebenen">
          <ul>
            {timelines.map((timeline) => (
              <li key={timeline.id}>
                <button
                  type="button"
                  className={selectedId === timeline.id ? "active" : "secondary"}
                  onClick={() => select(timeline.id)}
                >
                  {timeline.name}
                  <small>{timeline.mode === "absolute" ? "Absolut" : "Relativ"}</small>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <div className="timeline-detail">
          {details && details.timeline.id === selectedId ? (
            <>
              <div className="section-heading">
                <div>
                  <span className="eyebrow">
                    {details.timeline.mode === "absolute" ? "Absolute Ordnung" : "Relative Ordnung"}
                  </span>
                  <h3>{details.timeline.name}</h3>
                </div>
                <DeleteConfirmation
                  key={details.timeline.id}
                  label="Zeitebene löschen"
                  confirmLabel="Zeitebene samt Ereignissen löschen"
                  busy={busy}
                  onConfirm={async () => {
                    const trigger = document.activeElement;
                    const removed = details.timeline.id;
                    setError(null);
                    setWriting(true);
                    try {
                      await deleteTimeline(projectId, removed);
                      setTimelines((current) => current.filter(({ id }) => id !== removed));
                      setDrafts((current) => {
                        const next = new Map(current);
                        next.delete(removed);
                        return next;
                      });
                      setSelectedId((current) =>
                        current === removed
                          ? (timelines.find(({ id }) => id !== removed)?.id ?? null)
                          : current,
                      );
                      if (document.activeElement === trigger) nameInput.current?.focus();
                    } catch {
                      setError("Die Zeitebene konnte nicht gelöscht werden.");
                    } finally {
                      setWriting(false);
                    }
                  }}
                />
              </div>
              <form className="inline-form event-form" onSubmit={(event) => void addEvent(event)}>
                <label htmlFor="event-title">Ereignis</label>
                <input
                  ref={titleInput}
                  id="event-title"
                  value={draft.title}
                  required
                  maxLength={240}
                  onChange={(event) => editDraft({ title: event.currentTarget.value })}
                />
                {details.timeline.mode === "absolute" ? (
                  <>
                    <label htmlFor="event-time">Zeitpunkt</label>
                    <input
                      id="event-time"
                      value={draft.time}
                      required
                      maxLength={80}
                      placeholder="z. B. 2042-05-17"
                      onChange={(event) => editDraft({ time: event.currentTarget.value })}
                    />
                  </>
                ) : null}
                <button type="submit" className="compact" disabled={busy}>
                  + Ereignis
                </button>
              </form>
              <ol className="event-list">
                {details.events.map((item, index) => (
                  <li key={item.id}>
                    <div className="event-heading">
                      <div>
                        {item.timeValue ? (
                          <time>{item.timeValue}</time>
                        ) : (
                          <span className="eyebrow">Position {index + 1}</span>
                        )}
                        <h4>{item.title}</h4>
                      </div>
                      <DeleteConfirmation
                        label="Löschen"
                        ariaLabel={`${item.title} löschen`}
                        confirmLabel="Ereignis löschen"
                        busy={busy}
                        onConfirm={async () => {
                          const trigger = document.activeElement;
                          setError(null);
                          setWriting(true);
                          try {
                            await deleteTimelineEvent(projectId, item.id);
                            reloadDetails();
                            if (document.activeElement === trigger) titleInput.current?.focus();
                          } catch {
                            setError("Das Ereignis konnte nicht gelöscht werden.");
                          } finally {
                            setWriting(false);
                          }
                        }}
                      />
                    </div>
                    <div className="event-links">
                      {item.documentIds.map((id) => (
                        <button
                          type="button"
                          className="secondary compact"
                          key={id}
                          onClick={() => onSelectDocument(id)}
                        >
                          Szene: {documentTitle(id)}
                        </button>
                      ))}
                      {item.entityIds.map((id) => (
                        <span className="link-chip" key={id}>
                          Entität: {entityName(id)}
                        </span>
                      ))}
                    </div>
                    <div className="event-actions">
                      <button
                        type="button"
                        className="secondary compact"
                        disabled={busy || index === 0}
                        onClick={() => void move(item.id, -1)}
                      >
                        Nach oben
                      </button>
                      <button
                        type="button"
                        className="secondary compact"
                        disabled={busy || index === details.events.length - 1}
                        onClick={() => void move(item.id, 1)}
                      >
                        Nach unten
                      </button>
                      {activeDocumentId && sceneTitle ? (
                        <button
                          type="button"
                          className="compact"
                          disabled={busy}
                          onClick={() => void link(item.id, activeDocumentId, null)}
                        >
                          Mit „{sceneTitle}“ verknüpfen
                        </button>
                      ) : null}
                      <select
                        aria-label={`Entität für ${item.title}`}
                        value={linkEntityId}
                        onChange={(event) => setLinkEntityId(event.currentTarget.value as EntityId)}
                      >
                        <option value="">Entität wählen</option>
                        {entities.map((entity) => (
                          <option key={entity.id} value={entity.id}>
                            {entity.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="compact"
                        disabled={busy || !linkEntityId}
                        onClick={() => void link(item.id, null, linkEntityId || null)}
                      >
                        Entität verknüpfen
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="empty-editor">Lege eine Zeitebene an oder wähle eine aus.</p>
          )}
        </div>
      </div>
    </section>
  );
}
