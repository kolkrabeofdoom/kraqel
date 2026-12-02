# KRAQEL

<p align="center">
  <img src="docs/assets/kraqel-kolkrabe-schreibstudio.png" alt="Ein Kolkrabe mit Baskenmütze schreibt in einem üppigen, nächtlichen Schreibstudio; daneben stehen Storyboard, Timeline und ein Laptop mit einer stilisierten KRAQEL-Oberfläche." width="100%">
</p>

<p align="center">
  <em>Write. Plan. Draft. Revise. Rebel. – Das Titelmotiv ist eine Illustration; die dargestellte Oberfläche ist stilisiert.</em>
</p>

<p align="center">
  <a href="https://github.com/kolkrabeofdoom/kraqel/actions/workflows/ci.yml"><img src="https://github.com/kolkrabeofdoom/kraqel/actions/workflows/ci.yml/badge.svg" alt="CI-Status"></a>
  <a href="https://github.com/kolkrabeofdoom/kraqel/releases/tag/v0.1.0-alpha.7"><img src="https://img.shields.io/badge/Release-0.1.0--alpha.7-c1121f" alt="Aktuelles Release: 0.1.0 Alpha 7"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Lizenz-GPL--3.0--or--later-663399" alt="Lizenz: GPL 3.0 oder später"></a>
  <img src="https://img.shields.io/badge/Plattform-Windows%20x64-0f6cbd" alt="Primärplattform: Windows x64">
  <img src="https://img.shields.io/badge/Prinzip-Offline%20first-287271" alt="Prinzip: Offline first">
</p>

**KRAQEL's Recursive Authoring, Queries, Editions & Lore** ist ein quelloffenes, offlinefähiges
Autorenstudio für Romane, Drehbücher und Rollenspielmodule. Es verbindet konzentriertes Schreiben,
Strukturplanung, Worldbuilding, Medienverwaltung, lokale Versionierung und optionale KI-Werkzeuge in
einer Desktop-Anwendung. Schreiben steht zuerst; KI bleibt optional, transparent und unter
menschlicher Kontrolle.

