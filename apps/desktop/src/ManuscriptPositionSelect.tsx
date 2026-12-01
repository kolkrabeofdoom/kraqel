import type { DocumentNode } from "@kraqel/domain";

export function ManuscriptPositionSelect({
  label,
  siblings,
  index,
  chapterLevel,
  disabled,
  onChange,
}: {
  readonly label: string;
  readonly siblings: readonly DocumentNode[];
  readonly index: number;
  readonly chapterLevel: boolean;
  readonly disabled: boolean;
  readonly onChange: (index: number) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={index}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {siblings.map((node, position) => (
          <option value={position} key={node.id}>
            {position + 1} · vor {node.title || "Ohne Titel"}
          </option>
        ))}
        <option value={siblings.length}>
          {siblings.length + 1} · {chapterLevel ? "Am Manuskriptende" : "Am Kapitelende"}
        </option>
      </select>
    </label>
  );
}
