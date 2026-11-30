import { IllustratedExport } from "./IllustratedExport";
import type { DocumentNode, EntityId, ProjectId } from "@kraqel/domain";
import { buildDocumentTree } from "@kraqel/editor";
import { useState } from "react";
import {
  KraqelCommandError,
  exportManuscript,
  exportRoundtripManuscript,
  exportScreenplayPdf,
  openExportDirectory,
  type ExportFormat,
  type ExportResult,
} from "./commands";

const formats: readonly { format: ExportFormat; label: string; description: string }[] = [
  { format: "markdown", label: "Markdown", description: "Portabel und gut versionierbar" },
  { format: "html", label: "HTML", description: "Eigenständig im Browser lesbar" },
  { format: "docx", label: "DOCX", description: "Für Office-Programme und Lektor*innen" },
  { format: "pdf", label: "PDF", description: "Gesamtes Manuskript mit Gliederungstiteln" },
];

export function Exports({
  projectId,
  documents,
}: {
  readonly projectId: ProjectId;
  readonly documents: readonly DocumentNode[];
}) {
  const [busy, setBusy] = useState<ExportFormat | "roundtrip" | "screenplay" | null>(null);
  const [sceneIds, setSceneIds] = useState<EntityId[]>([]);
  const selectedSceneIds = new Set(sceneIds);
  const [openingDirectory, setOpeningDirectory] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (format: ExportFormat | "roundtrip" | "screenplay") => {
    if (busy !== null) return;
    setBusy(format);
    setError(null);
    setResult(null);
    try {
      setResult(
        await (format === "screenplay"
          ? exportScreenplayPdf(projectId, sceneIds)
          : format === "roundtrip"
            ? exportRoundtripManuscript(projectId)
            : exportManuscript(projectId, format)),
      );
    } catch (cause) {
      const hint = cause instanceof KraqelCommandError ? cause.exportHint : undefined;
      setError(
        hint ??
          (format === "screenplay"
            ? "Drehbuch-PDF konnte nicht erzeugt werden. Wähle ausschließlich Drehbuchszenen. Prüfe Szenenkopf, Dialogfolge, Zeichen und Seitenlayout."
            : "Der Export ist gescheitert. Prüfe Formatierungen und bei PDF auch den unterstützten Zeichenumfang und die Layoutgrenzen."),
      );
    } finally {
      setBusy(null);
    }
  };

  const openDirectory = async () => {
    if (openingDirectory) return;
    setOpeningDirectory(true);
    setError(null);
    try {
      await openExportDirectory(projectId);
    } catch {
      setError("Der Exportordner konnte nicht geöffnet werden.");
    } finally {
      setOpeningDirectory(false);
    }
  };

  return (
    <section className="export-panel" aria-labelledby="export-heading">
      <span className="eyebrow">Lokale Ausgabe</span>
      <h2 id="export-heading">Manuskript exportieren</h2>
      <p>
        Kapitel, Szenen, Überschriften, Absätze, Listen, Zitate sowie fett und kursiv gesetzter Text
        werden übernommen. Markdown, HTML, DOCX und PDF geben auch Drehbuchrollen aus. Für einen
        reinen Rollenauszug wähle unter „Drehbuch als A4-PDF“ die gewünschten Szenen. Alle Ausgaben
        liegen im Projektordner <code>exports</code>.
      </p>
      <button
        type="button"
        className="secondary export-folder-button"
        aria-disabled={openingDirectory}
        onClick={() => void openDirectory()}
      >
        {openingDirectory ? "Exportordner wird geöffnet …" : "Exportordner öffnen"}
      </button>
      <div className="export-grid">
        {formats.map(({ format, label, description }) => (
          <article key={format}>
            <h3>{label}</h3>
            <p>{description}</p>
            <button type="button" aria-disabled={busy !== null} onClick={() => void run(format)}>
              {busy === format ? "Kolkrabe arbeitet …" : `${label} erzeugen`}
            </button>
          </article>
        ))}
      </div>
      <article>
        <h3>Drehbuch als A4-PDF</h3>
        <fieldset disabled={busy !== null}>
          <legend>Drehbuchszenen auswählen</legend>
          {buildDocumentTree(documents)
            .filter((chapter) => chapter.children.length > 0)
            .map((chapter) => {
              const ids = new Set(chapter.children.map((scene) => scene.id));
              const selected = chapter.children.filter((scene) =>
                selectedSceneIds.has(scene.id),
              ).length;
              return (
                <fieldset key={chapter.id} className="checkbox-grid">
                  <legend>{chapter.title || "Ohne Kapiteltitel"}</legend>
                  <label className="screenplay-chapter-choice">
                    <input
                      type="checkbox"
                      checked={selected === ids.size}
                      ref={(input) => {
                        if (input) input.indeterminate = selected > 0 && selected < ids.size;
                      }}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSceneIds((previous) => {
                          const other = previous.filter((id) => !ids.has(id));
                          return checked ? [...other, ...ids] : other;
                        });
                      }}
                    />
                    Alle Szenen dieses Kapitels
                  </label>
                  {chapter.children.map((scene) => (
                    <label key={scene.id}>
                      <input
                        type="checkbox"
                        checked={selectedSceneIds.has(scene.id)}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setSceneIds((previous) =>
                            checked
                              ? [...previous, scene.id]
                              : previous.filter((id) => id !== scene.id),
                          );
                        }}
                      />
                      {scene.title || "Ohne Szenentitel"}
                    </label>
                  ))}
                </fieldset>
              );
            })}
        </fieldset>
        <p>
          {sceneIds.length} Szenen ausgewählt. Gedruckt werden ihre Rollenabsätze in
          Baumreihenfolge. Projekt-, Kapitel- und Szenentitel, Bilder und alle übrigen Szenen
          bleiben außerhalb der Ausgabe.
        </p>
        <button
          type="button"
          disabled={sceneIds.length === 0}
          aria-disabled={busy !== null || sceneIds.length === 0}
          onClick={() => void run("screenplay")}
        >
          Drehbuch-PDF erzeugen
        </button>
      </article>
      <article>
        <h3>DOCX zum Wiederimport</h3>
        <p>
          Beim Wiederimport als neue Projektkopie bleiben Kapitel, Szenen, Drehbuchrollen und
          Textformatierungen erhalten. Reine Prosa verwendet v1, Manuskripte mit Drehbuchszenen
          verwenden v2. Ohne Medien, Story-Bibel und weitere Projektdaten. Bearbeite in Word oder
          LibreOffice den Text innerhalb bestehender Absätze. Strukturänderungen können den
          Wiederimport verhindern.
        </p>
        <button type="button" aria-disabled={busy !== null} onClick={() => void run("roundtrip")}>
          {busy === "roundtrip" ? "Kolkrabe arbeitet …" : "DOCX zum Wiederimport erzeugen"}
        </button>
      </article>
      <IllustratedExport projectId={projectId} disabled={busy !== null} />
      {result ? (
        <p className="success-banner" role="status">
          Export fertig: <strong>{result.fileName}</strong> (
          {result.byteCount.toLocaleString("de-DE")} Bytes)
        </p>
      ) : null}
      {error ? (
        <p className="error-banner" role="alert">
          {error}
        </p>
      ) : null}
      <p className="muted">
        Für vollständige Projektkopien einschließlich Medien verwende das Projektarchiv unter
        Versionen.
      </p>
    </section>
  );
}
