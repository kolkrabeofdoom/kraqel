import { useState } from "react";
import type { EntityId } from "@kraqel/domain";
import type { DocumentTreeNode } from "@kraqel/editor";

export function ManuscriptSceneFinder({
  chapters,
  disabled,
  onOpen,
}: {
  readonly chapters: readonly DocumentTreeNode[];
  readonly disabled: boolean;
  readonly onOpen: (id: EntityId) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const needle = query.trim().normalize().toLocaleLowerCase("de");
  const matches = needle
    ? chapters.flatMap((chapter, chapterIndex) => {
        const chapterTitle = chapter.title || "Ohne Titel";
        const chapterMatches = chapterTitle.normalize().toLocaleLowerCase("de").includes(needle);
        return chapter.children.flatMap((scene, sceneIndex) => {
          const sceneTitle = scene.title || "Ohne Titel";
          if (!chapterMatches && !sceneTitle.normalize().toLocaleLowerCase("de").includes(needle))
            return [];
          return [
            {
              id: scene.id,
              label: `${chapterIndex + 1}. ${chapterTitle} · ${sceneIndex + 1}. ${sceneTitle}`,
            },
          ];
        });
      })
    : [];
  const selected = matches.find(({ id }) => id === selectedId);

  return (
    <details className="chapter-position">
      <summary>Szene finden</summary>
      <div className="scene-chapter-choice">
        <label>
          Szenen- oder Kapiteltitel
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedId("");
            }}
          />
        </label>
        {needle &&
          (matches.length ? (
            <>
              <label>
                Gefundene Szenen
                <select
                  value={selected?.id ?? ""}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  <option value="">Szene auswählen</option>
                  {matches.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="compact secondary"
                disabled={disabled || !selected}
                onClick={() => selected && onOpen(selected.id)}
              >
                Gefundene Szene öffnen
              </button>
            </>
          ) : (
            <p role="status">Keine passende Szene gefunden.</p>
          ))}
      </div>
    </details>
  );
}
