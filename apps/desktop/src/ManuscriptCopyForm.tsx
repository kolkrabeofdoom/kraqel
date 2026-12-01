import { useState } from "react";
import type { DocumentNode } from "@kraqel/domain";
import type { DocumentTreeNode } from "@kraqel/editor";

export interface CopySource {
  readonly source: DocumentNode;
  readonly children: readonly DocumentNode[];
  readonly parent: DocumentNode | null;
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
  const selectSource = (id: string) => {
    const source = documents.find((node) => node.id === id);
    if (!source) {
      setSelection(null);
      return;
    }
    const parent = documents.find((node) => node.id === source.parentId) ?? null;
    const children = documents
      .filter((node) => node.parentId === source.id)
      .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
    setSelection({ source, children, parent });
  };
  return (
    <form
      className="scene-chapter-choice"
      onSubmit={async (event) => {
        event.preventDefault();
        if (disabled || !selection || !title.trim()) return;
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
      {selection && (
        <p>
          {selection.source.kind === "chapter"
            ? `Ganzes Kapitel mit ${selection.children.length} ${selection.children.length === 1 ? "Szene" : "Szenen"}.`
            : "Szenenfassung im selben Kapitel."}{" "}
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
      <button
        className="compact secondary"
        type="submit"
        disabled={disabled || !selection || !title.trim()}
      >
        Fassung anlegen
      </button>
    </form>
  );
}
