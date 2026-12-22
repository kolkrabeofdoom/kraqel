# KQ-032 bis KQ-034: Tastatur- und Accessibility-Prüfmatrix

Stand: 27. November 2026

Fortschreibung vom 15. November 2026: [KQ-068](native-m3-coverage.md) ergänzt benannte
Medien-Linkwähler/-artikel, Erfolgs-Liveregionen und Fehleralarme für Medien/visuelle Profile. Der
Nutzer bestätigt zunächst „Sprachausgabe funktioniert bestens“ und anschließend die konkret
angefragten Profil-/Stilerfolge und Bildersatz-/Profilfehler mit „alles gut“. Die bestätigten
GUI-Löschungen und ihr Prozessneustart sind durchgeführt. Danach sind Bildcheckbox, Alttext,
Bildunterschrift und alle vier bebilderten Exporte per Tastatur mit sichtbarem Fokus geprüft. Die
abschließende konkrete Frage zu Löschmeldungen, Export-Bedienelementen und Erfolgen beantwortet der
Nutzer mit „Ja passt, alles gut“; die gezeigte native Hörprobe ist bestanden. Keine pauschale
assistive F08-, Dokument- oder WCAG-Konformität. Die folgende KQ-033-/KQ-034-Matrix bleibt ein
historischer Beleg.

Diese Matrix trennt automatisiert belegte Browserprüfungen von einer echten Hörprüfung mit
assistiver Technik. Axe und der Browser-Accessibility-Tree finden viele strukturelle Fehler, hören
aber keine Ausgabe. Ein grüner Roboter ist noch keine zuhörende Testperson.

## Löschentscheidungen im Studio

Die vorhandenen Edge-Bedienläufe vom 30. November 2026 verwenden synthetische Projekte und den
lokalen E2E-Adapter. Die Bestätigung lässt sich mit Escape oder „Abbrechen“ zurücknehmen. Wer die
Schaltflächengruppe verlässt, muss die Löschung beim nächsten Aufruf erneut einleiten.

| Entferntes Ziel  | Fokus nach bestätigter Löschung  | Bedienlauf                                                           |
| ---------------- | -------------------------------- | -------------------------------------------------------------------- |
| Lokales Projekt  | Überschrift „Projekte“           | [Projektübersicht](../../apps/desktop/e2e/project-lifecycle.spec.ts) |
| Bild             | Überschrift „Medienbibliothek“   | [Medienbibliothek](../../apps/desktop/e2e/media-library.spec.ts)     |
| Visuelles Profil | Auswahl des Story-Bibel-Eintrags | [Profile](../../apps/desktop/e2e/visual-profiles.spec.ts)            |
| Stilvorlage      | Namensfeld der Stilvorlage       | [Stilvorlagen](../../apps/desktop/e2e/visual-profiles.spec.ts)       |

### Manuskript, Planung und Bildprompt-Entwürfe

Die folgenden sieben vorhandenen Edge-Bedienläufe wurden mit synthetischen Daten und lokalem
E2E-Adapter geprüft.

- [Manuskriptgliederung](../../apps/desktop/e2e/m1-editor.spec.ts): Beim Einleiten oder Abbrechen
  einer Löschung bleibt die geöffnete Szene sichtbar. Erst die Bestätigung löst die Speicherprüfung
  für eine betroffene aktive Szene aus. Ein Revisionskonflikt erhält den lokalen Entwurf. Nach
  erfolgreicher Kapitel- oder Szenenlöschung ist die Gliederung per Tastatur erreichbar.
- [Story-Bibel](../../apps/desktop/e2e/story-bible.spec.ts): Bei einer Dublette nennt die
  Bestätigung Quelle und Ziel. Abbrechen erhält beide Einträge. Nach Übernahme sind Eigenschaften,
  Beziehungen und Rückverweise am verbleibenden Eintrag geprüft. Nach Entfernen einer Beziehung
  erhält deren Abschnitt den Fokus, nach Eintragslöschung die Suche.
