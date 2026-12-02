import { ManuscriptPositionSelect } from "./ManuscriptPositionSelect";
import { ManuscriptSceneFinder } from "./ManuscriptSceneFinder";
import { ManuscriptPassageNavigation } from "./ManuscriptPassageNavigation";
import { ManuscriptCopyForm, type ManuscriptCopyAttempt } from "./ManuscriptCopyForm";
import { DeleteConfirmation } from "./DeleteConfirmation";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { parseEntityId, type DocumentNode, type EntityId } from "@kraqel/domain";
import {
  AutosaveController,
  editorDocumentVersion,
  buildDocumentTree,
  countWords,
  type AutosaveStatus,
  type DocumentTreeNode,
  type EditorDocument,
} from "@kraqel/editor";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createDocument,
  confirmManuscriptCopy,
  duplicateManuscript,
  deleteDocument,
  importTextDocument,
  importDocxDocument,
  KraqelCommandError,
  loadDocument,
  renameDocument,
  moveSceneToChapter,
  moveChapterToPosition,
  readManuscriptOutline,
  reorderDocuments,
  saveDocument,
  requestSceneDraftCopy,
  type SceneDraftCopyRequest,
  type StoredDocument,
  type Workspace,
} from "./commands";
import { StoryBible } from "./StoryBible";
import { PlotBoard } from "./PlotBoard";
import { Timelines } from "./Timelines";
import { VersionControl } from "./VersionControl";
import { Exports } from "./Exports";
import { TextAssistant } from "./TextAssistant";
import { Continuity } from "./Continuity";
import { MediaLibrary } from "./MediaLibrary";
import { VisualProfiles } from "./VisualProfiles";
import { PromptBuilder } from "./PromptBuilder";
import { ScreenplayBlock } from "./screenplay";
import { ScreenplayControls } from "./ScreenplayControls";

interface EditorWorkspaceProps {
  readonly initialWorkspace: Workspace;
  readonly onClose: () => void;
}

type WorkspaceView =
  | "manuscript"
  | "storyBible"
  | "plotBoard"
  | "timelines"
  | "continuity"
  | "media"
  | "visuals"
  | "prompts"
  | "versions"
  | "exports"
  | "textAi";

const navigationGroups: readonly {
  readonly label: string;
  readonly items: readonly { readonly view: WorkspaceView; readonly label: string }[];
}[] = [
  {
    label: "Schreiben",
    items: [
      { view: "manuscript", label: "Manuskript" },
      { view: "storyBible", label: "Story-Bibel" },
    ],
  },
  {
    label: "Planen",
    items: [
      { view: "plotBoard", label: "Plotboard" },
      { view: "timelines", label: "Timelines" },
      { view: "continuity", label: "Kontinuität" },
    ],
  },
  {
    label: "Material",
    items: [
      { view: "media", label: "Medien" },
      { view: "visuals", label: "Visuelle Profile" },
      { view: "prompts", label: "Bildprompts" },
    ],
  },
  {
    label: "Werkzeuge",
    items: [
      { view: "versions", label: "Versionen" },
      { view: "exports", label: "Export" },
      { view: "textAi", label: "KI-Entwurf" },
    ],
  },
];

interface EditingTitle {
  readonly parentId: DocumentNode["parentId"];
  readonly dirty: boolean;
  readonly input: HTMLInputElement;
}

type TrackTitleEditing = (id: EntityId, title: EditingTitle | null) => void;

type StudioWorkspace = Workspace & {
  readonly outlineRead?: "pending" | "failed" | "sceneChanged" | "titleMoved";
  readonly blockedSceneId?: EntityId;
  readonly misplacedTitleIds?: readonly EntityId[];
};

function includeCreatedNode(documents: readonly DocumentNode[], node: DocumentNode) {
  return documents.some(({ id }) => id === node.id) ? documents : [...documents, node];
}

const unconfirmedCopyError =
  "Die Anlage der Fassung konnte nicht bestätigt werden. Prüfe den Beleg oder führe denselben Auftrag erneut aus.";
const unconfirmedReceiptError =
  "Der Beleg für die Fassung konnte nicht bestätigt werden. Der ursprüngliche Auftrag bleibt offen.";

