import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";

const highlightName = "kraqel-passage";
const words = /[\p{L}\p{N}\p{Co}][\p{L}\p{N}\p{Co}\p{M}]*/gu;

function fold(word: string) {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC");
}

function findPassages(doc: Node, query: string) {
  const phrase = Array.from(query.matchAll(words), ([word]) => fold(word));
  const ranges: { from: number; to: number }[] = [];
  if (!phrase.length) return ranges;

  // Keep the search linear even when a long repeated phrase overlaps itself.
  const prefix = new Array<number>(phrase.length).fill(0);
  for (let i = 1, n = 0; i < phrase.length; i++) {
    while (n && phrase[i] !== phrase[n]) n = prefix[n - 1]!;
    if (phrase[i] === phrase[n]) n++;
    prefix[i] = n;
  }
  const starts = new Array<number>(phrase.length);
  let slot = 0;
  let matched = 0;
  // The storage layer separates each text fragment (including mark boundaries) with a space.
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (const token of node.text.matchAll(words)) {
      const start = pos + token.index;
      starts[slot] = start;
      slot = (slot + 1) % phrase.length;
      const word = fold(token[0]);
      while (matched && phrase[matched] !== word) matched = prefix[matched - 1]!;
      if (phrase[matched] === word) matched++;
      if (matched === phrase.length) {
        ranges.push({ from: starts[slot]!, to: start + token[0].length });
        matched = prefix[matched - 1]!;
      }
    }
  });
  return ranges;
}

interface Search {
  doc: Node;
  ranges: ReturnType<typeof findPassages>;
  index: number;
}

function selectPassage(editor: Editor, search: Search, focus: boolean) {
  const range = search.ranges[search.index];
  if (!range || editor.isDestroyed || editor.state.doc !== search.doc) return;
  if (focus) editor.view.focus();
  editor.chain().setTextSelection(range).scrollIntoView().run();
  if (typeof Highlight === "function" && CSS.highlights) {
    const start = editor.view.domAtPos(range.from, 1);
    const end = editor.view.domAtPos(range.to, -1);
    const domRange = document.createRange();
    domRange.setStart(start.node, start.offset);
    domRange.setEnd(end.node, end.offset);
    CSS.highlights.set(highlightName, new Highlight(domRange));
  }
}

export function ManuscriptPassageNavigation({
  editor,
  request,
}: {
  readonly editor: Editor;
  readonly request: { readonly query: string };
}) {
  const [search, setSearch] = useState<Search | null>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (editor.isDestroyed) return;
    const doc = editor.state.doc;
    const next = { doc, ranges: findPassages(doc, request.query), index: 0 };
    setSearch(next);
    // EditorContent can reparent and recreate its DOM during this React commit.
    // Resolve DOM ranges only after its layout and effect work has finished.
    const frame = requestAnimationFrame(() => selectPassage(editor, next, true));
    const invalidate = () => {
      CSS.highlights?.delete(highlightName);
      setSearch(null);
    };
    editor.on("update", invalidate);
    return () => {
      cancelAnimationFrame(frame);
      editor.off("update", invalidate);
      CSS.highlights?.delete(highlightName);
    };
  }, [editor, request, refresh]);

  const navigate = (step: number) => {
    if (!search || !search.ranges.length || editor.isDestroyed || editor.state.doc !== search.doc)
      return;
    const count = search.ranges.length;
    const next = { ...search, index: (search.index + count + step) % count };
    setSearch(next);
    selectPassage(editor, next, false);
  };
  return (
    <div
      className="manuscript-passage-navigation"
      role="group"
      aria-label="Fundstellen im Szenentext"
    >
      <span role="status">
        {search === undefined
          ? ""
          : search === null
            ? "Der Szenentext hat sich geändert."
            : search.ranges.length
              ? `Fundstelle ${search.index + 1} von ${search.ranges.length}`
              : "Die Wortfolge wurde im geöffneten Szenentext nicht gefunden."}
      </span>
      {search && search.ranges.length > 1 && (
        <>
          <button type="button" className="compact secondary" onClick={() => navigate(-1)}>
            Vorherige Fundstelle
          </button>
          <button type="button" className="compact secondary" onClick={() => navigate(1)}>
            Nächste Fundstelle
          </button>
        </>
      )}
      {search === null && (
        <button
          type="button"
          className="compact secondary"
          onClick={() => setRefresh((n) => n + 1)}
        >
          Fundstellen erneut prüfen
        </button>
      )}
    </div>
  );
}