- [Plotboard](../../apps/desktop/e2e/plotboard.spec.ts) und
  [Zeitebenen](../../apps/desktop/e2e/timelines.spec.ts): Handlungsstränge, einzelne Ereignisse und
  ganze Zeitebenen erfordern eine Bestätigung. Bei der Zeitebene nennt der zweite Schritt die
  mitgelöschten Ereignisse.
- [Bildprompt-Entwürfe](../../apps/desktop/e2e/prompt-builder.spec.ts): Ein Zielwechsel hebt eine
  vorgemerkte Löschung auf. Nach bestätigter Löschung bleibt ein anderer geöffneter Entwurf
  erhalten.

## Fokus bei Rollenwahl, Import und Export

Die Bedienläufe vom 27. November 2026 verwenden synthetische Projekte und den lokalen
E2E-Command-Adapter. Dateiauswahl, Abbruch und Dienstfehler kommen aus diesem Adapter.

- **Drehbuchrollen.** `Enter` auf „In Drehbuch umwandeln …“ fokussiert die Überschrift
  „Zuordnungsvorschau“. Mit `Tab` ist die Rolle für Absatz 1 erreichbar. Nach einer Auswahl bringt
  „Abbrechen“ den Fokus zum Auslöser zurück. Der Szenentext behält seine ursprünglichen Absätze ohne
  Rollenzuordnung. [Bedienlauf](../../apps/desktop/e2e/m1-editor.spec.ts)
- **DOCX-Austausch.** Nach Abbruch oder Fehler bleibt „Manuskript-DOCX auswählen“ fokussiert. Der
  Fehlerhinweis erklärt die Wiederherstellung über eine frische Austauschkopie. Nach dem Export per
  `Enter` bleibt „DOCX zum Wiederimport erzeugen“ fokussiert und der Status nennt die erzeugte
  Datei. [Bedienlauf](../../apps/desktop/e2e/docx-roundtrip.spec.ts)
- **Bildexport.** Enthält der Alternativtext nur Leerzeichen, beschreibt der zugängliche Feldhinweis
  die Eingabegrenze und die Ausgabe bleibt gesperrt. Nach der Korrektur lässt sich das ausgewählte
  Bild exportieren. [Bedienlauf](../../apps/desktop/e2e/illustrated-export.spec.ts)

## Automatisiert verifiziert

| Bereich            | Prüfung                                                                                                                                   | Ergebnis  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Projektübersicht   | Projektname und Projektanlage ausschließlich mit `Tab`, Texteingabe und `Enter`; sichtbarer Fokusindikator                                | Bestanden |
| Bereichsnavigation | Manuskript und Story-Bibel per `Tab` und `Enter`; aktive Ansicht über `aria-current="page"`                                               | Bestanden |
| Editor             | Editor per Tastatur fokussieren, Text eingeben und markieren                                                                              | Bestanden |
| Werkzeugleiste     | Fett und Fokusmodus per Tastatur schalten; Zustand über reaktiv aktualisiertes `aria-pressed`                                             | Bestanden |
| Autosave           | Speicherzustand als gezielter höflicher Live-Status statt Live-Bereich über den gesamten Editor                                           | Bestanden |
| Story-Bibel        | Suche per Tastatur erreichen; sichtbarer Fokusindikator                                                                                   | Bestanden |
| Projektübersicht   | Axe: keine als `serious` oder `critical` bewerteten Verstöße                                                                              | Bestanden |
| Manuskript         | Axe: keine als `serious` oder `critical` bewerteten Verstöße                                                                              | Bestanden |
| Story-Bibel        | Axe: keine als `serious` oder `critical` bewerteten Verstöße                                                                              | Bestanden |
| Autosave-Fehler    | Einmaliger kontrollierter Fehler bleibt ungespeichert, wird als Live-Status gemeldet und nach weiterer Bearbeitung erfolgreich nachgeholt | Bestanden |
| Bewegung           | Emuliertes `prefers-reduced-motion: reduce`; Tastatur-Kernablauf ohne wirksame Animationen oder Übergänge                                 | Bestanden |

Der Lauf erfolgt gegen den lokalen E2E-Command-Adapter in Chromium:

