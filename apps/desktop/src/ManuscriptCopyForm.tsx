import { ManuscriptPositionSelect } from "./ManuscriptPositionSelect";
import { useState } from "react";
import type { DocumentNode } from "@kraqel/domain";
import type { DocumentTreeNode } from "@kraqel/editor";

export interface CopySource {
  readonly source: DocumentNode;
  readonly children: readonly DocumentNode[];
  readonly parent: DocumentNode | null;
  readonly destination: DocumentNode | null;
  readonly placement: { readonly index: number; readonly siblings: readonly DocumentNode[] };
}

export function ManuscriptCopyForm({
  chapters,
  documents,
  disabled,
  onCopy,
}: {
  readonly chapters: readonly DocumentTreeNode[];
  readonly documents: readonly DocumentNode[];
  readonly disabled: boolean;
  readonly onCopy: (
    selection: CopySource,
    title: string,
  ) => Promise<"saved" | "review" | "blocked">;
}) {
  const [reviewed, setSelection] = useState<CopySource | null>(null);
  const [title, setTitle] = useState("");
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
  const chapterNames = new Map<string, number>();
  for (const chapter of chapters) {
    const name = chapter.title || "Ohne Titel";
    chapterNames.set(name, (chapterNames.get(name) ?? 0) + 1);
  }
  const targetAvailable =
    selection?.source.kind !== "scene" ||
    chapters.some((chapter) => chapter.id === selection.destination?.id);
  const canSubmit = !disabled && selection !== null && targetAvailable && title.trim().length > 0;
  return (
    <form
      className="scene-chapter-choice"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!canSubmit || !selection) return;
        const result = await onCopy(selection, title.trim());
        if (result !== "blocked") setSelection(null);
        if (result === "saved") setTitle("");
      }}
    >
      <label>
        Vorlage
        <select
          value={selection?.source.id ?? ""}
          disabled={disabled}
          onChange={(event) => selectSource(event.target.value)}
        >
          <option value="">Kapitel oder Szene wählen</option>
          {chapters.map((chapter, index) => (
            <optgroup key={chapter.id} label={`${index + 1}. ${chapter.title || "Ohne Titel"}`}>
              <option value={chapter.id}>{chapter.title || "Ohne Titel"}</option>
              {chapter.children.map((scene) => (
                <option key={scene.id} value={scene.id}>
                  {scene.title || "Ohne Titel"}
                </option>
              ))}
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
            {chapters.map((chapter, index) => (
              <option key={chapter.id} value={chapter.id}>
                {chapter.title || "Ohne Titel"}
                {(chapterNames.get(chapter.title || "Ohne Titel") ?? 0) > 1
                  ? ` (Position ${index + 1})`
                  : ""}
              </option>
            ))}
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
