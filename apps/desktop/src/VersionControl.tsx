import type { DocumentNode, ProjectId } from "@kraqel/domain";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  commitProjectSnapshot,
  createProjectSnapshot,
  exportProjectArchive,
  prepareProjectHandoff,
  getVersionControlDiff,
  getVersionControlStatus,
  validateProjectSnapshot,
  type Workspace,
  type SnapshotSummary,
  type VersionControlStatus,
} from "./commands";

import { HandoffComparison } from "./HandoffComparison";
import { SceneBasisPanel } from "./SceneBasisPanel";

interface VersionControlProps {
  readonly projectId: ProjectId;
  readonly documents: readonly DocumentNode[];
  readonly onActivated: (workspace: Workspace) => void;
}

export function VersionControl({ projectId, documents, onActivated }: VersionControlProps) {
  const [status, setStatus] = useState<VersionControlStatus | null>(null);
  const [summary, setSummary] = useState<SnapshotSummary | null>(null);
  const [diff, setDiff] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [readFailed, setReadFailed] = useState(false);
  const readGeneration = useRef(0);
  const refresh = useCallback(async () => {
    const generation = ++readGeneration.current;
    try {
      const nextStatus = await getVersionControlStatus(projectId);
      if (generation !== readGeneration.current) return;
      const nextDiff = nextStatus.initialized ? await getVersionControlDiff(projectId) : "";
      if (generation !== readGeneration.current) return;
      setReadFailed(false);
      setStatus(nextStatus);
      setDiff(nextDiff);
    } catch {
      if (generation !== readGeneration.current) return;
      setReadFailed(true);
      setStatus(null);
      setDiff("");
      setError("Der lokale Versionsstand konnte nicht geladen werden.");
    }
  }, [projectId]);

  useEffect(() => {
    void refresh();
    return () => {
      readGeneration.current++;
    };
  }, [refresh]);

  const createSnapshot = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createProjectSnapshot(projectId);
      setSummary(created);
      await refresh();
      setNotice(`Snapshot mit ${created.fileCount} Dateien wurde deterministisch erzeugt.`);
    } catch {
      setError("Der Projektsnapshot konnte nicht erzeugt werden.");
    } finally {
      setBusy(false);
    }
  };

  const validateSnapshot = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const validated = await validateProjectSnapshot(projectId);
      setSummary(validated);
      setNotice("Der Snapshot ist lesbar und entspricht dem Formatvertrag.");
    } catch {
      setError("Der Projektsnapshot fehlt oder ist ungültig.");
    } finally {
      setBusy(false);
    }
  };

  const exportArchive = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const exported = await exportProjectArchive(projectId);
      if (exported) {
        setSummary(exported.snapshot);
        await refresh();
        setNotice(
          `Projektarchiv exportiert: ${exported.fileName} (${exported.byteCount.toLocaleString("de-DE")} Bytes).`,
        );
      }
    } catch {
      setError("Das Projektarchiv konnte nicht exportiert werden.");
    } finally {
      setBusy(false);
    }
  };

  const prepareHandoff = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { folder, manifestSha256, sceneBasisSha256 } = await prepareProjectHandoff(projectId);
      setNotice(
        `Übernahme vorbereitet. Die lokale Arbeitskopie liegt im Projektordner unter backups/${folder}. SHA-256 des Inventars: ${manifestSha256}. SHA-256 der beiliegenden Szenenbasis: ${sceneBasisSha256}`,
      );
    } catch {
      setError(
        "Die Übernahme konnte nicht vorbereitet werden. Prüfe, ob das Projekt verfügbar ist und die verwendeten Bilder vollständig sind.",
      );
    } finally {
      setBusy(false);
    }
  };

  const commit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !message.trim() || !status?.initialized || status.clean) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await commitProjectSnapshot(projectId, message);
      setMessage((current) => (current === message ? "" : current));
      await refresh();
      setNotice(`Snapshot wurde als ${result.commitId.slice(0, 12)} versioniert.`);
    } catch {
      setError("Der Snapshot konnte nicht committed werden. Prüfe Nachricht und Änderungen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="version-control" aria-labelledby="version-control-title">
      <header className="section-heading">
        <div>
          <span className="eyebrow">Portable Projektgeschichte</span>
          <h2 id="version-control-title">Versionen</h2>
          <p>
            Git erfasst ausschließlich freigegebene Snapshots. Datenbank, Sicherungen und private
            Nebenartefakte bleiben lokal ausgeschlossen.
          </p>
        </div>
        <div className="version-actions">
          <button type="button" disabled={busy} onClick={() => void createSnapshot()}>
            Snapshot erzeugen
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => void exportArchive()}
          >
            Projektarchiv exportieren
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy || !status?.initialized}
            onClick={() => void validateSnapshot()}
          >
            Lesend prüfen
          </button>
        </div>
      </header>

      <section className="version-panel" aria-labelledby="handoff-title">
        <h3 id="handoff-title">Lokale Arbeitskopie</h3>
        <p>
          Bereitet den gespeicherten Projektstand samt verwendeten Bildern für die Übernahme vor.
          Die Kopie liegt unverschlüsselt im lokalen Sicherungsordner.
        </p>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => void prepareHandoff()}
        >
          Übernahme vorbereiten
        </button>
      </section>

      <HandoffComparison key={`incoming-${projectId}`} projectId={projectId} />

      <SceneBasisPanel
        key={projectId}
        projectId={projectId}
        documents={documents}
        onActivated={onActivated}
      />

      <div className="version-status" aria-live="polite">
        <strong>
          {!status
            ? readFailed
              ? "Versionsstand nicht verfügbar"
              : "Versionsstand wird geladen …"
            : !status.initialized
              ? "Noch nicht initialisiert"
              : status.clean
                ? "Snapshot ist unverändert"
                : `${status.changedFiles.length} Änderung(en) bereit`}
        </strong>
        {status?.head ? <span>Letzter Commit: {status.head.slice(0, 12)}</span> : null}
        {summary ? (
          <span>
            Format {summary.formatVersion}, {summary.fileCount} Dateien, {summary.byteCount} Bytes
          </span>
        ) : null}
      </div>

      {notice ? (
        <p className="success-banner" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="error-banner" role="alert">
          {error}
        </p>
      ) : null}

      {readFailed && (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await refresh();
            } finally {
              setBusy(false);
            }
          }}
        >
          Versionsstand erneut laden
        </button>
      )}

      <div className="version-grid">
        <section className="version-panel" aria-labelledby="changes-title">
          <h3 id="changes-title">Geänderte Snapshotdateien</h3>
          {status?.changedFiles.length ? (
            <ul>
              {status.changedFiles.map((file) => (
                <li key={file}>
                  <code>{file}</code>
                </li>
              ))}
            </ul>
          ) : (
            <p>{status ? "Keine freigegebenen Änderungen." : "Dateiliste ausstehend."}</p>
          )}
        </section>

        <form className="version-panel commit-form" onSubmit={(event) => void commit(event)}>
          <h3>Snapshot committen</h3>
          <label htmlFor="commit-message">Commitnachricht</label>
          <input
            id="commit-message"
            value={message}
            maxLength={200}
            required
            onChange={(event) => setMessage(event.currentTarget.value)}
            placeholder="Was hat sich fachlich geändert?"
          />
          <button
            type="submit"
            disabled={busy || !message.trim() || !status?.initialized || status.clean}
          >
            Commit erstellen
          </button>
        </form>
      </div>

      <section className="diff-panel" aria-labelledby="diff-title">
        <h3 id="diff-title">Geänderte Zeilen je Datei</h3>
        {diff && <p>Hinzugefügt · entfernt · Dateipfad</p>}
        <pre tabIndex={0}>
          {status ? diff || "Keine geänderten Zeilen." : "Zeilenübersicht ausstehend."}
        </pre>
      </section>
    </section>
  );
}