```powershell
pnpm --filter @kraqel/desktop exec playwright test e2e/accessibility.spec.ts
```

KQ-032 korrigierte dabei den unzureichenden Kontrast des Story-Bibel-Ergebniszählers und die nicht
reaktiv aktualisierten `aria-pressed`-Zustände der Editorformatierung. KQ-034 ergänzt den einmaligen
testseitigen Speicherfehler und eine reduzierte Bewegungsumgebung. Der Fehlerhaken liegt nur im
E2E-Command-Mock und ist in keinem Produktionspfad erreichbar.

## Manuell verifiziert

Am 11. November 2026 wurde die isolierte Tauri-Anwendung auf dem Windows-Entwicklungsrechner mit der
Windows-Sprachausgabe und einer hörenden Testperson geprüft. NVDA war nicht installiert.

| Bereich            | Manuelle Prüfung                                                                                                                                 | Ergebnis  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Projektübersicht   | Projektname und Projektanlage per Tastatur; verständliche Namen und sichtbarer Fokus                                                             | Bestanden |
| Bereichsnavigation | Projektbereiche per Tastatur; verständliche Ansagen und sichtbarer Fokus                                                                         | Bestanden |
| Manuskript         | Dokumentbaum, Szenenaktionen, Werkzeugleiste und Editorbezeichnung                                                                               | Bestanden |
| Formatierung       | Fett und Fokusmodus per Tastatur; gedrückte Zustände hörbar                                                                                      | Bestanden |
| Autosave           | `Ungespeichert`, `Speichert …` und `Gespeichert` ohne störende Doppelansage                                                                      | Bestanden |
| Story-Bibel        | Suche, Artfilter, Ergebnisanzahl, Formularfelder und Eintragsanlage                                                                              | Bestanden |
| Beziehungen        | Ausgehende und eingehende Richtung sowie Szenen-Rückverweis textlich verständlich                                                                | Bestanden |
| Werkzeugansichten  | Plotboard, Timelines, Versionen, Medien, visuelle Profile, Kontinuität, Bildprompts, Export und KI-Entwurf stichprobenartig geprüft              | Bestanden |
| Vergrößerung       | Kernansichten bei 200 Prozent Zoom und schmalem Tauri-Fenster per Tastatur erreichbar                                                            | Bestanden |
| Autosave-Fehler    | Einmaliger kontrollierter Fehler in der isolierten Accessibility-Testvariante; Fehlermeldung hörbar, Text erhalten, Folgespeicherung erfolgreich | Bestanden |
| Bewegung           | Kernansichten mit deaktivierten Windows-Animationseffekten; Fokus, Tastatur und Sprachausgabe bleiben verständlich                               | Bestanden |

Die Testperson meldete für diesen Umfang keine fehlenden, doppelten oder unverständlichen Ansagen
und keine Tastaturfalle. Die Prüfung verwendete ausschließlich künstliche Testdaten.

## Wiederholbare Windows-Randfallprüfung

Die ausschließlich für manuelle Entwicklungstests bestimmte Tauri-Variante startet mit separater
Kennung, temporärem Datenpfad, dem lokalen E2E-Command-Mock und genau einem vorbereiteten
Speicherfehler:

```powershell
pnpm test:accessibility:manual:windows
```

Sie heißt **KRAQEL Accessibility Test**, erzeugt kein Bundle und darf nicht veröffentlicht werden.
Der erste Autosave schlägt kontrolliert fehl; eine weitere Texteingabe löst den erfolgreichen
Wiederholungsversuch aus. Für die Bewegungsprüfung wird die Windows-Option **Animationseffekte** nur
vorübergehend deaktiviert und anschließend auf ihren ursprünglichen Zustand zurückgestellt.

## Aussagegrenzen

Die bestandene Kern- und Randfallprüfung ist belastbare 0.1-Evidenz, aber keine vollständige
Accessibility- oder Releasezertifizierung. Insbesondere ersetzt sie keine Prüfung mit NVDA, weiteren
Windows-Versionen, mehreren Testpersonen oder einer formalen WCAG-Konformitätsbewertung.
