import { ManuscriptPositionSelect } from "./ManuscriptPositionSelect";
import { useLayoutEffect, useRef, useState } from "react";
import type { DocumentNode } from "@kraqel/domain";
import type { DocumentTreeNode } from "@kraqel/editor";

interface CopySource {
  readonly source: DocumentNode;
  readonly children: readonly DocumentNode[];
  readonly parent: DocumentNode | null;
  readonly destination: DocumentNode | null;
  readonly placement: { readonly index: number; readonly siblings: readonly DocumentNode[] };
}

export interface ManuscriptCopyAttempt {
  readonly selection: CopySource;
  readonly title: string;
  readonly operationId: string;
}

function choiceOptions(nodes: readonly DocumentTreeNode[]) {
  const counts = new Map<string, number>();
  const options = nodes.map((node) => ({ id: node.id, title: node.title || "Ohne Titel" }));
  for (const { title } of options) counts.set(title, (counts.get(title) ?? 0) + 1);
  return options.map(({ id, title }, index) => (
    <option key={id} value={id}>
      {title}
      {(counts.get(title) ?? 0) > 1 ? ` (Position ${index + 1})` : ""}
    </option>
  ));
}

export function ManuscriptCopyForm({
  chapters,
  documents,
  disabled,
  confirmDisabled,
  onCopy,
  onDismiss,
  unconfirmed,
}: {
  readonly chapters: readonly DocumentTreeNode[];
  readonly documents: readonly DocumentNode[];
  readonly disabled: boolean;
  readonly confirmDisabled: boolean;
  readonly onCopy: (
    attempt: ManuscriptCopyAttempt,
    action: "copy" | "confirm",
  ) => Promise<"saved" | "review" | "blocked">;
  readonly unconfirmed: ManuscriptCopyAttempt | null;
  readonly onDismiss: () => void;
}) {
  const [reviewed, setSelection] = useState<CopySource | null>(null);
  const [title, setTitle] = useState("");
  const dismissDialog = useRef<HTMLDialogElement>(null);
  const sourceSelect = useRef<HTMLSelectElement>(null);
  const focusAfterDismiss = useRef(false);
  useLayoutEffect(() => {
    if (!unconfirmed && focusAfterDismiss.current) {
      focusAfterDismiss.current = false;
      sourceSelect.current?.focus();
    }
  }, [unconfirmed]);
  const selection =
    reviewed && documents.some((node) => node.id === reviewed.source.id) ? reviewed : null;
  const orderedChildren = (parentId: DocumentNode["parentId"]) =>
    documents
      .filter((node) => node.parentId === parentId)
      .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const appendPosition = (parentId: DocumentNode["parentId"]) => {
    const siblings = orderedChildren(parentId);
    return { siblings, index: siblings.length };
  };
  const selectSource = (id: string) => {
    const source = documents.find((node) => node.id === id);
    if (!source) {
      setSelection(null);
      return;
    }
    const parent = documents.find((node) => node.id === source.parentId) ?? null;
    setSelection({
      source,
      children: orderedChildren(source.id),
      parent,
      destination: parent,
      placement: appendPosition(source.parentId),
    });
  };
  const targetAvailable =
    selection?.source.kind !== "scene" ||
    chapters.some((chapter) => chapter.id === selection.destination?.id);
  const canSubmit = !disabled && selection !== null && targetAvailable && title.trim().length > 0;
  const submit = async (attempt: ManuscriptCopyAttempt, action: "copy" | "confirm" = "copy") => {
    const result = await onCopy(attempt, action);
    if (result !== "blocked") setSelection(null);
    if (result === "saved") setTitle("");
    if (result === "review") setTitle(attempt.title);
  };
  if (unconfirmed) {
    return (
      <div className="scene-chapter-choice">
        <p>
          Für „{unconfirmed.title}“ fehlt die Bestätigung. Die Prüfung sucht nach der gespeicherten
          Fassung. Wenn du den Auftrag erneut ausführst, kann KRAQEL die fehlende Fassung anlegen.
        </p>
        <button
          type="button"
          className="compact secondary"
          disabled={confirmDisabled}
          onClick={() => void submit(unconfirmed, "confirm")}
        >
          Fassung nur prüfen
        </button>
        <button
          type="button"
          className="compact secondary"
          disabled={disabled}
          onClick={() => void submit(unconfirmed)}
        >
          Fassungsauftrag erneut ausführen
        </button>
        <button
          type="button"
          className="compact secondary"
          disabled={confirmDisabled}
          onClick={() => dismissDialog.current?.showModal()}
        >
          Auftrag beiseitelegen
        </button>
        <dialog
          ref={dismissDialog}
          aria-labelledby="dismiss-copy-title"
          aria-describedby="dismiss-copy-description"
        >
          <h2 id="dismiss-copy-title">Unbestätigten Auftrag beiseitelegen?</h2>
          <p id="dismiss-copy-description">
            Eine bereits angelegte Fassung „{unconfirmed.title}“ bleibt im Manuskript. Wenn du
            diesen Auftrag beiseitelegst, endet die Möglichkeit, ihn hier zu prüfen oder zu
            wiederholen.
          </p>
          <button type="button" onClick={() => dismissDialog.current?.close()}>
            Auftrag behalten
          </button>
          <button
            type="button"
            className="secondary"
            disabled={confirmDisabled}
            onClick={() => {
              dismissDialog.current?.close();
              focusAfterDismiss.current = true;
              setSelection(null);
              setTitle("");
              onDismiss();
            }}
          >
            Auftrag beiseitelegen
          </button>
        </dialog>
      </div>
    );
  }
  return (
    <form
      className="scene-chapter-choice"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!canSubmit || !selection) return;
        await submit({ selection, title: title.trim(), operationId: crypto.randomUUID() });
      }}
    >
      <label>
        Vorlage
        <select
          ref={sourceSelect}
          value={selection?.source.id ?? ""}
          disabled={disabled}
          onChange={(event) => selectSource(event.target.value)}
        >
          <option value="">Kapitel oder Szene wählen</option>
          {chapters.map((chapter, index) => (
            <optgroup key={chapter.id} label={`${index + 1}. ${chapter.title || "Ohne Titel"}`}>
              <option value={chapter.id}>{chapter.title || "Ohne Titel"}</option>
              {choiceOptions(chapter.children)}
            </optgroup>
          ))}
        </select>
      </label>
      {selection?.source.kind === "scene" && (
        <label>
          Zielkapitel der Fassung
          <select
            disabled={disabled}
            value={targetAvailable ? (selection.destination?.id ?? "") : ""}
            onChange={(event) => {
              const destination = documents.find(
                (node) => node.kind === "chapter" && node.id === event.target.value,
              );
              if (destination)
                setSelection({
                  ...selection,
                  destination,
                  placement: appendPosition(destination.id),
                });
            }}
          >
            {!targetAvailable && <option value="">Zielkapitel erneut wählen</option>}
            {choiceOptions(chapters)}
          </select>
        </label>
      )}
      {selection && targetAvailable && (
        <ManuscriptPositionSelect
          label="Position der Fassung"
          siblings={selection.placement.siblings}
          index={selection.placement.index}
          chapterLevel={selection.source.kind === "chapter"}
          disabled={disabled}
          onChange={(index) =>
            setSelection({ ...selection, placement: { ...selection.placement, index } })
          }
        />
      )}
      {selection && (
        <p>
          {selection.source.kind === "chapter"
            ? `Ganzes Kapitel mit ${selection.children.length} ${selection.children.length === 1 ? "Szene" : "Szenen"}.`
            : "Die Szene erhält eine eigene Fassung."}{" "}
          Verknüpfungen bleiben beim Original.
        </p>
      )}
      <label>
        Titel der Fassung
        <input
          maxLength={240}
          value={title}
          disabled={disabled}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <button className="compact secondary" type="submit" disabled={!canSubmit}>
        Fassung anlegen
      </button>
    </form>
  );
}