KRAQEL enthält keine eigene Telemetrie. Der native KQ-068-Netztest hat jedoch öffentliche
Netzverbindungen der eingebetteten Windows-WebView2-Laufzeit nachgewiesen, ohne dass ein Provider
aufgerufen wurde. Transportmetadaten belegen keinen Manuskript-Upload, erlauben aber auch keine
pauschale Zusage vollständiger Netzstille der Desktop-App. Die Laufzeitgrenze wird in
[KQ-069 / Issue #134](https://github.com/kolkrabeofdoom/kraqel/issues/134) weiter untersucht;
Q-01/Q-02 bleiben offen. Microsoft beschreibt die eigene Diagnosedatenerfassung unter
[Daten und Datenschutz in WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy).

> [!WARNING] **Aktueller Stand: 0.1.0 Alpha 7.** KRAQEL ist ein frühes, öffentliches Prerelease und
> noch nicht produktionsreif. Arbeite ausschließlich mit aktuellen Sicherungen und niemals mit dem
> einzigen Exemplar eines Manuskripts. Der Drache kennt inzwischen Undo, aber die Brandschutzordnung
> nur vom Hörensagen.

## Inhaltsverzeichnis

- [Alpha 7 herunterladen](#alpha-7-herunterladen)
- [Wofür KRAQEL gedacht ist](#wofür-kraqel-gedacht-ist)
- [Grundsätze](#grundsätze)
- [Funktionsumfang](#funktionsumfang)
- [Mitgeliefertes Beispielprojekt](#mitgeliefertes-beispielprojekt)
- [Was noch nicht fertig ist](#was-noch-nicht-fertig-ist)
- [Architektur](#architektur)
- [Lokale Daten, Projektformat und Sicherungen](#lokale-daten-projektformat-und-sicherungen)
- [Datenschutz, KI und Sicherheit](#datenschutz-ki-und-sicherheit)
- [Barrierearmut](#barrierearmut)
- [Aus dem Quellcode entwickeln](#aus-dem-quellcode-entwickeln)
- [Qualität und Tests](#qualität-und-tests)
- [Repositorystruktur](#repositorystruktur)
- [Projektstand und Roadmap](#projektstand-und-roadmap)
- [Mitwirken](#mitwirken)
- [Lizenz und Inhalte](#lizenz-und-inhalte)

## Alpha 7 herunterladen

### Fertiges Windows-Setup

Das aktuelle öffentliche Prerelease ist
**[KRAQEL 0.1.0 Alpha 7](https://github.com/kolkrabeofdoom/kraqel/releases/tag/v0.1.0-alpha.7)**. Es
richtet sich an testende Personen auf Windows x64. Über **Projektordner auswählen** lässt sich ein
geschlossenes lokales Projekt auf der Startseite prüfen und nach ausdrücklicher Bestätigung als
Arbeitskopie übernehmen. Für ausgewählte Zusatzdateien steht ein separates, passphrasengeschütztes
Archiv zur Verfügung. Der portable Archivhelfer für die spätere Wiederherstellung liegt im
optionalen Rechnerwechsel-ZIP.
[Anleitung zum Ordnerimport in Alpha 7](https://github.com/kolkrabeofdoom/kraqel/blob/v0.1.0-alpha.7/docs/WORKSTATION_HANDOFF.md#einen-vorhandenen-windows-projektordner-übernehmen)

| Datei                                                                                                                                                                  | Zweck                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [`KRAQEL_0.1.0_windows-x64-setup.exe`](https://github.com/kolkrabeofdoom/kraqel/releases/download/v0.1.0-alpha.7/KRAQEL_0.1.0_windows-x64-setup.exe)                   | Unsigniertes NSIS-Setup für das aktuelle Benutzer*innenkonto      |
| [`KRAQEL_0.1.0_windows-x64-SHA256SUMS.txt`](https://github.com/kolkrabeofdoom/kraqel/releases/download/v0.1.0-alpha.7/KRAQEL_0.1.0_windows-x64-SHA256SUMS.txt)         | Veröffentlichte SHA-256-Prüfsumme                                 |
| [`KRAQEL_0.1.0_windows-x64-build.json`](https://github.com/kolkrabeofdoom/kraqel/releases/download/v0.1.0-alpha.7/KRAQEL_0.1.0_windows-x64-build.json)                 | Maschinenlesbares Buildmanifest mit Quellcommit und Werkzeugdaten |
| [`KRAQEL_0.1.0_windows-x64-rechnerwechsel.zip`](https://github.com/kolkrabeofdoom/kraqel/releases/download/v0.1.0-alpha.7/KRAQEL_0.1.0_windows-x64-rechnerwechsel.zip) | Optionaler portabler Archivhelfer mit Anleitung und Prüfsumme     |

Das Setup ist 319.439.741 Byte beziehungsweise rund 304,64 MiB groß. Es enthält den
WebView2-Offlineinstaller, damit die Installation nicht erst zur Laufzeit eine Browserkomponente aus
dem Netz nachladen muss. Der zugehörige Quellstand ist Commit
[`a9a3a673ff143dc1cd5de0a125826d1e6a41f95d`](https://github.com/kolkrabeofdoom/kraqel/commit/a9a3a673ff143dc1cd5de0a125826d1e6a41f95d).

Erwartete SHA-256-Prüfsumme des Setups:

```text
85c4f09e8e24ae4f82946a69d8d67f4f540f7af087ea2fe2ef90c2e07c905bdd
```

Das optionale Rechnerwechsel-ZIP umfasst 411.678 Byte. Sein SHA-256 lautet
`20e53fa2d040005ded009697f0a566398905ad2858f8744e058988ddb787404c`.

Unter PowerShell lässt sich der Download so prüfen:

```powershell
$expected = "85c4f09e8e24ae4f82946a69d8d67f4f540f7af087ea2fe2ef90c2e07c905bdd"
$actual = (Get-FileHash .\KRAQEL_0.1.0_windows-x64-setup.exe -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -ne $expected) { throw "Die Prüfsumme stimmt nicht. Setup nicht starten." }
"SHA-256 stimmt: $actual"
```

### Unsigned- und SmartScreen-Hinweis

Alpha 7 ist bewusst **nicht mit einem kommerziellen Authenticode-Zertifikat signiert**. Windows kann
deshalb eine SmartScreen-Warnung anzeigen oder die herausgebende Stelle als unbekannt bezeichnen.
Das ist für dieses Release erwartbar, aber kein Freibrief für unbekannte Dateien:

1. Setup ausschließlich über die offizielle GitHub-Release-Seite beziehen.
2. Dateiname und SHA-256 mit den Angaben oben vergleichen.
3. Bei jeder Abweichung abbrechen und die Datei löschen.
4. Nur nach erfolgreicher Prüfung die Windows-Option **Weitere Informationen** und anschließend
   **Trotzdem ausführen** verwenden.

Die Prüfsumme erkennt eine veränderte Datei gegenüber dem veröffentlichten Sollwert. Sie ersetzt
keine Herausgeber*innenidentität und schützt nicht vor einem vollständig kompromittierten
Veröffentlichungskanal. Das ausführliche Verfahren steht unter
[`docs/release/windows-unsigned-release.md`](docs/release/windows-unsigned-release.md).

### Was beim Release bereits geprüft wurde

- Nach dem Update von Alpha 6 öffnete die vorhandene Startmenüverknüpfung im isolierten
  Windows-Profil das Demoprojekt mit derselben Kennung.
- Die per Ordnerauswahl übernommene Beispielkopie ließ sich nach einem Neustart öffnen. Alle 22
  SQLite-Tabellen und 42 Bild- und Vorschaudateien stimmten mit der Quelle überein.
- Der portable Archivhelfer stellte die ausgewählte Zusatzdatei mit der zugehörigen Passphrase
  wieder her.

Noch offen ist die vollständige manuelle Abnahme von SmartScreen, interaktivem Erststart,
Projektpersistenz und Deinstallation auf einem unabhängigen Zweitrechner oder einer Clean-VM.

## Wofür KRAQEL gedacht ist

KRAQEL richtet sich an Schreibende, Weltenbauer*innen und Spielgestalter*innen, die ihre Arbeit
lokal kontrollieren möchten und trotzdem mehr Struktur als in einem gewöhnlichen Texteditor
benötigen. Das Projekt verfolgt insbesondere diese Anwendungsfälle:

- Romane, Novellen und serielle Erzählungen mit Kapiteln, Szenen und Figurenbeziehungen.
- Drehbücher und andere szenisch organisierte Texte.
- Pen-&-Paper-Abenteuer mit Orten, Fraktionen, Gegenständen, Ereignissen und mehreren Zeitebenen.
- Umfangreiche fiktionale Welten, deren Kontinuität nachvollziehbar bleiben soll.
- Arbeitsweisen, in denen Cloudkonten, Telemetrie und Anbieterbindung keine Voraussetzung sein
  dürfen.
- Optionale lokale oder explizit freigegebene KI-Unterstützung, ohne dass ein Modell heimlich zur
  Chefredaktion ernannt wird.

KRAQEL ist **kein** Cloud-Kollaborationsdienst, kein automatisches Publikationssystem und derzeit
kein Ersatz für professionelle Satz-, Lektorats- oder Backup-Lösungen.

## Grundsätze

- **Offline first:** Schreiben, strukturieren, suchen, sichern und exportieren funktionieren ohne
  Konto- oder Cloudpflicht.
- **Datensouveränität:** Die autoritativen Projektdaten liegen lokal. Portable Exporte verwenden
  dokumentierte, offene Formate.
- **Explizite Freigabe:** Kein Manuskripttext, Bild, Prompt oder Metadatum darf ohne informierte
  Zustimmung an einen externen Provider gesendet werden.
- **Menschliche Autorität:** KI-Ausgaben sind Vorschläge. Sie überschreiben niemals automatisch
  kanonische Texte, Story-Daten oder Medien.
- **Nachvollziehbarkeit:** SQLite verwaltet den laufenden Zustand; deterministische Snapshots und
  lokales Git machen freigegebene Änderungen überprüfbar.
- **Reversibilität:** Kritische Dateioperationen arbeiten mit Staging, Prüfung, atomarer
  Veröffentlichung und nicht-destruktiver Wiederherstellung.
- **Barrierearmut:** Tastaturbedienung, sichtbarer Fokus, Statusansagen und reduzierte Bewegung sind
  Teil der Qualitätsanforderungen, nicht dekoratives Lametta am Ende des Projekts.
- **Freie Software:** Quellcode, Architekturentscheidungen und Entwicklungsstand sind öffentlich.
  Beiträge sollen solidarisch, respektvoll und nachvollziehbar erfolgen.

## Funktionsumfang

Die folgende Übersicht unterscheidet bewusst zwischen verifiziertem Stand und noch offenen
Produktanforderungen. Eine vorhandene Typdefinition ist keine fertige Funktion – selbst dann nicht,
wenn sie sehr würdevoll kompiliert.

### Schreiben und Dokumentstruktur

- Lokale Projekte mit stabilen UUIDs sowie Kapitel- und Szenenbaum.
- Rich-Text-Editor auf Basis von Tiptap/ProseMirror mit versioniertem JSON-Dokumentformat.
- Szenengebundenes Undo/Redo, Wortzählung und Fokusmodus.
- Entprelltes, serialisiertes Autosave mit optimistischer Revisionsprüfung.
- Bei konkurrierenden Änderungen an Titel, Reihenfolge oder Löschumfang lädt das Studio die lokale
  Gliederung zum Vergleich. Prüfe den neuen Stand, bevor du den Auftrag erneut auslöst. Eine in ein
  anderes Kapitel verschobene Szene ist vor Umbenennen und Löschen aus der alten Ansicht geschützt.
  Einen offenen Titelentwurf kannst du vor dem Abbrechen aus dem Eingabefeld kopieren.
- Unter dem Manuskriptbaum lassen sich Zielkapitel und Zielposition der offenen Szene wählen. Du
  kannst sie vor einer bestimmten Szene oder am Kapitelende einordnen, auch innerhalb desselben
  Kapitels. Text und Rückgängig-Verlauf bleiben im offenen Editor erhalten.
- Unter „Kapitel einordnen“ kannst du ein ganzes Kapitel samt Szenen vor ein anderes Kapitel oder
  ans Manuskriptende verschieben.
- Unter „Manuskriptfassung anlegen“ kannst du einer unabhängigen Kopie einer Szene oder eines ganzen
  Kapitels einen eigenen Titel geben. Bei einer Szenenfassung ist das Quellkapitel vorausgewählt. Du
  kannst ein anderes Zielkapitel wählen. Für Szenen- und Kapitelfassungen lässt sich die Position
  direkt beim Anlegen wählen. Vorausgewählt ist das Kapitel- bzw. Manuskriptende. „Fassung im Baum
  anzeigen“ führt direkt zum neuen Eintrag. Gleichnamige Szenenvorlagen zeigen ihre Position im
  Kapitel. Über die Erfolgsmeldung kannst du die neue Szenenfassung oder die erste Szene einer
  Kapitelfassung direkt öffnen. Dabei werden ausstehende Änderungen im bisherigen Editor zuerst
  gespeichert. Die Kopie enthält den gespeicherten Text samt Formatierung. Verknüpfungen bleiben
  beim Original. Fehlt die Bestätigung, kannst du mit „Fassung nur prüfen“ nachsehen, ob die Fassung
  bereits gespeichert wurde. Ein Treffer lässt sich auch nach einem Titel- oder Positionswechsel
  öffnen oder im Baum anzeigen. Fehlt der Beleg, bleibt „Fassungsauftrag erneut ausführen“
  verfügbar. Erst diese Aktion darf die Fassung anlegen. Solange die Bestätigung fehlt, fragt
  „Projektübersicht“ vor dem Verlassen nach. „Im Projekt bleiben“ erhält die Möglichkeit zur
  Wiederholung. Mit „Auftrag beiseitelegen“ kannst du die Wiederholung im geöffneten Projekt
  ausdrücklich aufgeben. Eine bereits gespeicherte Fassung bleibt im Manuskript.
- „Szene finden“ durchsucht zunächst die geladenen Kapitel- und Szenentitel. Für eine Passage wählst
  du im Suchbereich „Gespeicherter Szenentext“, gibst ein Wort oder eine Wortfolge ein und startest
  die Suche. Der lokale Volltextindex berücksichtigt bereits gespeicherte Änderungen. Die
  Trefferliste zeigt bis zu 100 Szenen in Manuskriptreihenfolge. Kapitel- und Szenenposition
  unterscheiden gleichnamige Treffer. Wähle einen Treffer und dann „Gefundene Szene öffnen“. Vor dem
  Wechsel sichert das Studio ausstehende Textänderungen. Bei einem Szenentexttreffer markiert es die
  erste gefundene Passage im geöffneten Text. Mit „Vorherige Fundstelle“ und „Nächste Fundstelle“
  wechselst du zwischen den Vorkommen. Nach dem Weiterschreiben kannst du mit „Fundstellen erneut
  prüfen“ den aktuellen Entwurf durchsuchen.
- Über „Fundstelle bearbeiten“ kannst du die ausgewählte Passage durch Klartext ersetzen. Das
  funktioniert innerhalb eines einheitlich formatierten Textlaufs. „Rückgängig“ stellt die Passage
  wieder her. „Fundstellen schließen“ bringt den Schreibcursor zurück in den Editor.
- Sichtbare Speicherzustände und Live-Ansagen für Erfolg oder Fehler.

### Story-Bibel und Worldbuilding

- Typisierte Einträge für Figuren, Orte, Fraktionen und Gegenstände.
- Freie Eigenschaften sowie Unicode-fähige Suche.
- Gerichtete Beziehungen mit eindeutig erkennbarer Richtung.
- Verknüpfungen zwischen Szenen und Story-Bibel-Einträgen.
- Rückverweise aus der Story-Bibel in das Manuskript.
- Referenzsichere Lösch- und Kaskadenregeln in SQLite.
- Bewusstes Zusammenführen doppelter Einträge derselben Art mit Konfliktvorschau.
- Atomare Übernahme von Szenen-, Beziehungs-, Timeline-, POV-, Medien- und Profilreferenzen; zwei
  visuelle Profile werden mit Zielvorrang bei Konflikten und vereinigten Ausschlüssen kombiniert.

### Plotboard und Timelines

- Persistente Szenenkarten mit Status, Handlungsstrang, Position und optionaler POV-Figur.
- Atomare Neuordnung vollständiger Kartenlisten.
- Mehrere parallele Zeitebenen pro Projekt.
- Relative Ereignisreihen und absolute Zeitangaben.
- Verknüpfungen von Ereignissen mit Szenen und Story-Bibel-Einträgen.
- Referenzprüfung über Projektgrenzen hinweg.

### Medienbibliothek

- Lokaler Import von PNG, JPEG und WebP unter harten Größen- und Formatgrenzen.
- Vollständiges Dekodieren vor Annahme; Dateiendung allein gilt nicht als Wahrheit.
- SHA-256, normalisierte Pfade und lokal erzeugte Vorschaubilder.
- Titel, Tags, MIME-Typ, Abmessungen und Herkunftsmetadaten.
- Links zu Szenen, Story-Bibel-Einträgen und Timeline-Ereignissen.
- Sicheres Ersetzen und Löschen von Originalen und Vorschaubildern.
- Responsive Medienkarten; der enge 360-Pixel-Fall ist gegen horizontalen Überlauf geprüft.

### Visuelle Profile und Bildprompt-Entwürfe

- Strukturierte visuelle Kernmerkmale und explizite Ausschlüsse je Story-Bibel-Eintrag.
- Optionales kanonisches Referenzbild aus demselben Projekt.
- Projektweite Stilvorlagen mit begrenzten, typisierten Geltungsbereichen.
- Deterministische lokale Zusammensetzung von Bildprompts aus Szene, Profilen und Stil.
- Vollständig bearbeitbare, revisionsgebundene Prompt-Entwürfe.
- Lokale Speicherung und UTF-8-Textausgabe.
- Provider- und modellspezifische Capability- sowie Generation-Job-Verträge.

Produktive Bildgenerierung ist noch **nicht** implementiert. Die vorhandenen Bildverträge und der
lokale Test-Mock bilden nur das technische Fundament für Version 0.2.

### Kontinuitätsprüfung

- Deterministische Offline-Regeln für Story-Bibel-, POV-, Verknüpfungs- und Timeline-Daten.
- Befunde mit Regelkennung, konkretem Quellenanker und Rücksprung in das Manuskript.
- Revisionsgebundener Nur-Lese-Diff für vorgeschlagene Textänderungen.
- Keine automatische Veränderung des kanonischen Manuskripts.

KI-basierte Kontinuitätshinweise sind geplant, aber nicht implementiert.

### Export, Snapshots und lokales Git

- Gemeinsame, streng validierte Manuskriptrepräsentation.
- Atomarer Export als Markdown, eigenständiges HTML, DOCX oder A4-PDF.
- Eigener Modus **Mit Szenenbildern** für Markdown, HTML, gewöhnliches DOCX und PDF: ausdrücklich
  ausgewählte direkt verknüpfte Bilder am Szenenende mit Reihenfolge, Alttext und optionaler
  Beschriftung. Jedes Paket enthält metadatenfreie PNG-Ableitungen und einen Herkunftsnachweis unter
  `exports/mit-bildern/<format>-<uuid>/`; frühere Pakete bleiben erhalten. Umfang und Grenzen:
  [`ILLUSTRATED_MANUSCRIPT.md`](docs/data-format/ILLUSTRATED_MANUSCRIPT.md).
- PDF mit vier eingebetteten Noto-Sans-Schnitten, NFC-/Glyphenprüfung und metrischem Umbruch. Beim
  Bildexport: sichtbare Bildbeschreibungen, weiße PNG-Nachweise und pixelgeprüfte Einbettung. Nicht
  unterstützte Zeichen oder überschrittene Layoutgrenzen führen zum Fehler.
- Direkter, projektgebundener Zugriff auf den lokalen Exportordner über die Exportansicht.
- Unbekannte Editorformatierungen werden abgelehnt statt stillschweigend verworfen.
- Deterministische portable Projektsnapshots im formal beschriebenen Format v3.
- Freigegebene Medien als inhaltsadressierte Dateien unter ihrem SHA-256.
- Kontrolliertes lokales Git für Initialisierung, Status, Diff und Commit.
- Deny-by-default-`.gitignore`: SQLite, Sicherungen, Schlüssel und temporäre Daten bleiben draußen.
- Streng begrenzter `.kraqel`-/ZIP-Import als stets neues Projekt mit neuer UUID.
- Nativer UTF-8-Import von `.txt`, `.md` und `.markdown` bis 2 MiB als neue Szene. TXT-Absätze,
  Markdown-Überschriften, Zitate, Listen und Codeblöcke werden in Editor-Dokument v1 überführt;
  unbekannte Syntax bleibt sichtbar. Pfad und Bytes bleiben in Rust.
- Begrenzter nativer DOCX-Import bis 8 MiB als neue Szene: Absätze, Überschriften, Fett/Kursiv und
  harte Umbrüche. Nicht unterstützte Inhalte werden abgelehnt; Schriftbild und Seitenlayout werden
  nicht übernommen. Vertrag und Grenzen stehen in
  [`docs/data-format/DOCX_IMPORT.md`](docs/data-format/DOCX_IMPORT.md). Ein strukturerhaltender
  KRAQEL-Manuskriptaustausch ist getrennt mit KQ-060/061 umgesetzt: eigener Export zum Wiederimport
  und Startseitenimport als atomare neue Projektkopie mit neuen Kennungen. Umfang und Grenzen stehen
  in [`docs/data-format/DOCX_ROUNDTRIP.md`](docs/data-format/DOCX_ROUNDTRIP.md).
- Native Auswahl externer Projektarchive ohne Weitergabe von Pfad oder Archivbytes an React. Ein
  abgebrochener Dialog verändert weder Projektliste noch Fehlermeldung.
- Nativer `.kraqel`-Export eines unmittelbar zuvor erzeugten, validierten Snapshot v3; Zielpfad und
  Archivbytes bleiben außerhalb von React.
- Zweistufig bestätigte Löschung lokaler Projekte auf der Startseite mit erneuter UUID-Prüfung in
  Rust. Löschen ist endgültig; Archive und Sicherungen sollten vorher bewusst angelegt werden.

### Optionale Text-KI

- Providerunabhängige Rust-Grenze und versionierte Anfrage-/Antwortverträge.
- Lokaler Ollama-Adapter mit Modellabfrage und gestreamten, verwerfbaren Entwürfen.
- Protokollunterstützung für OpenAI, Anthropic, Gemini und Mistral.
- Native Betriebssystem-Schlüsselspeicherung statt Klartext im Projekt.
- Einmalige, request- und revisionsgebundene Kontextfreigaben.
- Bereinigte Fehler über die IPC-Grenze; keine Schlüssel, lokalen Pfade oder internen Diagnosen in
  UI-Fehlermeldungen.

KRAQEL liefert weder lokale Modelle noch Cloudzugänge oder API-Schlüssel mit. Echte Anbieterläufe
und deren Kosten-, Aufbewahrungs- und Kontodialoge sind noch nicht abschließend abgenommen.

## Mitgeliefertes Beispielprojekt

Über **Abenteuer ausprobieren** erzeugt KRAQEL vollständig offline eine frei bearbeitbare Kopie von
**Die Stadt, die den Dienstag verkaufte**. Das Beispielprojekt demonstriert:

- einen ausgearbeiteten Szenenbaum,
- Story-Bibel-Einträge und Beziehungen,
- ein Plotboard,
- drei Timelines,
- visuelle Profile und Stilbezüge,
- eine Medienbibliothek mit 21 Illustrationen.

Jede Betätigung erzeugt ein neues Projekt mit eigener Kennung. Die eingebettete Vorlage bleibt
unverändert; es findet kein Download statt. Das reproduzierbar erzeugte Archiv liegt als
[`examples/die-stadt-die-den-dienstag-verkaufte.kraqel`](examples/die-stadt-die-den-dienstag-verkaufte.kraqel)
im Repository. Aufbau und Reproduktion erklärt [`examples/README.md`](examples/README.md); Herkunft,
Quellcommit und Aufbereitung dokumentiert [`examples/NOTICE.md`](examples/NOTICE.md).

Die Originalinhalte stehen unter **CC BY-SA 4.0**. Enthaltenes Daggerheart-SRD-Material unterliegt
der **Darrington Press Community Gaming License 2.0**. Diese Inhaltslizenzen sind von der GPL-Lizenz
des KRAQEL-Programmcodes zu unterscheiden.

## Was noch nicht fertig ist

KRAQEL 0.1.0 Alpha 7 ist ein Entwicklungsstand, keine verschämt als „Beta“ verkleidete
Fertigbehauptung. Insbesondere fehlen oder bleiben offen:

- externe Windows-Abnahme von SmartScreen, Erststart, Persistenz und Deinstallation,
- beliebiger DOCX-Import, freie Office-Strukturänderungen und vollständiger Projekt-Roundtrip,
- universelle Unicode-/Shaping-Abdeckung und getaggtes PDF/PDF/UA,
- reale End-to-End-Abnahme mit Ollama und den vier Cloudprovidern,
- KI-basierte Kontinuitätshinweise,
- produktive Bildgenerierung, Variantenvergleich und Kartenmodell,
- MSI, ARM64, Codesignierung und automatischer Updater,
- vollständige Linux-Produktabnahme,
- breitere Tests mit NVDA und weiteren assistiven Technologien.

Im Pflichtenheft erwähnt, aber derzeit weder installiert noch verwendet, sind außerdem Tailwind,
React Flow und dnd-kit. Verbindliche Details stehen in
[`docs/DEVELOPMENT_STATUS.md`](docs/DEVELOPMENT_STATUS.md).

## Architektur

```text
┌──────────────────────────────────────────────────────────────┐
│ React 19 · TypeScript 5 · Tiptap 3 · Vite 7                │
│ Oberfläche, Editor, lokale Status- und Freigabedialoge       │
└───────────────────────────┬──────────────────────────────────┘
                            │ versionierte Tauri-Commands
                            ▼
┌──────────────────────────────────────────────────────────────┐
│ Tauri 2 · Rust 2024                                         │
│ Validierung, Dienste, Berechtigungs- und Vertrauensgrenzen   │
└───────┬──────────────┬───────────────┬──────────────┬────────┘
        │              │               │              │
        ▼              ▼               ▼              ▼
     SQLite        Projektordner    lokales Git   optionale Provider
      / FTS5       / Assets/Backup   / Snapshot   / OS-Schlüsselspeicher
```

Die React-Oberfläche greift nicht direkt auf SQLite, Dateisystem, Git, Provider oder
Schlüsselspeicher zu. Privilegierte Operationen liegen hinter versionierten Tauri-Commands und
werden in Rust erneut validiert. TypeScript verbessert Bedienung und Entwicklungsfeedback, ist aber
keine Sicherheitsgrenze.

### Technologiestack

| Ebene      | Technologie                                 | Verantwortung                                                |
| ---------- | ------------------------------------------- | ------------------------------------------------------------ |
| Desktop    | Tauri 2, Rust 2024                          | Native Shell, IPC, Dateisystem- und Betriebssystemgrenzen    |
| Oberfläche | React 19, TypeScript 5, Vite 7              | Ansichten, Zustände, Interaktionen und Freigaben             |
| Editor     | Tiptap 3 / ProseMirror                      | Versioniertes Rich-Text-Dokument und Bearbeitung             |
| Persistenz | SQLite mit FTS5                             | Autoritativer lokaler Projektzustand, Suche und Migrationen  |
| Pakete     | pnpm 11 Workspaces                          | TypeScript-Monorepo und reproduzierbare Abhängigkeiten       |
| Rust       | Cargo Workspace                             | Fachdomäne, Storage, Git, Export, Assets, KI und Kontinuität |
| Tests      | Vitest, Rust-Testframework, Playwright, Axe | Einheiten, Verträge, Integration und Browser-E2E             |
| CI         | GitHub Actions                              | Windows- und Ubuntu-Qualitätsläufe                           |

Architekturentscheidungen werden als ADRs unter
[`docs/architecture/decisions`](docs/architecture/decisions) festgehalten. Das Bedrohungsmodell
steht in [`docs/architecture/threat-model.md`](docs/architecture/threat-model.md).

## Lokale Daten, Projektformat und Sicherungen

### SQLite als lokale Autorität

Jedes verwaltete Projekt besitzt eine lokale `kraqel.sqlite3`. Der interne Migrationsstand liegt
aktuell bei `PRAGMA user_version = 6`; die davon getrennte portable Projektschemaversion ist `1`.
Migrationen laufen nur vorwärts und atomar. Datenbanken aus unbekannten neueren Versionen werden
nicht verändert.

SQLite verwendet Fremdschlüssel, Gültigkeitsprüfungen, FTS5 und kontrollierte Transaktionen. Die
laufende Datenbank ist **kein Austauschformat** und gehört nicht in Git.

### Sicherung und Wiederherstellung

- Lokale Sicherungen verwenden die SQLite-Online-Backup-API.
- Sicherungen werden vor Veröffentlichung auf Integrität geprüft.
- Medien erhalten ein hash-verifiziertes `.assets`-Begleitverzeichnis.
- Wiederherstellung schreibt ausschließlich in ein neues Projektziel.
- Originalprojekt und Sicherungsquelle werden nicht überschrieben.

Backups sind Recovery-Artefakte. Für Austausch und Versionskontrolle dient der portable Snapshot.

### Szenenstände auf zwei Rechnern vergleichen

Im Desktop-Entwicklungsstand unter **Werkzeuge → Versionen → Szenenstände zwischen zwei Rechnern
vergleichen**:

1. Vor dem getrennten Weiterschreiben die letzte Speicherung abwarten und **Szenenbasis sichern**
   wählen. Die angezeigte SHA-256-Prüfsumme der gemeinsamen Basis getrennt aufbewahren.
2. Nach der Bearbeitung auf dem anderen Rechner dessen neuen Stand genauso sichern. Die Basisdatei
   `szenenbasis-<SHA-256>.json` in den Ordner `backups` des Zielprojekts kopieren. Dort muss auch
   die ursprüngliche Basisdatei liegen. Die beim Sichern angezeigte Prüfsumme unabhängig von der
   kopierten Datei abgleichen.
3. Am Ziel beide Prüfsummen eingeben und **Szenen lesend vergleichen** wählen. Als dritte Fassung
   dient der hier bereits gespeicherte Stand. Das Ergebnis unterscheidet neue, fehlende, einseitig
   geänderte, identisch geänderte und widersprüchliche Szenen.

Die Basisdatei enthält Format, Projektkennung sowie pro Szene deren Kennung und einen Hash. Dieser
erfasst Titel, Text, Formatierung, übergeordnetes Dokument und Position. Änderungen allein an
Revision oder Zeitstempeln zählen nicht als Textänderung. Medien, Plot und Story-Bibel werden nicht
als Teil des Szenentexts verglichen. Bei einer auf dem anderen Rechner entfernten Szene zeigt die
Übersicht vorhandene lokale Plotkarten, Bildprompt-Entwürfe und Verknüpfungen als mögliche
Löschfolgen an.

Eine neu vorbereitete Arbeitskopie enthält die passende Basisdatei aus derselben SQLite-Transaktion.
Für den Vergleich genügt es, diese Datei in den Zielordner `backups` zu kopieren und die bei der
Vorbereitung angezeigte Basisprüfsumme zu verwenden.

**Eine Auswahl als neue Arbeitskopie vorbereiten.** Für eine bereits auf beiden Rechnern vorhandene
Szene lassen sich Titel und formatierter Inhalt übernehmen, wenn nur der andere Rechner sie geändert
hat und sie an derselben Stelle im Manuskript steht. Dazu den vollständigen vorbereiteten
Quellordner `uebernahme-<UUID>` nach `backups` kopieren. Im Vergleich die gewünschten Szenen
ankreuzen, Ordnername und separat bestätigten SHA-256 des **Quellinventars** eingeben und die
Auswahl bestätigen. Im angezeigten neuen Ordner liegt der lokale Projektstand mit diesen Änderungen.
Die lokalen Medien und Verknüpfungen bleiben Bestandteil der Kopie.

Eine auf dem anderen Rechner gelöschte Szene bleibt lokal erhalten. Eine Löschung ist ausschließlich
über die bewusste lokale Projektbearbeitung möglich. Ändert sich der geprüfte lokale Szenenstand vor
dem Bestätigen, ist ein neuer Vergleich erforderlich. Das Ergebnis ist eine vorbereitete Kopie mit
derselben Projektkennung. Das aktive Projekt behält seine Kennung.

**Zwischen zwei bearbeiteten Fassungen wählen (Windows).** Wähle im Versionsdialog die betreffende
Konfliktszene. Gib den vorbereiteten Quellordner und die separat bestätigte Inventarprüfsumme ein.
Mit **Beide Texte im isolierten Win32-Fenster anzeigen** und der anschließenden nativen Bestätigung
öffnest du die Volltextansicht. Über **Lokal anzeigen** und **Extern anzeigen** wechselst du
zwischen den Fassungen. Schau auf den Fenstertitel, bevor du die angezeigte Fassung wählst. Haben
beide denselben sichtbaren Text und Titel, zeigt das Fenster zusätzlich die gespeicherte
Dokumentstruktur zum Formatvergleich an.

Schließen bricht die Wahl ab. Bei lokaler Wahl bleibt das Manuskript wie gespeichert. Bei externer
Wahl erzeugt KRAQEL nach erneuter Prüfung eine eigene Arbeitskopie mit der ausgewählten Szene.
Danach kannst du wie unten beschrieben deren bisherige Fassung sichern und die Auswahl im geöffneten
Projekt aktivieren. Ein zwischenzeitlich geänderter Stand verlangt einen neuen Vergleich. Beide
Ausgangsfassungen bleiben bis zur ausdrücklichen Aktivierung erhalten.

Die Volltextansicht ist auf zwei vorhandene Fassungen derselben Szene an derselben
Manuskriptposition begrenzt. Der native Kanal erlaubt höchstens 2 MiB für das gesamte Anzeigepaar
einschließlich Titel und gegebenenfalls Dokumentstruktur. Auch bei initialisiertem Git zeigt der
Versionsdialog nur Änderungszahlen und Dateipfade der gestagten Dateien. Der Versionsdialog erhält
Auswahlstatus und bei externer Wahl die Belege der vorbereiteten Kopie. Die installierte Alpha
benötigt für diese Funktion einen aktualisierten Windows-Build.

**Die Auswahl im geöffneten Projekt aktivieren.** Mit „Vorherige Fassungen sichern“ erlaubst du eine
lokale, unverschlüsselte Rücknahmedatei. Sie enthält Titel und Inhalt der ausgewählten bisherigen
Szenen und liegt unter `backups/szenenaktivierung-<SHA-256>.json`. Bewahre die angezeigte Prüfsumme
separat auf. Erst „Auswahl jetzt im Projekt aktivieren“ schreibt die bestätigten Szenen gemeinsam
ins geöffnete Projekt. Lokale Medien, Plotkarten und Verknüpfungen bleiben erhalten.

Nach einem Abbruch öffnest du im Versionsdialog „Aktivieren oder vorherige Szenen wiederherstellen“,
gibst die Prüfsumme ein und wiederholst die gewünschte Aktion. Eine bereits bestätigte Änderung
erhöht die Revision beim Wiederholen kein zweites Mal. Zur Rücknahme benötigt KRAQEL die lokale
Freigabe und die Rücknahmedatei. Hat sich der geprüfte Szenenbestand inzwischen geändert, verlangt
die Anwendung einen neuen Abgleich. Die Rücknahmedatei bleibt nach der Verwendung im
Sicherungsordner und kann frühere private Entwürfe enthalten.

Die Basisdatei ist ein Vergleichsbeleg. Eine Wiederherstellung des Manuskripts oder eine zeilenweise
Rekonstruktion früherer Texte ist daraus nicht möglich. Für die gemeinsame Herkunft ist die vor der
Trennung gesicherte Basis maßgeblich. Die Projektkennung allein belegt diese Herkunft nicht.

### Übernahme eines geöffneten Projekts vorbereiten

Im Entwicklungsstand unter **Werkzeuge → Versionen → Lokale Arbeitskopie → Übernahme vorbereiten**
wird der bereits gespeicherte Projektstand einschließlich bestätigter WAL-Änderungen übernommen.
Vorher die Speicherung der letzten Bearbeitung abwarten.

Unter Windows liegt das Ergebnis der regulären Desktop-App in
`%LOCALAPPDATA%\org.kraqel.desktop\projects\<Projektkennung>\backups\<angezeigter Ordnername>`. Der
Ordner enthält eine **unverschlüsselte** neue Datenbank mit den aktuellen Texten, Entwürfen,
Kennungen und Verknüpfungen, den verwendeten Bildern und Vorschaubildern sowie `uebernahme.json`.
Der Suchindex entsteht aus den aktuellen Dokumenten. Die Vorbereitung übernimmt ausschließlich diese
Arbeitsdaten. Jeder erfolgreiche Aufruf erzeugt einen eigenen Ordner.

Für den Transfer den gesamten Ordner mitnehmen und den angezeigten SHA-256 des Inventars getrennt
festhalten. Mit PowerShell lässt sich dieser Wert im Zielordner mit `Get-FileHash .\uebernahme.json`
vergleichen. Die Dateiprüfsummen im Inventar dienen dem Abgleich des Inhalts. Eine automatische
Freigabe oder ein Import dieses Formats im isolierten Starter steht noch aus.

Am Windows-Zielrechner lässt sich eine vorbereitete Arbeitskopie mit freier Projektkennung über die
Startseite empfangen.
[Eingangsordner und Bedienung](docs/WORKSTATION_HANDOFF.md#vorbereitete-arbeitskopie-erstmals-empfangen)

Für einzelne Story-Bibel-Einträge, Beziehungen, Dokumentverknüpfungen, Handlungsstränge, Plotkarten,
Zeitachsen und Timeline-Ereignisse samt Zuordnungen führt der Versionsdialog von der Kennungsauswahl
über die isolierte Fassungsansicht bis zur Aktivierung und Rücknahme. Für einzelne Bilder umfasst
die Wahl Metadaten, Original, Vorschaubild und Verknüpfungen.
[Einzelübernahme im Windows-Entwicklungsstand](docs/WORKSTATION_HANDOFF.md#einzelne-projekteinträge-übernehmen)

### Portabler Snapshot v3

Ein Snapshot enthält deterministisch sortierte JSON-Daten, UUID-basierte Markdown-Manuskripte,
Schema-Kopie und freigegebene Medien unter `assets/<sha256>.<endung>`. Zeitstempel ohne fachliche
Bedeutung werden nicht exportiert, damit zwei unveränderte Exporte byteidentisch bleiben können.

Das formale Schema und sämtliche Invarianten stehen unter [`docs/data-format`](docs/data-format).
Der Import kontrolliert unter anderem Archivgröße, Dateianzahl, Pfadsicherheit, Symlinks, doppelte
Einträge, JSON-Struktur, Querverweise, Manuskriptliste, Bilddekodierung und sämtliche Asset-Hashes,
bevor ein neues Projekt sichtbar wird.

## Datenschutz, KI und Sicherheit

KRAQEL verarbeitet besonders schützenswerte Inhalte: unveröffentlichte Manuskripte, Weltentwürfe,
Medien, Prompts, lokale Pfade, Projektmetadaten und gegebenenfalls Provider-Schlüssel. Daraus folgen
verbindliche Grenzen:

- Kernfunktionen müssen ohne Cloudkonto funktionieren.
- Es gibt keine eingebaute Telemetriepflicht.
- Providerzugriffe benötigen eine explizite, konkrete Kontextfreigabe.
- Schlüssel gehören in den nativen Betriebssystem-Schlüsselspeicher, nicht in Projektdateien.
- KI-Antworten bleiben verwerfbare Entwürfe, bis ein Mensch bewusst entscheidet.
- Exporte und Snapshots dürfen keine Schlüssel, absoluten Pfade oder unfreigegebenen temporären
  Daten enthalten.
- Fehler über die UI-Grenze werden bereinigt.

Sicherheitsprobleme bitte **nicht** in einem öffentlichen Issue veröffentlichen. Verwende
stattdessen die private GitHub-Funktion **Report a vulnerability**. Weitere Hinweise und der
Koordinationsrahmen stehen in [`SECURITY.md`](SECURITY.md).

## Barrierearmut

Der aktuelle Prüfstand umfasst:

- automatisierte Tastaturpfade und sichtbare Fokuszustände,
- Axe-Prüfungen des Kernablaufs auf schwerwiegende Befunde,
- semantische Namen und Statusansagen,
- Fehlerzustände, die nicht nur farblich vermittelt werden,
- einen Modus für reduzierte Bewegung,
- Bedienbarkeit bei 200 Prozent Zoom und schmalem Fenster,
- eine manuelle Kern-Hörprüfung mit Windows-Sprachausgabe in der echten Tauri-WebView,
- geprüfte Randfälle für fehlgeschlagenes Autosave und reduzierte Bewegung.

Diese Nachweise sind wichtig, aber keine universelle Barrierefreiheitszertifizierung. Weitere
assistive Technologien, größere Projekte und zusätzliche testende Personen müssen den Umfang noch
verbreitern. Details stehen unter [`docs/testing`](docs/testing).

## Aus dem Quellcode entwickeln

### Voraussetzungen

- Git
- Node.js 22 oder neuer
- pnpm 11; das Repository ist auf `pnpm@11.25.0` festgelegt
- Rust 1.90 oder neuer mit Cargo
- Tauri-Systemabhängigkeiten für das jeweilige Betriebssystem
- unter Windows die erforderliche MSVC-/WebView2-Toolchain
- unter Linux zusätzlich die Entwicklungsbibliotheken für Tauri, D-Bus und Secret Service

Die offizielle Primärplattform ist Windows. Linux wird in CI gebaut und getestet, ist als Produkt
aber noch nicht fachlich abgenommen.

### Repository holen und prüfen

```powershell
git clone https://github.com/kolkrabeofdoom/kraqel.git
cd kraqel
pnpm install --frozen-lockfile
pnpm check
```

### Browseroberfläche starten

```powershell
pnpm dev
```

Der Browsermodus eignet sich für schnelle UI-Entwicklung. Die E2E-Umgebung verwendet einen
testexklusiven lokalen Command-Adapter und ist kein Nachweis für Tauri, Rust oder echte
Dateisystemoperationen.

### Desktopanwendung starten

```powershell
pnpm desktop
```

Dieser Weg startet die React-Oberfläche in Tauri und verbindet sie mit den realen Rust-Diensten.

### Häufige Kommandos

```powershell
pnpm format                     # Prettier und rustfmt anwenden
pnpm format:check               # Formatierung nur prüfen
pnpm lint                       # ESLint und Clippy mit Warnungen als Fehler
pnpm typecheck                  # TypeScript-Projekte prüfen
pnpm test                       # TypeScript-/Vitest-Tests
pnpm test:e2e                   # Playwright-Browser-E2E
pnpm check                      # verbindliche Gesamtprüfung inkl. Rust-Tests
pnpm build                      # TypeScript-Pakete und Frontend bauen
cargo test --workspace          # Rust-Workspace testen
cargo build --workspace         # Rust-Workspace bauen
```

Vor der ersten lokalen Browser-E2E-Ausführung:

```powershell
pnpm --filter @kraqel/desktop exec playwright install chromium
```

Windows-spezifische Tauri-, Installer- und Releaseprüfungen sind in [`AGENTS.md`](AGENTS.md) sowie
[`docs/testing`](docs/testing) dokumentiert. Sie erzeugen teilweise große Artefakte und sollten nur
ausgeführt werden, wenn der Änderungsscope sie tatsächlich erfordert. Ein vollständiger Neubau als
spirituelles Ritual wärmt vor allem den Raum.

## Qualität und Tests

Die verbindliche Standardkette `pnpm check` umfasst:

1. Prettier und `cargo fmt --check`,
2. ESLint und Clippy mit `-D warnings`,
3. TypeScript-Typprüfung,
4. Vitest-/Pakettests,
5. Rust-Tests des gesamten Workspaces.

Zusätzlich existieren:

- getrennte Playwright-Browser-E2E-Abläufe einschließlich des begrenzten DOCX-Imports,
- Windows- und Ubuntu-CI,
- ein echter Windows-Tauri-Smoke-Test für Start, IPC, Projektanlage, Autosave, SQLite und
  Wiederöffnen,
- ein isolierter NSIS-Testinstaller mit Installation, Persistenz und Deinstallation,
- ein getrennter Releasepfad mit Manifest, SHA-256 und Rückdownloadprüfung,
- automatisierte Accessibility-Prüfungen und dokumentierte manuelle Hörprüfungen.

Die Browser-E2E prüfen die React-Abläufe mit einem Mock-Adapter. Native Dialoge, tatsächliche
Screenreader-Ausgabe, echte Exportdateien und Betriebssystemintegration benötigen getrennte
Nachweise. Aussagegrenzen gehören zur Testdokumentation – denn ein grüner Haken ist kein
metaphysischer Wahrheitsbeweis.

Auf der nativen Windows-Startseite des Entwicklungsstands erstellt **Projekt anlegen** ein lokales
Projekt mit Kapitel und erster Szene. Für bestehende Projekte führt **Manuskript öffnen** zur
Kapitelauswahl. In der Kapitelauswahl kannst du weitere Kapitel anlegen oder umbenennen. Öffne ein
Kapitel, um darin Szenen anzulegen oder umzubenennen. Über **Kopieren** kannst du eine Szene als
Variante im selben oder einem anderen Kapitel anlegen. Eine Kapitelkopie enthält alle zugehörigen
Szenen in der bisherigen Reihenfolge. Formatierungen und Drehbuchrollen bleiben erhalten. Über
**Exportieren** gibst du eine Szene, ein Kapitel oder das gesamte Manuskript lokal als Markdown,
HTML, DOCX oder PDF aus. Jeder Auftrag legt eine eigene Datei an. Für eine einzelne Drehbuchszene
verwendet PDF das A4-Drehbuchlayout. Beim Kapitel- und Manuskript-PDF erscheinen die
Gliederungstitel, Prosatexte und Drehbuchabsätze in Manuskriptreihenfolge. Für einen Auszug nur aus
Rollenabsätzen wählst du im Studio **Drehbuch als A4-PDF**. **Vorhandene Ausgaben** zeigt dir den
Speicherort auch nach einem Neustart. Mit **Nach oben** und **Nach unten** änderst du die
Reihenfolge. Mit **An Position** setzt du eine Szene oder ein Kapitel direkt auf den gewählten
Platz. **In Kapitel verschieben** hängt die ausgewählte Szene an das Ende eines anderen Kapitels.
Mit **Entf** in der Liste oder **Entfernen …** öffnest du eine Vorschau. Sie nennt das ausgewählte
Dokument, bei Kapiteln auch die enthaltenen Szenen sowie die betroffenen Verknüpfungen und
Zusatzdaten. **Abbrechen** ist vorausgewählt. In der Szenenliste kannst du direkt lesen oder
einfache Prosa bearbeiten und speichern. Über **Datei** und **Bearbeiten** sind die Aktionen des
geöffneten Szenenfensters auch per Menü erreichbar. Im Prosafenster siehst du Wortzahl und belegten
Speicherplatz bis zur Grenze von 64 KiB. **F11** wechselt in den Fokusmodus, **Esc** führt zurück.
**Strg+A** markiert im Szenenfeld den gesamten Text. **Strg+S** speichert die bearbeitete Szene auch
im Fokusmodus. Beim Lesen und Schreiben öffnet **Strg+F** die Suche in der aktuellen Szene und
übernimmt eine einzeilige Textauswahl als Suchbegriff. **F3** und **Umschalt+F3** springen zwischen
den Treffern. Über **Bearbeiten → Nur ganze Wörter** findet die Suche beispielsweise „Rat“ in „der
Rat“, während „Rathaus“ übersprungen wird. Schalte unter **Bearbeiten** zusätzlich
**Groß-/Kleinschreibung beachten** aus, um auch „RAT“ und „rat“ zu finden. Beide Einstellungen
gelten beim Ersetzen. Im Editor öffnet **Strg+H** das Ersetzen. Du kannst die markierte Fundstelle
ändern oder mit **Alle ersetzen** sämtliche Treffer der geöffneten Szene bearbeiten. Vor dem
Gesamtersatz zeigt der Editor die Trefferzahl. Einmal **Strg+Z** nimmt den gesamten Ersatz zurück.
Im Szenenfeld kannst du mehrere Bearbeitungsschritte mit **Strg+Z** zurücknehmen und mit **Strg+Y**
wiederholen. Neue Eingaben verwerfen die zuvor zurückgenommenen Schritte. Über **Datei** kannst du
für das geöffnete Editorfenster lokales Autosave einschalten. Nach 700 ms Schreibpause speichert es
einen gültigen geänderten Entwurf. Auch im Fokusmodus siehst du den Speicherstatus und die zuletzt
bestätigte Revision. Mit **Strg+S** speicherst und schließt du den Entwurf. Zum Weiterschreiben im
selben Fenster wählst du **Datei → Speichern und weiterschreiben** oder drückst im Szenenfeld
**Strg+Enter**. Bei ungespeicherten Änderungen bietet das Schließen **Speichern**, **Verwerfen** und
**Weiterschreiben** an. Nach einem Speicherfehler oder einer zwischenzeitlichen Änderung der
gespeicherten Szene bleibt der Entwurf im Editfenster offen. Bei einem Revisionskonflikt öffnet
**Fassungen vergleichen** den lokalen Entwurf und die aktuelle gespeicherte Prosa im isolierten
Fenster. Der Vergleich öffnet am ersten abweichenden Absatz. Mit **F7** und **Umschalt+F7** springst
du zwischen Unterschieden, mit **F6** wechselst du zwischen den Fassungen. Mit **Strg+G** gibst du
eine Absatznummer ein und springst mit **Enter** direkt dorthin. Du kannst mit dem gesamten Entwurf
oder der gesamten gespeicherten Fassung beginnen und anschließend einzelne Absatzquellen ändern. Im
Vergleich nehmen **Strg+Z** und **Strg+Y** die letzte Quellwahl zurück oder stellen sie wieder her.
Die Vorschau zeigt das vollständige Ergebnis und seine Größe in UTF-8-Bytes. Überschreitet die
Mischung 64 KiB, kannst du die Absatzwahl anpassen oder zurücknehmen. Formatierte Szenen lassen sich
schreibgeschützt lesen. **Im Studio öffnen** startet WebView2.
[Bedienung und Grenzen](docs/WORKSTATION_HANDOFF.md#ein-manuskript-nativ-lesen-und-bearbeiten)

Im Entwicklungszweig lassen sich Szenen ausdrücklich in Drehbuchszenen umwandeln. Sechs Absatzrollen
bleiben beim Speichern und Wiederöffnen erhalten. Unter **Export → Drehbuch als A4-PDF** wählst du
die zu druckenden Szenen einzeln aus. Die Druckausgabe enthält ihre Rollenabsätze in
Manuskriptreihenfolge. Für Prosa und Drehbuch mit Gliederungstiteln verwende den gewöhnlichen
Manuskript-PDF-Export. Das bebilderte Manuskriptpaket setzt reine Prosa voraus. Einen
unvollständigen Dialog kannst du als Entwurf speichern. Meldet der Druck „Dialog benötigt eine
Figur“, ergänze vor dem Dialog eine Figurenzeile oder korrigiere die Absatzrolle. Ein Fehler beim
Drucken erhält die vorherige Drehbuch-PDF. Ab dem ersten Speichern einer Drehbuchszene benötigt das
Projekt den neuen Desktop. Die öffentliche Alpha 7 verwendet für Prosa weiterhin Schema 6.
[Formatvertrag](docs/specifications/SCREENPLAY_FORMAT_CONTRACT_DRAFT.md) ·
[Prüfstand und Grenzen](docs/testing/F08_M3_ACCEPTANCE_MATRIX.md)

**Drehbuch in Office bearbeiten und wieder einlesen (Entwicklungszweig).** Wähle im Studio unter
**Export** den DOCX-Export zum Wiederimport. Enthält das Manuskript eine Drehbuchszene, schreibt
KRAQEL das gesamte Manuskript im Austauschprofil v2. Reine Prosa verwendet weiterhin v1. Bearbeite
in Office den Text innerhalb der vorhandenen Absätze und speichere als DOCX. Über
**Projektverwaltung öffnen** kommst du von der nativen Windows-Projektübersicht zur
Studio-Startseite. Dort öffnest du die Datei unter **KRAQEL-Manuskript aus DOCX → Manuskript-DOCX
auswählen** als neues lokales Projekt. Dadurch kannst du die überarbeitete Fassung neben dem
Original prüfen. Auch leere Rollenabsätze und unfertige Dialoge bleiben als Entwürfe erhalten. Für
Medien, Story-Bibel und weitere Projektdaten verwende das Projektarchiv.
[Austauschprofil und Grenzen](docs/data-format/DOCX_ROUNDTRIP_V2.md)

## Repositorystruktur

| Pfad                         | Verantwortung                                                |
| ---------------------------- | ------------------------------------------------------------ |
| `apps/desktop/`              | React-Oberfläche, Editor, IPC-Client und Browser-E2E         |
| `apps/desktop/src-tauri/`    | Tauri-Konfiguration, Capabilities und native Command-Handler |
| `packages/domain/`           | TypeScript-Domänentypen, UUIDs und Schema-Validierung        |
| `packages/editor/`           | Editorvertrag, Dokumentbaum und Autosave-Hilfen              |
| `packages/ui/`               | Geteilte UI-Bausteine; aktuell noch sehr klein               |
| `packages/ai-contracts/`     | Provider-, Stream-, Capability- und Freigabeverträge         |
| `packages/visual-contracts/` | Medien-, Profil-, Stil- und Promptverträge                   |
| `crates/domain/`             | Rust-Domäne und versionierte Command-Verträge                |
| `crates/storage/`            | SQLite, Migrationen, Projektlebenszyklus und Repositories    |
| `crates/git-service/`        | Snapshots, Archivimport und kontrollierte Git-Operationen    |
| `crates/export/`             | Exportvalidierung, Zwischenmodell und Dateiausgabe           |
| `crates/ai-service/`         | Textprovider, Schlüsselgrenze und Bild-Capability-Registry   |
| `crates/continuity/`         | Offline-Kontinuitätsregeln und Vorschlags-Diff               |
| `crates/asset-service/`      | Bildimport, Hashes, Pfadsicherheit und Vorschaubilder        |
| `docs/architecture/`         | Architekturübersicht, ADRs und Bedrohungsmodell              |
| `docs/data-format/`          | Offenes Snapshot-, Daten- und Exportformat                   |
| `docs/release/`              | Reproduzierbarer Releasebau und Veröffentlichungsablauf      |
| `docs/specifications/`       | Technisches Pflichtenheft und Abnahmekriterien               |
| `docs/testing/`              | Testverfahren, Aussagegrenzen und manuelle Abnahmen          |
| `examples/`                  | Frei lizenzierte, reproduzierbare Beispielvorlage            |
| `scripts/`                   | Build-, Smoke-, Import- und Releasewerkzeuge                 |

## Projektstand und Roadmap

| Stufe    | Ziel                                         | Verifizierter Stand                                                                                        |
| -------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| M0       | Monorepo, Tauri, Datenbank, CI               | Technisches Fundament umgesetzt                                                                            |
| M1       | Editor, Szenenbaum, Autosave, Backup         | Technischer Mindestumfang mit Browser- und Windows-Smoke-Tests umgesetzt                                   |
| M2       | Story-Bibel, Plotboard, Timeline             | Technischer Mindestumfang mit getrennten E2E-Abläufen umgesetzt                                            |
| M3       | Git, Import/Export, Medien, visuelle Profile | Teilweise umgesetzt; Snapshot-, Text- und DOCX-Szenenimport sowie begrenzter Manuskriptroundtrip vorhanden |
| M4       | Text-KI, Kontinuität, Prompt-Entwürfe        | Technischer 0.1-Umfang weitgehend vorhanden; reale Providerabnahme und Bildausführung fehlen               |
| M5       | Windows-Release 0.1                          | Alpha 7 veröffentlicht; unabhängige Windows-Abnahme noch offen                                             |
| M6 / 0.2 | Bildgenerierung, Varianten, Karten           | Nicht begonnen und ausdrücklich außerhalb von 0.1                                                          |

Die maßgebliche, faktenbasierte Übergabe steht in
[`docs/DEVELOPMENT_STATUS.md`](docs/DEVELOPMENT_STATUS.md). Die Arbeitsreihenfolge führt
[`ROADMAP.md`](ROADMAP.md). Fachliche Anforderungen stammen aus dem technischen Pflichtenheft unter
[`docs/specifications`](docs/specifications). Der sichere Wechsel auf einen anderen
Entwicklungsrechner und der getrennte Transport lokaler Schreibprojekte stehen in
[`docs/WORKSTATION_HANDOFF.md`](docs/WORKSTATION_HANDOFF.md).

## Mitwirken

Beiträge sind willkommen. Ein guter Einstieg:

1. [`CONTRIBUTING.md`](CONTRIBUTING.md) und [`AGENTS.md`](AGENTS.md) lesen.
2. Ein vorhandenes Issue wählen oder vor größeren Änderungen einen Vorschlag eröffnen.
3. Einen kleinen Branch von `main` anlegen.
4. Verhalten und Risiken mit passenden Tests belegen.
5. Dokumentation und Entwicklungsstatus faktenbasiert aktualisieren.
6. Einen Pull Request mit Problem, Lösung, Risiken und Prüfnachweisen eröffnen.

Neue Netzwerkzugriffe, Datenformate oder Vertrauensgrenzen benötigen eine dokumentierte
Architekturentscheidung. Diskussionen sollen solidarisch, inklusiv und sachlich bleiben. Kritik gilt
Code und Entscheidungen, nie Menschen. Software ist kompliziert genug; wir müssen einander nicht
auch noch kompliziert machen.

## Lizenz und Inhalte

Der KRAQEL-Programmcode steht unter der
**[GNU General Public License, Version 3 oder später](LICENSE)** (`GPL-3.0-or-later`). Du darfst ihn
verwenden, untersuchen, verändern und unter den Bedingungen dieser Lizenz weitergeben.

Beispielinhalte und Drittmaterial können abweichenden, jeweils dokumentierten Lizenzen unterliegen.
Maßgeblich sind die Hinweise in [`examples/NOTICE.md`](examples/NOTICE.md) und in den betreffenden
Quelldateien.

KRAQEL ist ein unabhängiges Freie-Software-Projekt. Genannte Marken, Anbieter und Plattformen
gehören ihren jeweiligen Rechteinhaber*innen. Der Kolkrabe hingegen gehört nach eigener Auskunft
niemandem, hat aber überraschend präzise Vorstellungen von Commit-Nachrichten.