export function EditorWorkspace({ initialWorkspace, onClose }: EditorWorkspaceProps) {
  const [workspace, setWorkspace] = useState<StudioWorkspace>(initialWorkspace);
  const tree = useMemo(() => buildDocumentTree(workspace.documents), [workspace.documents]);
  const [activeScene, setActiveScene] = useState<{
    id: EntityId | null;
    passage: { query: string } | null;
  }>(() => ({
    id: tree.find((chapter) => chapter.children.length > 0)?.children[0]?.id ?? null,
    passage: null,
  }));
  const activeId = activeScene.id;
  const selectScene = (id: EntityId | null, passageQuery?: string) =>
    setActiveScene({ id, passage: passageQuery ? { query: passageQuery } : null });
  const [stored, setStored] = useState<StoredDocument | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [failedScene, setFailedScene] = useState<EntityId | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<WorkspaceView>("manuscript");
  const [docxChapter, setDocxChapter] = useState<EntityId | null>(null);
  const [movingParents, setMovingParents] = useState<readonly (EntityId | null)[]>([]);
  const [changingOutline, setChangingOutline] = useState(false);
  const [creatingChapter, setCreatingChapter] = useState(false);
  const [importing, setImporting] = useState(false);
  const [sceneNotice, setSceneNotice] = useState<string | { text: string; nodeId: EntityId }>("");
  const [unconfirmedCopy, setUnconfirmedCopy] = useState<ManuscriptCopyAttempt | null>(null);
  const projectExitDialog = useRef<HTMLDialogElement>(null);
  const sceneRequest = useRef(false);
  const sceneActivity = useRef(0);
  const noteSceneActivity = useCallback(() => {
    sceneActivity.current++;
  }, []);
  const editingTitles = useRef(new Map<EntityId, EditingTitle>());
  const [blockedTitleId, setBlockedTitleId] = useState<EntityId | null>(null);
  const trackTitleEditing = useCallback<TrackTitleEditing>((id, title) => {
    if (title) editingTitles.current.set(id, title);
    else editingTitles.current.delete(id);
    if (!title?.dirty) setBlockedTitleId((current) => (current === id ? null : current));
  }, []);
  const titleBlocksRemoval = (target?: EntityId) => {
    for (const [id, title] of editingTitles.current) {
      if (title.dirty && (target === undefined || target === id || target === title.parentId)) {
        setBlockedTitleId(id);
        title.input.focus();
        return true;
      }
    }
    return false;
  };
  const outlineHeading = useRef<HTMLHeadingElement>(null);
  const [deletingId, setDeletingId] = useState<EntityId | null>(null);
  const deleting = deletingId !== null;
  const docxHeading = useRef<HTMLHeadingElement>(null);
  const pendingSave = useRef<(() => Promise<boolean>) | null>(null);
  const mayLeave = async () => {
    if (!pendingSave.current || (await pendingSave.current())) return true;
    setError(
      "Die aktive Szene konnte nicht gespeichert werden. Der Entwurf bleibt im Editor geöffnet.",
    );
    return false;
  };
  const leaveIfSaved = async (leave: () => void, closesOutline = false) => {
    if (closesOutline && titleBlocksRemoval()) return;
    const activity = ++sceneActivity.current;
    if ((await mayLeave()) && sceneActivity.current === activity) {
      if (closesOutline && titleBlocksRemoval()) return;
      setSceneNotice("");
      setDocxChapter(null);
      if (closesOutline)
        setActiveScene((current) => (current.passage ? { ...current, passage: null } : current));
      leave();
    }
  };
  useEffect(() => {
    if (docxChapter) docxHeading.current?.focus();
  }, [docxChapter]);

  const requestOutline = () => setWorkspace((current) => ({ ...current, outlineRead: "pending" }));
  const reportTreeFailure = (cause: unknown, failure: string, conflict: string) => {
    if (cause instanceof KraqelCommandError && cause.code === "CONFLICT") {
      setError(conflict);
      requestOutline();
    } else {
      setError(failure);
    }
  };
  const closeSceneAndRefresh = () =>
    void leaveIfSaved(() => {
      selectScene(null);
      setError(null);
      requestOutline();
      outlineHeading.current?.focus();
    });
  const manuscriptOpen = view === "manuscript";
  const loadedRevision = stored?.node.id === activeId ? stored?.node.revision : undefined;

  useEffect(() => {
    if (workspace.outlineRead !== "pending") return;
    let active = true;
    const currentScene =
      manuscriptOpen && activeId
        ? workspace.documents.find(({ id }) => id === activeId)
        : undefined;
    void readManuscriptOutline(workspace.project.id)
      .then((documents) => {
        if (!active) return;
        const refreshedScene = currentScene && documents.find(({ id }) => id === currentScene.id);
        const misplacedTitleIds = [...editingTitles.current]
          .filter(
            ([id, { parentId }]) =>
              !documents.some((node) => node.id === id && node.parentId === parentId),
          )
          .map(([id]) => id);
        setWorkspace((current) => {
          // Local acknowledgements invalidate this read and start a fresh one.
          if (current !== workspace) return current;
          if (misplacedTitleIds.length)
            return { ...current, outlineRead: "titleMoved", misplacedTitleIds };
          if (
            currentScene &&
            (!refreshedScene ||
              refreshedScene.revision !== (loadedRevision ?? currentScene.revision))
          ) {
            return {
              ...current,
              outlineRead: "sceneChanged",
              blockedSceneId: currentScene.id,
              misplacedTitleIds,
            };
          }
          return { project: current.project, documents };
        });
      })
      .catch(() => {
        if (active)
          setWorkspace((current) =>
            current === workspace ? { ...current, outlineRead: "failed" } : current,
          );
      });
    return () => {
      active = false;
    };
  }, [workspace, manuscriptOpen, activeId, loadedRevision]);

  const activeOutlineNode = workspace.documents.find((item) => item.id === activeId);
  const readOutlineNodeAtLoad = useEffectEvent(() => activeOutlineNode);
  useEffect(() => {
    setFailedScene(null);
    setStored(null);
    if (!activeId || !manuscriptOpen) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    const nodeAtLoad = readOutlineNodeAtLoad();
    void loadDocument(workspace.project.id, activeId)
      .then((document) => {
        if (!active) return;
        setStored(document);
        // Keep a newer outline acknowledgement if it arrived during the scene read.
        if (
          nodeAtLoad &&
          (nodeAtLoad.title !== document.node.title ||
            nodeAtLoad.revision !== document.node.revision)
        ) {
          setWorkspace((current) =>
            current.documents.includes(nodeAtLoad)
              ? {
                  ...current,
                  documents: current.documents.map((item) =>
                    item === nodeAtLoad
                      ? { ...item, title: document.node.title, revision: document.node.revision }
                      : item,
                  ),
                }
              : current,
          );
        }
      })
      .catch(() => {
        if (active) setFailedScene(activeId);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeId, workspace.project.id, manuscriptOpen, loadAttempt]);

  useEffect(() => {
    if (docxChapter && !tree.some(({ id }) => id === docxChapter)) setDocxChapter(null);
  }, [docxChapter, tree]);

  const addChapter = async () => {
    if (creatingChapter) return;
    setCreatingChapter(true);
    try {
      const node = await createDocument({
        projectId: workspace.project.id,
        parentId: null,
        kind: "chapter",
        title: `Kapitel ${chapterCount(workspace.documents) + 1}`,
      });
      setWorkspace((current) => ({
        ...current,
        documents: includeCreatedNode(current.documents, node),
      }));
    } catch {
      setError("Das Kapitel konnte nicht angelegt werden.");
    } finally {
      setCreatingChapter(false);
    }
  };

  const createOrImportScene = async (
    create: () => Promise<DocumentNode | null>,
    errorMessage: string,
  ) => {
    if (sceneRequest.current || deleting) return;
    sceneRequest.current = true;
    const initialActivity = ++sceneActivity.current;
    setImporting(true);
    setSceneNotice("");
    try {
      if (!(await mayLeave())) return;
      const node = await create();
      if (!node) return;
      setWorkspace((current) => ({
        ...current,
        documents: includeCreatedNode(current.documents, node),
      }));
      if (sceneActivity.current === initialActivity) {
        selectScene(node.id);
        setError(null);
      } else {
        setSceneNotice("Die neue Szene ist im Manuskriptbaum verfügbar.");
      }
    } catch {
      setError(errorMessage);
    } finally {
      setImporting(false);
      sceneRequest.current = false;
    }
  };

  const addScene = (chapterId: EntityId) =>
    createOrImportScene(
      () =>
        createDocument({
          projectId: workspace.project.id,
          parentId: chapterId,
          kind: "scene",
          title: `Szene ${workspace.documents.filter(({ parentId }) => parentId === chapterId).length + 1}`,
        }),
      "Die Szene konnte nicht angelegt werden.",
    );

  const importScene = (chapterId: EntityId) =>
    createOrImportScene(
      () => importTextDocument(workspace.project.id, chapterId),
      "Die Textdatei konnte nicht importiert werden. Unterstützt werden UTF-8-Dateien bis 2 MiB.",
    );

  const importDocx = async () => {
    if (!docxChapter || sceneRequest.current) return;
    await createOrImportScene(
      () => importDocxDocument(workspace.project.id, docxChapter),
      "Das DOCX-Dokument konnte nicht importiert werden. Es ist beschädigt, zu groß oder enthält nicht unterstützte Inhalte (zum Beispiel Tabellen, Bilder oder Listen).",
    );
    setDocxChapter(null);
  };

  const renameNode = async (node: DocumentNode, title: string) => {
    try {
      const renamed = await renameDocument({
        projectId: workspace.project.id,
        documentId: node.id,
        expectedTitle: node.title,
        ...(node.parentId === null ? {} : { expectedParentId: node.parentId }),
        title,
      });
      setWorkspace((current) => ({
        ...current,
        documents: current.documents.map((item) =>
          item.id === renamed.id ? { ...item, title: renamed.title } : item,
        ),
      }));
      setError(null);
      return true;
    } catch (cause) {
      reportTreeFailure(
        cause,
        "Der Titel konnte nicht geändert werden. Prüfe den Manuskriptbaum.",
        "Der Eintrag hat sich geändert. Prüfe deinen Titelentwurf und die Gliederung.",
      );
      return false;
    }
  };

  const moveNode = async (node: DocumentNode, delta: -1 | 1) => {
    if (movingParents.includes(node.parentId)) return;
    const siblings = workspace.documents
      .filter(({ parentId }) => parentId === node.parentId)
      .sort(compareDocumentNodes);
    const index = siblings.findIndex(({ id }) => id === node.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= siblings.length) return;
    const expectedOrder = siblings.map(({ id }) => id);
    const orderedIds = [...expectedOrder];
    const currentId = orderedIds[index];
    const targetId = orderedIds[target];
    if (!currentId || !targetId) return;
    orderedIds[index] = targetId;
    orderedIds[target] = currentId;
    setMovingParents((parents) => [...parents, node.parentId]);
    try {
      await reorderDocuments({
        projectId: workspace.project.id,
        parentId: node.parentId,
        expectedOrder,
        orderedIds,
      });
      const positions = new Map(orderedIds.map((id, position) => [id, position]));
      setWorkspace((current) => ({
        ...current,
        documents: current.documents.map((item) => {
          const position = positions.get(item.id);
          return position === undefined ? item : { ...item, position };
        }),
      }));
      setError(null);
    } catch (cause) {
      reportTreeFailure(
        cause,
        "Die Reihenfolge konnte nicht geändert werden. Prüfe den Manuskriptbaum.",
        "Die Gliederung hat sich geändert. Prüfe die Reihenfolge, bevor du erneut verschiebst.",
      );
    } finally {
      setMovingParents((parents) => parents.filter((parent) => parent !== node.parentId));
    }
  };

  const applyPosition = async (
    scene: DocumentNode | undefined,
    chapter: DocumentNode,
    outline: readonly DocumentNode[],
    targetIndex: number,
  ) => {
    if (changingOutline || (scene && titleBlocksRemoval(scene.id))) return;
    setChangingOutline(true);
    setSceneNotice("");
    try {
      if (scene) {
        await moveSceneToChapter(workspace.project.id, scene.id, chapter.id, outline, targetIndex);
      } else {
        await moveChapterToPosition(workspace.project.id, chapter.id, targetIndex, outline);
      }
      setError(null);
      setSceneNotice(
        scene
          ? `„${scene.title || "Ohne Titel"}“ steht jetzt an Position ${targetIndex + 1} in „${chapter.title || "Ohne Titel"}“.`
          : `„${chapter.title || "Ohne Titel"}“ steht jetzt an Kapitelposition ${targetIndex + 1}.`,
      );
    } catch (cause) {
      setError(
        cause instanceof KraqelCommandError && cause.code === "CONFLICT"
          ? "Die Gliederung hat sich geändert. Prüfe den Baum und wähle die Position erneut."
          : "Die Verschiebung konnte nicht bestätigt werden. Prüfe den Manuskriptbaum.",
      );
    } finally {
      requestOutline();
      setChangingOutline(false);
    }
  };

  const copyManuscript = async (attempt: ManuscriptCopyAttempt, action: "copy" | "confirm") => {
    const { source, children, parent, destination, placement } = attempt.selection;
    if (
      changingOutline ||
      sceneRequest.current ||
      (action === "copy" && titleBlocksRemoval(source.id))
    )
      return "blocked" as const;
    sceneRequest.current = true;
    setChangingOutline(true);
    setSceneNotice("");
    try {
      if (
        action === "copy" &&
        (source.id === activeId || children.some(({ id }) => id === activeId)) &&
        !(await mayLeave())
      )
        return "blocked" as const;
      const payload = {
        projectId: workspace.project.id,
        source,
        children,
        parent,
        title: attempt.title,
        ...(destination && destination.id !== parent?.id ? { destination } : {}),
        placement,
        operationId: attempt.operationId,
      };
      const copy =
        action === "confirm"
          ? await confirmManuscriptCopy(payload)
          : await duplicateManuscript(payload);
      if (copy === null) {
        setError(null);
        setSceneNotice(
          "Für diesen Auftrag ist noch keine Fassung bestätigt. Du kannst denselben Auftrag erneut ausführen.",
        );
        return "blocked" as const;
      }
      setUnconfirmedCopy(null);
      setError(null);
      setSceneNotice({
        text: unconfirmedCopy
          ? `Die Fassung „${copy.title}“ ist bestätigt.`
          : `Die Fassung „${copy.title}“ wurde angelegt.`,
        nodeId: copy.id,
      });
      requestOutline();
      return "saved" as const;
    } catch (cause) {
      if (action === "confirm") {
        setError(unconfirmedReceiptError);
        return "blocked" as const;
      }
      requestOutline();
      if (cause instanceof KraqelCommandError && cause.code !== "INTERNAL") {
        setUnconfirmedCopy(null);
        setError(
          cause.code === "CONFLICT"
            ? "Die Fassung oder die gewählte Gliederung hat sich geändert. Prüfe den Manuskriptbaum und wähle erneut."
            : "Der Fassungsauftrag wurde abgewiesen. Prüfe die Vorlage und den Versionsstand.",
        );
        return "review" as const;
      }
      setUnconfirmedCopy(attempt);
      setError(unconfirmedCopyError);
      return "blocked" as const;
    } finally {
      sceneRequest.current = false;
      setChangingOutline(false);
    }
  };

  const deleteNode = async (node: DocumentNode, children: readonly DocumentNode[]) => {
    if (deleting || titleBlocksRemoval(node.id)) return;
    noteSceneActivity();
    const trigger = document.activeElement;
    const affectsActive =
      activeId !== null && (activeId === node.id || children.some(({ id }) => id === activeId));
    setDeletingId(node.id);
    try {
      if (affectsActive && !(await mayLeave())) return;
      const deletedIds = await deleteDocument({
        projectId: workspace.project.id,
        documentId: node.id,
        expectedTitle: node.title,
        ...(node.parentId === null ? {} : { expectedParentId: node.parentId }),
        expectedRevision: node.revision,
        expectedChildIds: children.map(({ id }) => id),
        expectedChildStates: children.map(({ title, revision }) => ({ title, revision })),
      });
      const deleted = new Set(deletedIds);
      setDocxChapter((current) => (current && deleted.has(current) ? null : current));
      setWorkspace((current) => ({
        ...current,
        documents: current.documents.filter(({ id }) => !deleted.has(id)),
      }));
      setActiveScene((current) =>
        current.id && deleted.has(current.id) ? { id: null, passage: null } : current,
      );
      setStored((current) => (current && deleted.has(current.node.id) ? null : current));
      setError(null);
      if (document.activeElement === trigger) outlineHeading.current?.focus();
    } catch (cause) {
      reportTreeFailure(
        cause,
        "Das Dokument konnte nicht gelöscht werden. Prüfe den Manuskriptbaum.",
        "Der Stand für die Löschung hat sich geändert. Prüfe Titel, Inhalt und zugehörige Szenen vor einem weiteren Löschversuch.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const updateDocumentRevision = useCallback((id: EntityId, revision: number) => {
    setWorkspace((current) => ({
      ...current,
      documents: current.documents.map((item) => (item.id === id ? { ...item, revision } : item)),
    }));
    setStored((current) =>
      current?.node.id === id ? { ...current, node: { ...current.node, revision } } : current,
    );
  }, []);

  const outlineBusy =
    changingOutline ||
    deleting ||
    importing ||
    creatingChapter ||
    movingParents.length > 0 ||
    docxChapter !== null;
  const positionChoiceProps = {
    chapters: tree,
    outline: workspace.documents,
    disabled: outlineBusy || workspace.outlineRead !== undefined,
    onMove: applyPosition,
  };

  const createdCopy =
    typeof sceneNotice === "string"
      ? undefined
      : workspace.documents.find((node) => node.id === sceneNotice.nodeId);
  const copySceneId =
    createdCopy?.kind === "chapter"
      ? tree.find((chapter) => chapter.id === createdCopy.id)?.children[0]?.id
      : createdCopy?.id;

  return (
    <main className="workspace-shell">
      <header className="workspace-header" inert={changingOutline}>
        <div className="workspace-title-row">
          <div className="workspace-identity">
            <span className="eyebrow">Lokales Projekt</span>
            <h1>{workspace.project.name}</h1>
          </div>
          <button
            type="button"
            className="secondary project-overview-button"
            onClick={() => {
              if (projectExitDialog.current) projectExitDialog.current.showModal();
              else void leaveIfSaved(onClose, true);
            }}
          >
            Projektübersicht
          </button>
          {unconfirmedCopy && (
            <dialog
              ref={projectExitDialog}
              aria-labelledby="pending-copy-exit-title"
              aria-describedby="pending-copy-exit-description"
            >
              <h2 id="pending-copy-exit-title">Projekt mit unbestätigter Fassung verlassen?</h2>
              <p id="pending-copy-exit-description">
                Für „{unconfirmedCopy.title}“ fehlt die Bestätigung. Solange das Projekt geöffnet
                ist, kannst du den Beleg prüfen oder denselben Auftrag erneut ausführen. Nach dem
                Wechsel zur Übersicht kannst du die Fassung beim nächsten Öffnen im Manuskriptbaum
                suchen.
              </p>
              <button type="button" onClick={() => projectExitDialog.current?.close()}>
                Im Projekt bleiben
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  projectExitDialog.current?.close();
                  void leaveIfSaved(onClose, true);
                }}
              >
                Zur Projektübersicht wechseln
              </button>
            </dialog>
          )}
        </div>
        <nav aria-label="Projektbereiche" className="workspace-navigation">
          {navigationGroups.map((group) => (
            <div
              key={group.label}
              className="workspace-nav-group"
              role="group"
              aria-label={group.label}
            >
              <span className="workspace-nav-label" aria-hidden="true">
                {group.label}
              </span>
              <div className="workspace-tabs">
                {group.items.map((item) => (
                  <button
                    key={item.view}
                    type="button"
                    className={view === item.view ? "active" : "secondary"}
                    aria-current={view === item.view ? "page" : undefined}
                    onClick={() =>
                      void leaveIfSaved(() => setView(item.view), item.view !== "manuscript")
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </header>

      {view === "manuscript" ? (
        <div className="workspace-grid">
          <aside
            className="document-sidebar"
            aria-label="Kapitel und Szenen"
            aria-busy={changingOutline}
          >
            <div className="sidebar-heading">
              <h2 ref={outlineHeading} tabIndex={-1}>
                Manuskript
              </h2>
              <button
                type="button"
                className="compact"
                disabled={creatingChapter || changingOutline}
                onClick={() => void addChapter()}
              >
                + Kapitel
              </button>
            </div>
            {workspace.outlineRead === "failed" && (
              <p role="alert">Der Manuskriptbaum konnte nicht aktualisiert werden.</p>
            )}
            {Boolean(workspace.misplacedTitleIds?.length) && (
              <p role="alert">
                Ein Eintrag mit offenem Titelentwurf wurde verschoben oder entfernt. Du kannst den
                Entwurf kopieren. Brich dann die Umbenennung ab und aktualisiere den Manuskriptbaum.
              </p>
            )}
            {workspace.outlineRead === "sceneChanged" && workspace.blockedSceneId === activeId ? (
              <div>
                <p role="alert">
                  Die ausgewählte Szene hat sich außerhalb dieses Fensters geändert. Der offene Text
                  bleibt zur Prüfung sichtbar.
                </p>
                <button type="button" onClick={closeSceneAndRefresh}>
                  Szene schließen und Baum aktualisieren
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="compact secondary"
                disabled={workspace.outlineRead === "pending"}
                onClick={requestOutline}
              >
                {workspace.outlineRead === "failed"
                  ? "Manuskriptbaum erneut laden"
                  : "Manuskriptbaum aktualisieren"}
              </button>
            )}
            {blockedTitleId && !workspace.misplacedTitleIds?.includes(blockedTitleId) && (
              <p role="alert">Speichere den offenen Titelentwurf oder brich die Umbenennung ab.</p>
            )}
            {tree.some((chapter) => chapter.children.length > 0) && (
              <ManuscriptSceneFinder
                key={workspace.project.id}
                projectId={workspace.project.id}
                chapters={tree}
                disabled={positionChoiceProps.disabled}
                onOpen={(id, query) => void leaveIfSaved(() => selectScene(id, query))}
              />
            )}
            <div
              inert={changingOutline}
              role="tree"
              aria-label="Dokumentbaum"
              className="document-tree"
            >
              {tree.map((chapter, index) => (
                <ChapterTree
                  key={chapter.id}
                  chapter={chapter}
                  misplacedTitleIds={workspace.misplacedTitleIds}
                  activeId={activeId}
                  onSelect={(id) => void leaveIfSaved(() => selectScene(id))}
                  onAddScene={addScene}
                  onImportScene={importScene}
                  onImportDocx={(id) => void leaveIfSaved(() => setDocxChapter(id))}
                  importing={importing || deleting || docxChapter !== null}
                  scenesMoving={movingParents.includes(chapter.id)}
                  canMoveUp={!movingParents.includes(null) && index > 0}
                  canMoveDown={!movingParents.includes(null) && index < tree.length - 1}
                  onMove={moveNode}
                  onTitleEditing={trackTitleEditing}
                  onRename={renameNode}
                  deletingId={deletingId}
                  onDelete={deleteNode}
                />
              ))}
            </div>
            {activeOutlineNode?.kind === "scene" &&
              (tree.length > 1 || (tree[0]?.children.length ?? 0) > 1) && (
                <OutlinePositionChoice
                  key={`${activeOutlineNode.id}:${activeOutlineNode.parentId}`}
                  scene={activeOutlineNode}
                  {...positionChoiceProps}
                />
              )}
            {tree.length > 1 && (
              <details className="chapter-position">
                <summary>Kapitel einordnen</summary>
                <OutlinePositionChoice {...positionChoiceProps} />
              </details>
            )}
            {(tree.length > 0 || unconfirmedCopy) && (
              <details className="chapter-position">
                <summary>Manuskriptfassung anlegen</summary>
                <ManuscriptCopyForm
                  chapters={tree}
                  documents={workspace.documents}
                  disabled={positionChoiceProps.disabled}
                  confirmDisabled={outlineBusy || workspace.outlineRead === "pending"}
                  onCopy={copyManuscript}
                  onDismiss={() => {
                    setUnconfirmedCopy(null);
                    setError((message) =>
                      message === unconfirmedCopyError || message === unconfirmedReceiptError
                        ? null
                        : message,
                    );
                    setSceneNotice("Der Fassungsauftrag wurde beiseitegelegt.");
                    if (!tree.length || positionChoiceProps.disabled)
                      outlineHeading.current?.focus();
                  }}
                  unconfirmed={unconfirmedCopy}
                />
              </details>
            )}
          </aside>

          <section className="editor-panel" inert={deleting}>
            {docxChapter ? (
              <section aria-labelledby="docx-import-heading" className="docx-import-notice">
                <h2 id="docx-import-heading" ref={docxHeading} tabIndex={-1}>
                  DOCX als neue Szene
                </h2>
                <p>
                  Zielkapitel: <strong>{tree.find(({ id }) => id === docxChapter)?.title}</strong>
                </p>
                <p>
                  Übernommen werden Absätze, Überschriften, Fett/Kursiv und Zeilenumbrüche.
                  Schriftarten und Seitenlayout werden nicht übernommen. Tabellen, Bilder, Fußnoten,
                  Links, Felder, Änderungen und Listen werden abgelehnt. Maximal 8 MiB.
                </p>
                <button type="button" disabled={importing} onClick={() => void importDocx()}>
                  DOCX-Datei auswählen
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={importing}
                  onClick={() => setDocxChapter(null)}
                >
                  DOCX-Import abbrechen
                </button>
              </section>
            ) : null}
            {error ? (
              <p className="error-banner" role="alert">
                {error}
              </p>
            ) : null}
            {sceneNotice && (
              <p role="status">
                {typeof sceneNotice === "string" ? sceneNotice : sceneNotice.text}
              </p>
            )}
            {createdCopy && (
              <>
                <button
                  type="button"
                  className="compact secondary"
                  onClick={() =>
                    document.getElementById(`manuscript-node-${createdCopy.id}`)?.focus()
                  }
                >
                  Fassung im Baum anzeigen
                </button>
                {copySceneId && (
                  <button
                    type="button"
                    className="compact secondary"
                    onClick={() => void leaveIfSaved(() => selectScene(copySceneId))}
                  >
                    {createdCopy.kind === "chapter"
                      ? "Erste Szene der Kapitelfassung öffnen"
                      : "Szenenfassung öffnen"}
                  </button>
                )}
              </>
            )}
            {loading ? <p className="empty-editor">Szene wird geladen …</p> : null}
            {!loading && stored && stored.node.id === activeId ? (
              <RichTextEditor
                key={stored.node.id}
                projectId={workspace.project.id}
                stored={stored}
                passage={activeScene.passage}
                onClosePassage={() => selectScene(stored.node.id)}
                title={activeOutlineNode?.title ?? stored.node.title}
                onDraftCopied={(copy) => {
                  setWorkspace((current) => ({
                    ...current,
                    documents: includeCreatedNode(current.documents, copy.node),
                    outlineRead: "pending",
                  }));
                  setError(null);
                  setDocxChapter(null);
                  setSceneNotice("Der Entwurf wurde als eigene Szene gespeichert.");
                  selectScene(copy.node.id);
                }}
                onEdit={noteSceneActivity}
                onRevision={updateDocumentRevision}
                pendingSave={pendingSave}
              />
            ) : null}
            {activeId && failedScene === activeId && (
              <>
                <p className="error-banner" role="alert">
                  Die Szene konnte nicht geladen werden.
                </p>
                <button type="button" onClick={() => setLoadAttempt((current) => current + 1)}>
                  Szene erneut laden
                </button>
              </>
            )}
            {!activeId ? (
              <p className="empty-editor">Wähle eine Szene aus oder lege eine neue an.</p>
            ) : null}
          </section>
        </div>
      ) : view === "storyBible" ? (
        <StoryBible
          projectId={workspace.project.id}
          documents={workspace.documents}
          activeDocumentId={activeId}
          onSelectDocument={(id) => {
            selectScene(id);
            setView("manuscript");
          }}
        />
      ) : view === "plotBoard" ? (
        <PlotBoard
          projectId={workspace.project.id}
          onSelectDocument={(id) => {
            selectScene(id);
            setView("manuscript");
          }}
        />
      ) : view === "timelines" ? (
        <Timelines
          projectId={workspace.project.id}
          documents={workspace.documents}
          activeDocumentId={activeId}
          onSelectDocument={(id) => {
            selectScene(id);
            setView("manuscript");
          }}
        />
      ) : view === "continuity" ? (
        <Continuity
          projectId={workspace.project.id}
          onSelectDocument={(id) => {
            selectScene(id);
            setView("manuscript");
          }}
        />
      ) : view === "media" ? (
        <MediaLibrary
          projectId={workspace.project.id}
          documents={workspace.documents}
          activeDocumentId={activeId}
          onSelectDocument={(id) => {
            selectScene(id);
            setView("manuscript");
          }}
        />
      ) : view === "visuals" ? (
        <VisualProfiles projectId={workspace.project.id} />
      ) : view === "prompts" ? (
        <PromptBuilder
          projectId={workspace.project.id}
          documents={workspace.documents}
          activeDocumentId={activeId}
        />
      ) : view === "versions" ? (
        <VersionControl
          projectId={workspace.project.id}
          documents={workspace.documents}
          onActivated={(next) => {
            setStored(null);
            setWorkspace(next);
          }}
        />
      ) : view === "exports" ? (
        <Exports projectId={workspace.project.id} documents={workspace.documents} />
      ) : (
        <TextAssistant projectId={workspace.project.id} activeDocumentId={activeId} />
      )}
    </main>
  );
}

function OutlinePositionChoice({
  scene,
  chapters,
  outline,
  disabled,
  onMove,
}: {
  readonly scene?: DocumentNode;
  readonly chapters: readonly DocumentTreeNode[];
  readonly outline: readonly DocumentNode[];
  readonly disabled: boolean;
  readonly onMove: (
    scene: DocumentNode | undefined,
    target: DocumentNode,
    outline: readonly DocumentNode[],
    targetIndex: number,
  ) => Promise<void>;
}) {
  const [choice, setChoice] = useState<{
    target: DocumentNode;
    neighbors: readonly DocumentNode[];
    previousIndex: number;
    outline: readonly DocumentNode[];
    index: number;
  } | null>(null);
  const chapterNames = new Set<string>();
  const repeatedNames = new Set<string>();
  for (const chapter of chapters) {
    const name = chapter.title || "Ohne Titel";
    if (chapterNames.has(name)) repeatedNames.add(name);
    chapterNames.add(name);
  }
  const destinations = chapters.filter(
    (chapter) => !scene || chapter.id !== scene.parentId || chapter.children.length > 1,
  );
  const selected = choice && destinations.some(({ id }) => id === choice.target.id) ? choice : null;
  const unchanged = selected !== null && selected.previousIndex === selected.index;
  return (
    <form
      className="scene-chapter-choice"
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled || !selected || unchanged) return;
        setChoice(null);
        void onMove(scene, selected.target, selected.outline, selected.index);
      }}
    >
      <label>
        {scene ? `Zielkapitel für ${scene.title || "Ohne Titel"}` : "Kapitel auswählen"}
        <select
          disabled={disabled}
          value={selected?.target.id ?? ""}
          onChange={(event) => {
            const target = destinations.find(({ id }) => id === event.target.value);
            if (!target) {
              setChoice(null);
              return;
            }
            const siblings = scene ? target.children : chapters;
            const movingId = scene?.id ?? target.id;
            const previousIndex = siblings.findIndex(({ id }) => id === movingId);
            setChoice({
              target,
              outline,
              previousIndex,
              neighbors: siblings.filter(({ id }) => id !== movingId),
              index: previousIndex < 0 ? siblings.length : previousIndex,
            });
          }}
        >
          <option value="">Kapitel wählen</option>
          {destinations.map((chapter) => (
            <option key={chapter.id} value={chapter.id}>
              {chapter.title || "Ohne Titel"}
              {repeatedNames.has(chapter.title || "Ohne Titel")
                ? ` (Position ${chapter.position + 1})`
                : ""}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <ManuscriptPositionSelect
          label={scene ? "Zielposition" : "Kapitelposition"}
          siblings={selected.neighbors}
          index={selected.index}
          chapterLevel={!scene}
          disabled={disabled}
          onChange={(index) => setChoice({ ...selected, index })}
        />
      )}
      <button
        type="submit"
        className="compact secondary"
        disabled={disabled || !selected || unchanged}
      >
        {scene ? "Szene verschieben" : "Kapitel verschieben"}
      </button>
    </form>
  );
}

function ChapterTree({
  chapter,
  misplacedTitleIds,
  activeId,
  onSelect,
  onAddScene,
  onImportScene,
  onImportDocx,
  importing,
  scenesMoving,
  canMoveUp,
  canMoveDown,
  onMove,
  onRename,
  onTitleEditing,
  deletingId,
  onDelete,
}: {
  readonly chapter: DocumentTreeNode;
  readonly misplacedTitleIds: readonly EntityId[] | undefined;
  readonly activeId: EntityId | null;
  readonly onSelect: (id: EntityId) => void;
  readonly onAddScene: (chapterId: EntityId) => Promise<void>;
  readonly onImportScene: (chapterId: EntityId) => Promise<void>;
  readonly onImportDocx: (chapterId: EntityId) => void;
  readonly importing: boolean;
  readonly scenesMoving: boolean;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly onMove: (node: DocumentNode, delta: -1 | 1) => Promise<void>;
  readonly onRename: (node: DocumentNode, title: string) => Promise<boolean>;
  readonly onTitleEditing: TrackTitleEditing;
  readonly deletingId: EntityId | null;
  readonly onDelete: (node: DocumentNode, children: readonly DocumentNode[]) => Promise<void>;
}) {
  return (
    <div role="treeitem" aria-expanded="true" className="tree-chapter">
      <div className="chapter-row">
        <TreeNodeLabel
          node={chapter}
          locationChanged={misplacedTitleIds?.includes(chapter.id) === true}
          deleting={deletingId !== null}
          titleLocked={deletingId === chapter.id}
          childrenToDelete={chapter.children}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onRename={onRename}
          onTitleEditing={onTitleEditing}
          onMove={(delta) => void onMove(chapter, delta)}
          onDelete={() => onDelete(chapter, chapter.children)}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={`Neue Szene in ${chapter.title || "Ohne Titel"}`}
          disabled={importing}
          onClick={() => void onAddScene(chapter.id)}
        >
          +
        </button>
        <button
          type="button"
          className="compact secondary"
          aria-label={`Import: Textdatei in ${chapter.title || "Ohne Titel"}`}
          disabled={importing}
          onClick={() => void onImportScene(chapter.id)}
        >
          Import
        </button>
        <button
          type="button"
          className="compact secondary"
          aria-label={`Import: DOCX in ${chapter.title || "Ohne Titel"}`}
          disabled={importing}
          onClick={() => onImportDocx(chapter.id)}
        >
          DOCX
        </button>
      </div>
      <div role="group">
        {chapter.children.map((scene, index) => (
          <div
            className="scene-row"
            key={scene.id}
            role="treeitem"
            aria-selected={activeId === scene.id}
          >
            <TreeNodeLabel
              node={scene}
              locationChanged={misplacedTitleIds?.includes(scene.id) === true}
              deleting={deletingId !== null}
              titleLocked={deletingId === chapter.id || deletingId === scene.id}
              canMoveUp={!scenesMoving && index > 0}
              canMoveDown={!scenesMoving && index < chapter.children.length - 1}
              selected={activeId === scene.id}
              onSelect={() => onSelect(scene.id)}
              onRename={onRename}
              onTitleEditing={onTitleEditing}
              onMove={(delta) => void onMove(scene, delta)}
              onDelete={() => onDelete(scene, [])}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function TreeNodeLabel({
  node,
  locationChanged,
  deleting,
  titleLocked,
  childrenToDelete,
  canMoveUp,
  canMoveDown,
  selected = false,
  onSelect,
  onRename,
  onTitleEditing,
  onMove,
  onDelete,
}: {
  readonly node: DocumentNode;
  readonly locationChanged: boolean;
  readonly deleting: boolean;
  readonly titleLocked: boolean;
  readonly childrenToDelete?: readonly DocumentNode[];
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly selected?: boolean;
  readonly onSelect?: () => void;
  readonly onRename: (node: DocumentNode, title: string) => Promise<boolean>;
  readonly onTitleEditing: TrackTitleEditing;
  readonly onMove: (delta: -1 | 1) => void;
  readonly onDelete: () => Promise<void>;
}) {
  const [draftTitle, setDraftTitle] = useState<{ base: string; value: string } | null>(null);
  const [savingTitle, setSavingTitle] = useState(false);

  const titleInput = useRef<HTMLInputElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const finishRename = () => {
    returnFocus.current = titleInput.current?.form?.contains(document.activeElement) === true;
    setDraftTitle(null);
  };
  const editingTitle = draftTitle !== null;
  useLayoutEffect(() => {
    if (!editingTitle && returnFocus.current) {
      returnFocus.current = false;
      renameButton.current?.focus();
    }
  }, [editingTitle]);
  const dirtyTitle = savingTitle || (draftTitle !== null && draftTitle.value !== draftTitle.base);
  useLayoutEffect(() => {
    if (!editingTitle || !titleInput.current) return;
    onTitleEditing(node.id, {
      parentId: node.parentId,
      input: titleInput.current,
      dirty: dirtyTitle,
    });
    return () => onTitleEditing(node.id, null);
  }, [editingTitle, dirtyTitle, node.id, node.parentId, onTitleEditing]);

  const titleChanged = draftTitle !== null && draftTitle.base !== node.title;
  const submitTitle = async () => {
    if (locationChanged || titleLocked || savingTitle || titleChanged || !draftTitle?.value.trim())
      return;
    if (draftTitle.value === node.title) {
      finishRename();
      return;
    }
    titleInput.current?.focus();
    setSavingTitle(true);
    try {
      if (await onRename(node, draftTitle.value)) finishRename();
    } finally {
      setSavingTitle(false);
    }
  };

  if (draftTitle !== null) {
    return (
      <form
        className="tree-node-edit"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing && !savingTitle) {
            event.preventDefault();
            event.stopPropagation();
            finishRename();
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          void submitTitle();
        }}
      >
        <label>
          <span className="sr-only">Neuer Titel für {node.title || "Ohne Titel"}</span>
          <input
            autoFocus
            maxLength={240}
            id={`manuscript-node-${node.id}`}
            value={draftTitle.value}
            ref={titleInput}
            readOnly={savingTitle || titleLocked}
            onChange={(event) => setDraftTitle({ ...draftTitle, value: event.target.value })}
          />
        </label>
        {titleChanged && (
          <div className="tree-title-conflict">
            <p role="status">Der gespeicherte Titel lautet jetzt „{node.title || "Ohne Titel"}“.</p>
            <button
              type="button"
              className="compact secondary"
              disabled={titleLocked || savingTitle}
              onClick={() => setDraftTitle({ ...draftTitle, base: node.title })}
            >
              Aktuellen Titel als Grundlage verwenden
            </button>
          </div>
        )}
        <button
          type="submit"
          className="compact"
          disabled={
            locationChanged ||
            titleLocked ||
            savingTitle ||
            titleChanged ||
            !draftTitle.value.trim()
          }
        >
          Speichern
        </button>
        <button
          type="button"
          className="compact secondary"
          disabled={savingTitle}
          onClick={finishRename}
        >
          Abbrechen
        </button>
      </form>
    );
  }

  return (
    <div className="tree-node-label">
      {node.kind === "scene" ? (
        <button
          type="button"
          id={`manuscript-node-${node.id}`}
          className={selected ? "scene-button active" : "scene-button"}
          onClick={onSelect}
        >
          {node.title || "Ohne Titel"}
        </button>
      ) : (
        <strong tabIndex={-1} id={`manuscript-node-${node.id}`}>
          {node.title || "Ohne Titel"}
        </strong>
      )}
      <div className="tree-node-actions" aria-label={`Aktionen für ${node.title || "Ohne Titel"}`}>
        <button
          type="button"
          className="icon-button"
          aria-label={`${node.title || "Ohne Titel"} nach oben`}
          disabled={!canMoveUp}
          onClick={() => onMove(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={`${node.title || "Ohne Titel"} nach unten`}
          disabled={!canMoveDown}
          onClick={() => onMove(1)}
        >
          ↓
        </button>
        <button
          type="button"
          className="compact secondary"
          ref={renameButton}
          disabled={titleLocked}
          onClick={() => setDraftTitle({ base: node.title, value: node.title })}
        >
          Umbenennen
        </button>
        <DeleteConfirmation
          key={JSON.stringify([
            node.id,
            node.title,
            node.revision,
            childrenToDelete?.map(({ id, title, revision }) => [id, title, revision]),
          ])}
          label="Löschen"
          confirmLabel={
            childrenToDelete?.length
              ? "Kapitel mit " +
                childrenToDelete.length +
                (childrenToDelete.length === 1 ? " Szene löschen" : " Szenen löschen")
              : "Löschen bestätigen"
          }
          busy={deleting}
          onConfirm={onDelete}
        />
      </div>
    </div>
  );
}

function RichTextEditor({
  projectId,
  stored,
  passage,
  onClosePassage,
  title,
  onDraftCopied,
  onRevision,
  onEdit,
  pendingSave,
}: {
  readonly projectId: Workspace["project"]["id"];
  readonly stored: StoredDocument;
  readonly passage: { readonly query: string } | null;
  readonly onClosePassage: () => void;
  readonly title: string;
  readonly onDraftCopied: (copy: StoredDocument) => void;
  readonly onEdit: () => void;
  readonly onRevision: (id: EntityId, revision: number) => void;
  readonly pendingSave: React.RefObject<(() => Promise<boolean>) | null>;
}) {
  const [status, setStatus] = useState<AutosaveStatus>("saved");
  const [revisionConflict, setRevisionConflict] = useState(false);
  const copyRequest = useRef<SceneDraftCopyRequest | null>(null);
  const copyPending = useRef(false);
  const [copying, setCopying] = useState(false);
  const [copyState, setCopyState] = useState<
    "initial" | "unconfirmed" | "checked" | "changed" | "blocked" | "additional"
  >("initial");
  const [wordCount, setWordCount] = useState(countWords(stored.plainText));
  const [focusMode, setFocusMode] = useState(false);
  const persist = useCallback(
    async (content: EditorDocument, revision: number) => {
      try {
        const nextRevision = await saveDocument(projectId, stored.node.id, revision, content);
        setRevisionConflict(false);
        onRevision(stored.node.id, nextRevision);
        return nextRevision;
      } catch (cause) {
        setRevisionConflict(cause instanceof KraqelCommandError && cause.code === "CONFLICT");
        throw cause;
      }
    },
    [onRevision, projectId, stored.node.id],
  );
  // This component is keyed by scene ID. Keep the same revision queue across save acknowledgements.
  const [autosave] = useState(() => new AutosaveController(stored.node.revision, persist, 700));
  const autosaveLifecycle = useRef(0);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ trailingNode: { notAfter: ["screenplayBlock"] } }),
      ScreenplayBlock,
    ],
    content: stored.content.document,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        "aria-label": `Text von ${title || "Ohne Titel"}`,
        role: "textbox",
      },
    },
    onUpdate: ({ editor: current }) => {
      if (copyRequest.current) {
        copyRequest.current = null;
        setCopyState("changed");
      }
      onEdit();
      const document = current.getJSON();
      const content: EditorDocument = { version: editorDocumentVersion(document), document };
      setWordCount(countWords(current.getText({ blockSeparator: " " })));
      autosave.schedule(content);
    },
  });
  const formatting = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current?.isActive("bold") ?? false,
      italic: current?.isActive("italic") ?? false,
    }),
  });

  useEffect(() => {
    const lifecycle = ++autosaveLifecycle.current;
    const unsubscribe = autosave.subscribe(({ status: next }) => setStatus(next));
    pendingSave.current = async () => {
      if (copyPending.current) return false;
      let snapshot = await autosave.flush();
      while (snapshot.status === "dirty") snapshot = await autosave.flush();
      return snapshot.status === "saved";
    };
    return () => {
      pendingSave.current = null;
      unsubscribe();
      void autosave.flush();
      // StrictMode richtet Effekte im Devmodus sofort erneut ein; erst ein echter Unmount entsorgt.
      queueMicrotask(() => {
        if (autosaveLifecycle.current === lifecycle) autosave.dispose();
      });
    };
  }, [autosave, pendingSave]);

  const resolveDraftCopy = async (action: "save" | "confirm" | "additional") => {
    if (!editor || !revisionConflict || copyPending.current || autosave.snapshot.status !== "error")
      return;
    if (action === "additional" && copyState !== "additional") return;
    copyPending.current = true;
    setCopying(true);
    editor.setEditable(false, false);
    try {
      if (!copyRequest.current || action === "additional") {
        if (action === "confirm") throw new Error("Missing copy request");
        const copyId = parseEntityId(crypto.randomUUID());
        if (!copyId) throw new Error("Invalid scene ID");
        const document = editor.getJSON();
        copyRequest.current = {
          projectId,
          documentId: stored.node.id,
          expectedRevision: autosave.snapshot.revision,
          copyId,
          content: { version: editorDocumentVersion(document), document },
        };
      }
      const copy = await requestSceneDraftCopy(
        action === "confirm" ? "confirm" : "save",
        copyRequest.current,
      );
      autosave.dispose();
      onDraftCopied(copy);
    } catch (cause) {
      editor.setEditable(true, false);
      if (action === "confirm") setCopyState("checked");
      else if (
        action === "save" &&
        copyState === "checked" &&
        cause instanceof KraqelCommandError &&
        cause.code === "CONFLICT"
      )
        setCopyState("blocked");
      else setCopyState(copyRequest.current ? "unconfirmed" : "initial");
    } finally {
      copyPending.current = false;
      setCopying(false);
    }
  };

  return (
    <div
      className={focusMode ? "editor-document focus-mode" : "editor-document"}
      inert={copying}
      aria-busy={copying}
    >
      <div className="editor-title-row">
        <div>
          <span className="eyebrow">Szene</span>
          <h2>{title || "Ohne Titel"}</h2>
        </div>
        <div className="editor-meta">
          <span>{wordCount} Wörter</span>
          <span className={`save-status ${status}`} role="status" aria-live="polite">
            {statusLabel(status)}
          </span>
          {status === "error" &&
            (revisionConflict ? (
              <>
                <span>
                  Die gespeicherte Szene hat eine andere Revision. Dein Entwurf bleibt hier
                  geöffnet.
                </span>
                {copyState === "blocked" || copyState === "additional" ? (
                  <div role="group" aria-label="Weitere Konfliktkopie">
                    <span>
                      Der Speicherauftrag mit der bisherigen Kennung wurde abgewiesen. Für deinen
                      offenen Entwurf kannst du eine zusätzliche Szene anlegen.
                    </span>
                    {copyState === "blocked" ? (
                      <button type="button" onClick={() => setCopyState("additional")}>
                        Weitere Kopie anlegen …
                      </button>
                    ) : (
                      <>
                        <button type="button" onClick={() => void resolveDraftCopy("additional")}>
                          Zusätzliche Szene jetzt anlegen
                        </button>
                        <button type="button" autoFocus onClick={() => setCopyState("blocked")}>
                          Abbrechen
                        </button>
                      </>
                    )}
                  </div>
                ) : copyState === "unconfirmed" || copyState === "checked" ? (
                  <>
                    <span role="alert">
                      Die Sicherung als eigene Szene konnte nicht bestätigt werden. Dein Entwurf
                      bleibt geöffnet.
                    </span>
                    <button type="button" onClick={() => void resolveDraftCopy("confirm")}>
                      Sicherung erneut bestätigen
                    </button>
                    {copyState === "checked" && (
                      <button type="button" onClick={() => void resolveDraftCopy("save")}>
                        Speichern mit derselben Kennung erneut versuchen
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {copyState === "changed" && (
                      <span>Für den früheren Stand kann bereits eine Kopie bestehen.</span>
                    )}
                    <button type="button" onClick={() => void resolveDraftCopy("save")}>
                      {copyState === "changed"
                        ? "Geänderten Entwurf als weitere Szene speichern"
                        : "Entwurf als eigene Szene speichern"}
                    </button>
                  </>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  editor?.commands.focus();
                  void autosave.flush();
                }}
              >
                Speichern erneut versuchen
              </button>
            ))}
        </div>
      </div>
      <div className="editor-toolbar" role="toolbar" aria-label="Textformatierung">
        <button
          type="button"
          aria-label="Fett"
          aria-pressed={formatting?.bold ?? false}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          Fett
        </button>
        <button
          type="button"
          aria-label="Kursiv"
          aria-pressed={formatting?.italic ?? false}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          Kursiv
        </button>
        <button type="button" onClick={() => editor?.chain().focus().undo().run()}>
          Rückgängig
        </button>
        <button type="button" onClick={() => editor?.chain().focus().redo().run()}>
          Wiederholen
        </button>
        <button
          type="button"
          aria-pressed={focusMode}
          onClick={() => setFocusMode((active) => !active)}
        >
          Fokusmodus
        </button>
      </div>
      {editor && <ScreenplayControls editor={editor} />}
      {editor && passage && (
        <ManuscriptPassageNavigation
          editor={editor}
          request={passage}
          onClose={() => {
            editor.commands.setTextSelection(editor.state.selection.to);
            editor.view.focus();
            onClosePassage();
          }}
        />
      )}
      <EditorContent editor={editor} className="tiptap-surface" />
    </div>
  );
}

function chapterCount(documents: readonly DocumentNode[]): number {
  return documents.filter(({ kind }) => kind === "chapter").length;
}

function compareDocumentNodes(left: DocumentNode, right: DocumentNode): number {
  return left.position - right.position || left.id.localeCompare(right.id);
}

function statusLabel(status: AutosaveStatus): string {
  switch (status) {
    case "saved":
      return "Gespeichert";
    case "dirty":
      return "Ungespeichert";
    case "saving":
      return "Speichert …";
    case "error":
      return "Speichern fehlgeschlagen";
  }
}
