import { useRef, useState } from "react";
import type { EntityId, ProjectId } from "@kraqel/domain";
import type { DocumentTreeNode } from "@kraqel/editor";
import { searchManuscriptText, type ManuscriptTextMatches } from "./commands";

export function ManuscriptSceneFinder({
  projectId,
  chapters,
  disabled,
  onOpen,
}: {
  readonly projectId: ProjectId;
  readonly chapters: readonly DocumentTreeNode[];
  readonly disabled: boolean;
  readonly onOpen: (id: EntityId, passageQuery?: string) => void;
}) {
  const [scope, setScope] = useState<"title" | "text">("title");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [textSearch, setTextSearch] = useState<
    "idle" | "searching" | "failed" | ManuscriptTextMatches
  >("idle");
  const generation = useRef(0);
  const updateQuery = (value: string) => {
    generation.current++;
    setTextSearch("idle");
    setSelectedId("");
    setQuery(value);
  };
  const tooLong = scope === "text" && Array.from(query.trim()).length > 200;
  const canSearch =
    !disabled &&
    scope === "text" &&
    query.trim().length > 0 &&
    !tooLong &&
    textSearch !== "searching";
  const search = async () => {
    if (!canSearch) return;
    const request = ++generation.current;
    setSelectedId("");
    setTextSearch("searching");
    try {
      const result = await searchManuscriptText(projectId, query.trim());
      if (request === generation.current) setTextSearch(result);
    } catch {
      if (request === generation.current) setTextSearch("failed");
    }
  };
  const result = typeof textSearch === "object" ? textSearch : undefined;
  const found = result ? new Set(result.sceneIds) : undefined;
  const needle = query.trim().normalize().toLocaleLowerCase("de");
  const showMatches = scope === "title" ? needle.length > 0 : result !== undefined;
  const matches = showMatches
    ? chapters.flatMap((chapter, chapterIndex) => {
        const chapterTitle = chapter.title || "Ohne Titel";
        const chapterMatches = chapterTitle.normalize().toLocaleLowerCase("de").includes(needle);
        return chapter.children.flatMap((scene, sceneIndex) => {
          const sceneTitle = scene.title || "Ohne Titel";
          const matchesScene = found
            ? found.has(scene.id)
            : chapterMatches || sceneTitle.normalize().toLocaleLowerCase("de").includes(needle);
          if (!matchesScene) return [];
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
      <form
        className="scene-chapter-choice"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <label>
          Suchbereich
          <select
            value={scope}
            onChange={(event) => {
              setScope(event.target.value === "text" ? "text" : "title");
              updateQuery("");
            }}
          >
            <option value="title">Kapitel- und Szenentitel</option>
            <option value="text">Gespeicherter Szenentext</option>
          </select>
        </label>
        <label>
          {scope === "title" ? "Szenen- oder Kapiteltitel" : "Suchtext im Manuskript"}
          <input
            type="search"
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
          />
        </label>
        {scope === "text" && (
          <button type="submit" className="compact secondary" disabled={!canSearch}>
            Szenentext durchsuchen
          </button>
        )}
        {tooLong && <p role="status">Bitte kürze den Suchtext auf höchstens 200 Zeichen.</p>}
        {textSearch === "searching" && <p role="status">Szenentext wird durchsucht …</p>}
        {textSearch === "failed" && <p role="alert">Die Szenentextsuche ist fehlgeschlagen.</p>}
        {result?.truncated && (
          <p role="status">Die Suche ist auf die ersten 100 passenden Szenen begrenzt.</p>
        )}
        {result && matches.length < result.sceneIds.length && (
          <p role="status">Für weitere Treffer aktualisiere den Manuskriptbaum.</p>
        )}
        {showMatches &&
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
                onClick={() => selected && onOpen(selected.id, result ? query.trim() : undefined)}
              >
                Gefundene Szene öffnen
              </button>
            </>
          ) : !result?.sceneIds.length ? (
            <p role="status">Keine passende Szene gefunden.</p>
          ) : null)}
      </form>
    </details>
  );
}
