import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});

test("Drehbuchrollen bleiben nach Autosave und Wiederöffnen über die Tastatur bearbeitbar", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Drehbuchprobe");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  const editor = page.getByRole("textbox", { name: "Text von Szene 1" });
  await editor.fill("Am frühen Abend");
  await editor.press("Control+End");
  await editor.press("Shift+Enter");
  await editor.press("Control+b");
  await editor.press("Control+i");
  await page.keyboard.insertText("Am Hafen");
  const firstBlock = editor.locator("p").first();
  await expect(firstBlock.locator("strong em, em strong")).toHaveText("Am Hafen");
  await expect(firstBlock.locator("br")).toHaveCount(1);
  const opening = await firstBlock.innerHTML();
  const toScript = page.getByRole("button", { name: "In Drehbuch umwandeln …" });
  const firstRole = page.getByLabel("Rolle für Absatz 1");
  await toScript.press("Enter");
  await expect(page.getByRole("heading", { name: "Zuordnungsvorschau" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(firstRole).toBeFocused();
  await firstRole.selectOption("dialogue");
  await page
    .getByRole("region", { name: "Zuordnungsvorschau" })
    .getByRole("button", { name: "Abbrechen" })
    .press("Enter");
  await expect(toScript).toBeFocused();
  await expect(editor.locator("[data-kraqel-role]")).toHaveCount(0);
  await toScript.click();
  await expect(firstRole).toHaveValue("sceneHeading");
  await page.getByRole("button", { name: "Umwandlung bestätigen" }).click();
  await expect(firstBlock).toHaveAttribute("data-kraqel-role", "sceneHeading");
  expect(await firstBlock.innerHTML()).toBe(opening);
  await editor.press("Control+End");
  const roles = [
    ["action", "Es klopft."],
    ["character", "Sam"],
    ["parenthetical", "(leise)"],
    ["dialogue", "Wer ist da?"],
    ["transition", "Schwarzblende"],
  ] as const;
  for (const [role, text] of roles) {
    await page.keyboard.press("Enter");
    await page.getByRole("combobox", { name: "Absatzrolle", exact: true }).selectOption(role);
    await page.getByRole("button", { name: "Rolle anwenden" }).press("Enter");
    await expect(editor).toBeFocused();
    await page.keyboard.insertText(text);
  }
  await page.getByRole("button", { name: "Projektübersicht" }).click();
  await page.getByRole("button", { name: /Drehbuchprobe.*Öffnen/u }).click();
  for (const [role, text] of roles)
    await expect(editor.locator(`[data-kraqel-role="${role}"]`)).toHaveText(text);
  await editor.press("Control+a");
  const multi = page.getByRole("combobox", { name: "Absatzrolle", exact: true });
  await expect(multi).toHaveValue("");
  await multi.selectOption("action");
  await page.getByRole("button", { name: "Rolle anwenden" }).press("Enter");
  await expect(editor.locator("[data-kraqel-role=action]")).toHaveCount(6);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(editor.locator("[data-kraqel-role=dialogue]")).toHaveText("Wer ist da?");
  await page.getByRole("button", { name: "Wiederholen" }).click();
  await expect(editor.locator("[data-kraqel-role=action]")).toHaveCount(6);
  expect(await firstBlock.innerHTML()).toBe(opening);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await page.getByRole("button", { name: "In Prosa umwandeln …" }).click();
  await page.getByRole("button", { name: "Umwandlung bestätigen" }).click();
  await expect(editor.locator("[data-kraqel-role]")).toHaveCount(0);
  expect(await firstBlock.innerHTML()).toBe(opening);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(editor.locator("[data-kraqel-role]")).toHaveCount(6);
  const outline = page.locator(".tree-chapter").filter({ hasText: "Kapitel 1" });
  await outline.getByRole("button", { name: "Neue Szene in Kapitel 1" }).click();
  await expect(page.getByRole("textbox", { name: "Text von Szene 2" })).toBeVisible();
  await outline.getByRole("button", { name: "Szene 1", exact: true }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const print = page.getByRole("button", { name: "Drehbuch-PDF erzeugen" });
  await expect(print).toBeDisabled();
  const scenes = page.getByRole("group", { name: "Drehbuchszenen auswählen" });
  const chapter = scenes.getByRole("checkbox", { name: "Alle Szenen dieses Kapitels" });
  const scene = scenes.getByRole("checkbox", { name: "Szene 1", exact: true });
  const prose = scenes.getByRole("checkbox", { name: "Szene 2", exact: true });
  await chapter.press("Space");
  await expect(scene).toBeChecked();
  await expect(prose).toBeChecked();
  await chapter.press("Space");
  await expect(print).toBeDisabled();
  await scene.press("Space");
  await expect(chapter).toBeChecked({ indeterminate: true });
  await expect(prose).not.toBeChecked();
  await print.click();
  await expect(page.getByRole("status")).toContainText("drehbuch.pdf");

  // Both editor sessions open the same stored revision before either begins its edit.
  await page.getByRole("button", { name: "Manuskript", exact: true }).click();
  await expect(editor.locator("[data-kraqel-role=transition]")).toHaveText("Schwarzblende");
  const other = await page.context().newPage();
  await other.goto("/");
  const reopen = other.getByRole("button", { name: /Drehbuchprobe.*Öffnen/u });
  await reopen.click();
  const otherEditor = other.getByRole("textbox", { name: "Text von Szene 1" });
  const storedText = "Schwarzblende am Hafen.";
  await otherEditor.press("Control+End");
  const otherRole = other.getByRole("combobox", { name: "Absatzrolle", exact: true });
  await expect(otherRole).toHaveValue("transition");
  await otherRole.selectOption("action");
  await other.getByRole("button", { name: "Rolle anwenden" }).click();
  await otherEditor.press("Control+End");
  await other.keyboard.insertText(" am Hafen.");
  await expect(other.getByText("Gespeichert", { exact: true })).toBeVisible();

  await editor.press("Control+End");
  await page.keyboard.insertText(" im Archiv.");
  await expect(page.getByText("Speichern fehlgeschlagen", { exact: true })).toBeVisible();
  await expect(editor.locator("[data-kraqel-role=transition]")).toHaveText(
    "Schwarzblende im Archiv.",
  );
  await expect(page.getByText(/Die gespeicherte Szene hat eine andere Revision/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Speichern erneut versuchen" })).toHaveCount(0);
  const activeScene = page.locator('.scene-row[aria-selected="true"]');
  await activeScene.getByRole("button", { name: "Löschen", exact: true }).press("Enter");
  await activeScene.getByRole("button", { name: "Löschen bestätigen", exact: true }).press("Enter");
  await expect(page.getByRole("alert")).toContainText("Der Entwurf bleibt im Editor geöffnet");
  await expect(editor.locator("[data-kraqel-role=transition]")).toHaveText(
    "Schwarzblende im Archiv.",
  );
  await page.getByRole("button", { name: "Manuskriptbaum aktualisieren" }).click();
  await page.getByRole("button", { name: "Szene schließen und Baum aktualisieren" }).click();
  await expect(editor.locator("[data-kraqel-role=transition]")).toHaveText(
    "Schwarzblende im Archiv.",
  );
  const saveCopy = page.getByRole("button", { name: "Entwurf als eigene Szene speichern" });
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-fail-draft-copy", "1"));
  await saveCopy.press("Enter");
  await expect(
    page.getByText(/Die Sicherung als eigene Szene konnte nicht bestätigt werden/),
  ).toBeVisible();
  await expect(editor.locator("[data-kraqel-role=transition]")).toHaveText(
    "Schwarzblende im Archiv.",
  );
  const retryCopy = page.getByRole("button", { name: "Sicherung erneut bestätigen" });
  await retryCopy.press("Enter");
  const retrySave = page.getByRole("button", {
    name: "Speichern mit derselben Kennung erneut versuchen",
  });
  await expect(retrySave).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-lose-draft-copy-response", "1"));
  await retrySave.press("Enter");
  await expect(editor.locator("[data-kraqel-role=transition]")).toHaveText(
    "Schwarzblende im Archiv.",
  );
  await other.getByRole("button", { name: "Projektübersicht" }).click();
  await reopen.click();
  const copies = other.locator(".scene-button").filter({ hasText: "Entwurf" });
  await expect(copies).toHaveCount(1);
  await retryCopy.press("Enter");
  const copyEditor = page.getByRole("textbox", { name: /Text von .*Entwurf/ });
  await expect(copyEditor.locator("[data-kraqel-role=transition]")).toHaveText(
    "Schwarzblende im Archiv.",
  );
  await copyEditor.press("Control+End");
  await page.keyboard.insertText(" Ende.");
  await page.getByRole("button", { name: "Projektübersicht" }).click();
  await other.getByRole("button", { name: "Projektübersicht" }).click();
  await reopen.click();
  await expect(otherEditor.locator("[data-kraqel-role=action]").last()).toHaveText(storedText);
  await expect(otherEditor.locator("[data-kraqel-role=transition]")).toHaveCount(0);
  await expect(copies).toHaveCount(1);
  await copies.click();
  await expect(
    other
      .getByRole("textbox", { name: /Text von .*Entwurf/ })
      .locator("[data-kraqel-role=transition]"),
  ).toHaveText("Schwarzblende im Archiv. Ende.");
});

test("Eine inzwischen bearbeitete Konfliktkopie bleibt bei der ausdrücklichen Zusatzkopie erhalten", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Zwei Kolkraben");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  const editor = page.getByRole("textbox", { name: "Text von Szene 1", exact: true });
  await expect(editor).toBeVisible();
  const other = await page.context().newPage();
  await other.goto("/");
  const reopen = other.getByRole("button", { name: /Zwei Kolkraben.*Öffnen/u });
  await reopen.click();
  const original = other.getByRole("textbox", { name: "Text von Szene 1", exact: true });
  await original.fill("Die gespeicherte Fassung.");
  await other.getByRole("button", { name: "Projektübersicht" }).click();

  await editor.fill("Mein lokaler Entwurf.");
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-lose-draft-copy-response", "1"));
  await page.getByRole("button", { name: "Entwurf als eigene Szene speichern" }).click();
  await expect(
    page.getByText(/Die Sicherung als eigene Szene konnte nicht bestätigt werden/),
  ).toBeVisible();
  await reopen.click();
  await other.getByRole("button", { name: "Szene 1 (Entwurf)", exact: true }).click();
  const firstCopy = other.getByRole("textbox", { name: "Text von Szene 1 (Entwurf)", exact: true });
  await firstCopy.fill("In der zweiten Sitzung fortgeschrieben.");
  await other.getByRole("button", { name: "Projektübersicht" }).click();

  await page.getByRole("button", { name: "Sicherung erneut bestätigen" }).click();
  await page
    .getByRole("button", { name: "Speichern mit derselben Kennung erneut versuchen" })
    .click();
  const propose = page.getByRole("button", { name: "Weitere Kopie anlegen …" });
  await propose.click();
  const confirm = page.getByRole("button", { name: "Zusätzliche Szene jetzt anlegen" });
  await page.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(editor).toHaveText("Mein lokaler Entwurf.");
  await reopen.click();
  await expect(original).toHaveText("Die gespeicherte Fassung.");
  await expect(other.locator(".scene-button")).toHaveCount(2);
  await other.getByRole("button", { name: "Szene 1 (Entwurf)", exact: true }).click();
  await expect(firstCopy).toHaveText("In der zweiten Sitzung fortgeschrieben.");

  await propose.click();
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-fail-outline", "1"));
  await confirm.click();
  const newCopy = page.getByRole("textbox", { name: "Text von Szene 1 (Entwurf 2)", exact: true });
  await expect(newCopy).toHaveText("Mein lokaler Entwurf.");
  const retryTree = page.getByRole("button", { name: "Manuskriptbaum erneut laden" });
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-hold-outline", "1"));
  await retryTree.click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-outline")))
    .toBe("ready");
  const continuedText = "Im neuen Entwurf weitergeschrieben.";
  await newCopy.fill(continuedText);
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    sessionStorage.removeItem("kraqel-e2e-hold-outline");
    window.dispatchEvent(new Event("kraqel-e2e-release-outline"));
  });
  await expect(page.locator(".scene-button")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Szene 1 (Entwurf)", exact: true })).toBeVisible();
  await expect(newCopy).toHaveText(continuedText);
  await other.getByRole("button", { name: "Projektübersicht" }).click();
  await reopen.click();
  await expect(other.locator(".scene-button")).toHaveCount(3);
  await other.getByRole("button", { name: "Szene 1 (Entwurf)", exact: true }).click();
  await expect(firstCopy).toHaveText("In der zweiten Sitzung fortgeschrieben.");
  await other.getByRole("button", { name: "Szene 1 (Entwurf 2)", exact: true }).click();
  await expect(
    other.getByRole("textbox", { name: "Text von Szene 1 (Entwurf 2)", exact: true }),
  ).toHaveText(continuedText);
});

test("Manuelle Baumaktualisierung erhält Titelentwürfe und lädt eine extern geänderte Szene", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Gemeinsamer Manuskriptbaum");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  const editor = page.getByRole("textbox", { name: "Text von Szene 1", exact: true });
  const localText = "Der Satz bleibt im offenen Editor.";
  await editor.fill(localText);
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: /Gemeinsamer Manuskriptbaum.*Öffnen/ }).click();
  const firstTitle = "Kapitel 1";
  const externalTitle = "Fassung vom Lektorat";
  const localTitle = "Fassung für den Satz";
  for (const session of [page, other]) {
    const row = session.locator(".chapter-row");
    await row.getByRole("button", { name: "Umbenennen" }).click();
    await session
      .getByLabel(`Neuer Titel für ${firstTitle}`)
      .fill(session === page ? localTitle : externalTitle);
  }
  await other
    .locator(".tree-node-edit")
    .getByRole("button", { name: "Speichern", exact: true })
    .click();
  await expect(
    other.locator(".chapter-row").getByText(externalTitle, { exact: true }),
  ).toBeVisible();
  const refresh = page.getByRole("button", { name: "Manuskriptbaum aktualisieren" });
  const titleForm = page.locator(".tree-node-edit");
  await titleForm.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(titleForm.getByRole("textbox")).toHaveValue(localTitle);
  const saveTitle = titleForm.getByRole("button", { name: "Speichern", exact: true });
  await expect(saveTitle).toBeDisabled();
  await titleForm.getByRole("button", { name: "Aktuellen Titel als Grundlage verwenden" }).click();
  await saveTitle.click();
  await expect(page.locator(".chapter-row").getByText(localTitle, { exact: true })).toBeVisible();

  const externalSceneTitle = "Szene am Hafen";
  const otherScene = other.locator(".scene-row");
  await otherScene.getByRole("button", { name: "Umbenennen" }).click();
  await otherScene.getByRole("textbox").fill(externalSceneTitle);
  await otherScene.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(
    otherScene.getByRole("button", { name: externalSceneTitle, exact: true }),
  ).toBeVisible();
  await refresh.click();
  const renamedEditor = page.getByRole("textbox", {
    name: `Text von ${externalSceneTitle}`,
    exact: true,
  });
  await expect(renamedEditor).toHaveText(localText);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(renamedEditor).toHaveText("");
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();

  await other.getByRole("button", { name: "Projektübersicht" }).click();
  await other.getByRole("button", { name: /Gemeinsamer Manuskriptbaum.*Öffnen/ }).click();
  const newerText = "Die neue gespeicherte Szene aus der zweiten Sitzung.";
  await other
    .getByRole("textbox", { name: `Text von ${externalSceneTitle}`, exact: true })
    .fill(newerText);
  await other.getByRole("button", { name: "Projektübersicht" }).click();
  await refresh.click();
  const closeScene = page.getByRole("button", { name: "Szene schließen und Baum aktualisieren" });
  await expect(closeScene).toBeVisible();
  await expect(renamedEditor).toHaveText("");
  await closeScene.click();
  await expect(renamedEditor).toHaveCount(0);
  await page.getByRole("button", { name: externalSceneTitle, exact: true }).click();
  await expect(renamedEditor).toHaveText(newerText);

  await other.getByRole("button", { name: /Gemeinsamer Manuskriptbaum.*Öffnen/ }).click();
  await other.getByRole("button", { name: `Neue Szene in ${localTitle}` }).click();
  const remoteRow = other.locator(".scene-row").filter({ hasText: "Szene 2" });
  await expect(remoteRow).toBeVisible();
  await refresh.click();
  const extraScene = page.getByRole("button", { name: "Szene 2", exact: true });
  await page
    .locator(".scene-row")
    .filter({ has: extraScene })
    .getByRole("button", { name: "Umbenennen" })
    .click();
  const extraDraft = titleForm.getByRole("textbox");
  await extraDraft.fill("Titel in Arbeit");
  await remoteRow.getByRole("button", { name: "Löschen", exact: true }).click();
  await remoteRow.getByRole("button", { name: "Löschen bestätigen", exact: true }).click();
  await expect(remoteRow).toHaveCount(0);
  await saveTitle.click();
  await expect(saveTitle).toBeDisabled();
  await expect(extraDraft).toHaveValue("Titel in Arbeit");
  await extraDraft.fill("Entwurf zum Kopieren");
  await expect(saveTitle).toBeDisabled();
  await extraDraft.press("Escape");
  await refresh.click();
  await expect(extraScene).toHaveCount(0);
  await expect(renamedEditor).toHaveText(newerText);
});

test("Konkurrierende Strukturänderungen verlangen eine neue Auswahl und Löschbestätigung", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Geteilte Gliederung");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  await page.getByRole("button", { name: "Neue Szene in Kapitel 1" }).click();
  const editor = page.getByRole("textbox", { name: "Text von Szene 2" });
  await editor.fill("Der lokale Absatz bleibt offen.");
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();

  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: /Geteilte Gliederung.*Öffnen/ }).click();
  const addElsewhere = other.getByRole("button", { name: "Neue Szene in Kapitel 1" });
  await addElsewhere.click();
  await expect(other.locator(".scene-button")).toHaveCount(3);
  await page.getByRole("button", { name: "Szene 1 nach unten" }).click();
  const scenes = page.locator(".scene-button");
  await expect(scenes).toHaveText(["Szene 1", "Szene 2", "Szene 3"]);
  await expect(editor).toHaveText("Der lokale Absatz bleibt offen.");

  const chapter = page.locator(".chapter-row");
  const remove = chapter.getByRole("button", { name: "Löschen", exact: true });
  await addElsewhere.click();
  await expect(other.locator(".scene-button")).toHaveCount(4);
  await remove.click();
  await chapter.getByRole("button", { name: "Kapitel mit 3 Szenen löschen" }).click();
  await expect(scenes).toHaveText(["Szene 1", "Szene 2", "Szene 3", "Szene 4"]);
  await expect(editor).toHaveText("Der lokale Absatz bleibt offen.");
  await remove.click();
  await chapter.getByRole("button", { name: "Kapitel mit 4 Szenen löschen" }).click();
  await expect(scenes).toHaveCount(0);
});

test("Manuskriptfassung prüft die gewählte Vorlage und lässt Original und Kopie getrennt bearbeiten", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Variantenwerkstatt");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  const editor = page.getByRole("textbox", { name: "Text von Szene 1", exact: true });
  await editor.fill("Das ursprüngliche Ende.");
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
  await page.getByText("Manuskriptfassung anlegen", { exact: true }).click();
  const source = page.getByRole("combobox", { name: "Vorlage", exact: true });
  const title = page.getByRole("textbox", { name: "Titel der Fassung", exact: true });
  const create = page.getByRole("button", { name: "Fassung anlegen", exact: true });
  await source.selectOption({ label: "Kapitel 1" });
  await title.fill("Alternatives Ende");
  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: /Variantenwerkstatt.*Öffnen/ }).click();
  await other.getByRole("button", { name: "Neue Szene in Kapitel 1" }).click();
  await expect(other.locator(".scene-button")).toHaveCount(2);
  await create.click();
  const chapters = page.locator(".tree-chapter");
  await expect(chapters.first().locator(".scene-button")).toHaveText(["Szene 1", "Szene 2"]);
  await expect(chapters).toHaveCount(1);
  await source.selectOption({ label: "Kapitel 1" });
  await title.fill("Alternatives Ende");
  await page.evaluate(() =>
    sessionStorage.setItem("kraqel-e2e-lose-manuscript-copy-response", "before"),
  );
  await create.click();
  const checkReceipt = page.getByRole("button", { name: "Fassung nur prüfen", exact: true });
  const retryCopy = page.getByRole("button", {
    name: "Fassungsauftrag erneut ausführen",
    exact: true,
  });
  await checkReceipt.click();
  await expect(
    page.getByRole("status").filter({ hasText: "noch keine Fassung bestätigt" }),
  ).toBeVisible();
  await expect(chapters).toHaveCount(1);
  await page.evaluate(() =>
    sessionStorage.setItem("kraqel-e2e-lose-manuscript-copy-response", "1"),
  );
  await retryCopy.click();
  await checkReceipt.click();
  await expect(chapters).toHaveCount(2);
  const copied = chapters.filter({
    has: page.getByRole("button", { name: "Neue Szene in Alternatives Ende", exact: true }),
  });
  await expect(copied.locator(".scene-button")).toHaveText(["Szene 1", "Szene 2"]);
  await page
    .getByRole("button", { name: "Erste Szene der Kapitelfassung öffnen", exact: true })
    .click();
  await expect(editor).toHaveText("Das ursprüngliche Ende.");
  await editor.fill("Ein anderes Ende.");
  await chapters.first().getByRole("button", { name: "Szene 1", exact: true }).click();
  await expect(editor).toHaveText("Das ursprüngliche Ende.");
  await copied.getByRole("button", { name: "Szene 1", exact: true }).click();
  await expect(editor).toHaveText("Ein anderes Ende.");

  const originalScene = await source
    .locator("optgroup")
    .first()
    .locator("option")
    .filter({ hasText: /^Szene 1$/ })
    .getAttribute("value");
  if (!originalScene) throw new Error("Die Quellszene fehlt.");
  await source.selectOption(originalScene);
  const target = page.getByRole("combobox", { name: "Zielkapitel der Fassung", exact: true });
  await expect(target.locator("option:checked")).toHaveText("Kapitel 1");
  await target.selectOption({ label: "Alternatives Ende" });
  await title.fill("Szene 1");
  await other.getByRole("button", { name: "Manuskriptbaum aktualisieren" }).click();
  const remoteChapter = other.locator(".chapter-row").filter({ hasText: "Alternatives Ende" });
  await remoteChapter.getByRole("button", { name: "Umbenennen" }).click();
  await other
    .getByRole("textbox", { name: "Neuer Titel für Alternatives Ende", exact: true })
    .fill("Neues Ziel");
  await other
    .locator(".tree-node-edit")
    .getByRole("button", { name: "Speichern", exact: true })
    .click();
  await expect(other.locator(".chapter-row strong").last()).toHaveText("Neues Ziel");
  await create.click();
  const renamed = chapters.last();
  await expect(renamed.locator(".chapter-row strong")).toHaveText("Neues Ziel");
  await expect(renamed.locator(".scene-button")).toHaveText(["Szene 1", "Szene 2"]);
  await source.selectOption(originalScene);
  await target.selectOption({ label: "Neues Ziel" });
  await expect(title).toHaveValue("Szene 1");
  const position = page.getByRole("combobox", { name: "Position der Fassung", exact: true });
  await expect(position).toHaveValue("2");
  await position.selectOption("0");
  await other.getByRole("button", { name: "Neue Szene in Neues Ziel" }).click();
  await expect(other.locator(".tree-chapter").last().locator(".scene-button")).toHaveCount(3);
  await create.click();
  await expect(renamed.locator(".scene-button")).toHaveText(["Szene 1", "Szene 2", "Szene 3"]);
  await source.selectOption(originalScene);
  await target.selectOption({ label: "Neues Ziel" });
  await position.selectOption("0");
  await expect(title).toHaveValue("Szene 1");
  await page.evaluate(() =>
    sessionStorage.setItem("kraqel-e2e-lose-manuscript-copy-response", "1"),
  );
  await create.click();
  await other.getByRole("button", { name: "Manuskriptbaum aktualisieren" }).click();
  await expect(other.locator(".tree-chapter").last().locator(".scene-button")).toHaveCount(4);
  await page.getByRole("button", { name: "Projektübersicht", exact: true }).click();
  await expect(page.getByRole("button", { name: "Im Projekt bleiben", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await retryCopy.click();
  await expect(renamed.locator(".scene-button")).toHaveText([
    "Szene 1",
    "Szene 1",
    "Szene 2",
    "Szene 3",
  ]);
  await expect(chapters.first().locator(".scene-button")).toHaveText(["Szene 1", "Szene 2"]);
  const newScene = renamed.locator(".scene-button").first();
  await page.getByRole("button", { name: "Fassung im Baum anzeigen", exact: true }).click();
  await expect(newScene).toBeFocused();
  await expect(editor).toHaveText("Ein anderes Ende.");
  const candidates = source.locator("optgroup").last().locator("option");
  await expect(candidates).toHaveText([
    "Neues Ziel",
    "Szene 1 (Position 1)",
    "Szene 1 (Position 2)",
    "Szene 2",
    "Szene 3",
  ]);
  const editedEnding =
    "Noch vor dem Wechsel geschrieben. Vor dem WECHSEL stand hier etwas anderes.";
  await editor.fill(editedEnding);
  await page.getByRole("button", { name: "Szenenfassung öffnen", exact: true }).click();
  await expect(editor).toHaveText("Das ursprüngliche Ende.");
  await renamed.locator(".scene-button").nth(1).click();
  await expect(editor).toHaveText(editedEnding);

  await source.selectOption(originalScene);
  await title.fill("Weitere Fassung");
  await page.evaluate(() =>
    sessionStorage.setItem("kraqel-e2e-lose-manuscript-copy-response", "1"),
  );
  await create.click();
  const putAside = page.getByRole("button", { name: "Auftrag beiseitelegen", exact: true });
  const decision = page.getByRole("dialog");
  await putAside.click();
  await expect(decision.getByRole("button", { name: "Auftrag behalten" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(retryCopy).toBeVisible();
  await putAside.click();
  await decision.getByRole("button", { name: "Auftrag beiseitelegen", exact: true }).click();
  await expect(source).toBeFocused();
  await expect(source).toHaveValue("");
  await expect(title).toHaveValue("");
  await expect(retryCopy).toHaveCount(0);
  await expect(editor).toHaveText(editedEnding);
  await other.getByRole("button", { name: "Manuskriptbaum aktualisieren" }).click();
  await expect(other.locator(".tree-chapter").first().locator(".scene-button")).toHaveText([
    "Szene 1",
    "Szene 2",
    "Weitere Fassung",
  ]);
  await page.getByText("Szene finden", { exact: true }).click();
  await page.getByRole("searchbox", { name: "Szenen- oder Kapiteltitel" }).fill("szene 1");
  const matches = page.getByRole("combobox", { name: "Gefundene Szenen" });
  await matches.selectOption({ label: "2. Neues Ziel · 1. Szene 1" });
  await page.getByRole("button", { name: "Gefundene Szene öffnen" }).click();
  await expect(editor).toHaveText("Das ursprüngliche Ende.");
  await expect(newScene).toHaveClass(/\bactive\b/);
  await page.getByRole("combobox", { name: "Suchbereich" }).selectOption("text");
  const searchText = page.getByRole("searchbox", { name: "Suchtext im Manuskript" });
  const search = page.getByRole("button", { name: "Szenentext durchsuchen" });
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-hold-text-search", "1"));
  await searchText.fill("ursprüngliche Ende");
  await expect(matches).not.toBeVisible();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-text-search")))
    .toBe("1");
  await search.click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-text-search")))
    .toBe("ready");
  await searchText.fill("vor dem Wechsel");
  await page.evaluate(() => {
    sessionStorage.removeItem("kraqel-e2e-hold-text-search");
    window.dispatchEvent(new Event("kraqel-e2e-release-text-search"));
  });
  await expect(matches).not.toBeVisible();
  await searchText.press("Enter");
  await expect(matches.locator("option")).toHaveCount(2);
  await matches.selectOption({ label: "2. Neues Ziel · 2. Szene 1" });
  await page.getByRole("button", { name: "Gefundene Szene öffnen" }).click();
  await expect(editor).toHaveText(editedEnding);
  const selectedPassage = () => editor.evaluate(() => window.getSelection()?.toString());
  await expect(editor).toBeFocused();
  await expect.poll(selectedPassage).toBe("vor dem Wechsel");
  const nextPassage = page.getByRole("button", { name: "Nächste Fundstelle", exact: true });
  const highlightedPassage = () =>
    editor.evaluate(() => Array.from(CSS.highlights.get("kraqel-passage") ?? [], String).join(""));
  await nextPassage.focus();
  await page.keyboard.press("Enter");
  await expect(nextPassage).toBeFocused();
  await expect(page.getByText("Fundstelle 2 von 2", { exact: true })).toBeVisible();
  await expect.poll(highlightedPassage).toBe("Vor dem WECHSEL");
  await page.getByRole("button", { name: "Vorherige Fundstelle", exact: true }).click();
  await expect.poll(highlightedPassage).toBe("vor dem Wechsel");
  await editor.fill("Nachtrag vor dem Wechsel.");
  await page.getByRole("button", { name: "Fundstellen erneut prüfen", exact: true }).click();
  await expect(page.getByText("Fundstelle 1 von 1", { exact: true })).toBeVisible();
  await expect(editor).toHaveText("Nachtrag vor dem Wechsel.");
});

test("Einzelne Fundstelle ersetzt wörtlichen Text und erhält Formatierung und Rückgängig", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Federprobe");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  const editor = page.getByRole("textbox", { name: "Text von Szene 1" });
  await editor.fill("Graue");
  await editor.press("Control+End");
  await editor.press("Control+b");
  await page.keyboard.insertText(" Feder. Graue Feder.");
  await expect(editor.locator("strong")).toHaveText(" Feder. Graue Feder.");
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
  await page.getByText("Szene finden", { exact: true }).click();
  await page.getByLabel("Suchbereich").selectOption("text");
  await page.getByLabel("Suchtext im Manuskript").fill("Graue Feder");
  await page.getByRole("button", { name: "Szenentext durchsuchen" }).click();
  await page.getByLabel("Gefundene Szenen").selectOption({ label: "1. Kapitel 1 · 1. Szene 1" });
  await page.getByRole("button", { name: "Gefundene Szene öffnen" }).click();
  await expect(page.getByText("Fundstelle 1 von 2", { exact: true })).toBeVisible();
  const edit = page.getByText("Fundstelle bearbeiten", { exact: true });
  const replace = page.getByRole("button", { name: "Diese Fundstelle ersetzen" });
  await edit.click();
  await expect(
    page.getByText(/Diese Fundstelle umfasst unterschiedliche Formatierungen/),
  ).toBeVisible();
  await expect(replace).toHaveCount(0);
  await page.getByRole("button", { name: "Nächste Fundstelle" }).click();
  await edit.click();
  await expect(replace).toBeDisabled();
  await page.getByLabel("Ersatztext").fill("<i>Nacht</i>");
  await editor.press("Control+End");
  await expect(replace).toHaveCount(0);
  await page.getByRole("button", { name: "Fundstelle erneut markieren" }).click();
  await replace.click();
  await expect(editor).toHaveText("Graue Feder. <i>Nacht</i>.");
  await expect(editor.locator("strong")).toHaveText(" Feder. <i>Nacht</i>.");
  await page.getByRole("button", { name: "Rückgängig", exact: true }).click();
  await expect(editor).toHaveText("Graue Feder. Graue Feder.");
  await expect(editor.locator("strong")).toHaveText(" Feder. Graue Feder.");
  await page.getByRole("button", { name: "Fundstellen erneut prüfen" }).click();
  await expect
    .poll(() => editor.evaluate(() => window.getSelection()?.toString()))
    .toBe("Graue Feder");
  await page.getByRole("button", { name: "Fundstellen schließen" }).click();
  await expect(editor).toBeFocused();
  await expect.poll(() => editor.evaluate(() => window.getSelection()?.isCollapsed)).toBe(true);
});

test("Kapitelwechsel einer offenen Szene prüft die Gliederung und erhält den Editor", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Reisende Szene");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  await page.getByRole("button", { name: "+ Kapitel" }).click();
  await page.getByRole("button", { name: "Neue Szene in Kapitel 2" }).click();
  const destination = page
    .locator(".tree-chapter")
    .filter({ has: page.getByRole("button", { name: "Neue Szene in Kapitel 1" }) });
  const source = page
    .locator(".tree-chapter")
    .filter({ has: page.getByRole("button", { name: "Neue Szene in Kapitel 2" }) });
  await source.getByRole("button", { name: "Umbenennen" }).last().click();
  await source.getByRole("textbox").fill("Auf Reisen");
  await source.getByRole("button", { name: "Speichern", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Text von Auf Reisen" });
  await editor.fill("Dieser Satz zieht mit.");
  const target = page.getByLabel("Zielkapitel für Auf Reisen");
  const move = page.getByRole("button", { name: "Szene verschieben", exact: true });
  await source.getByRole("button", { name: "Umbenennen" }).last().click();
  const draftTitle = source.getByRole("textbox");
  await draftTitle.fill("Vorläufiger Titel");
  await target.selectOption({ label: "Kapitel 1" });
  await move.click();
  await expect(draftTitle).toBeFocused();
  await expect(draftTitle).toHaveValue("Vorläufiger Titel");
  await draftTitle.press("Escape");
  await target.selectOption({ label: "Kapitel 1" });
  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: /Reisende Szene.*Öffnen/ }).click();
  await other.getByRole("button", { name: "+ Kapitel" }).click();
  await expect(other.getByRole("button", { name: "Neue Szene in Kapitel 3" })).toBeVisible();

  await move.click();
  await expect(page.getByRole("button", { name: "Neue Szene in Kapitel 3" })).toBeVisible();
  await expect(source.locator(".scene-button")).toHaveText(["Auf Reisen"]);
  await target.selectOption({ label: "Kapitel 1" });
  const position = page.getByLabel("Zielposition");
  await expect(position).toHaveValue("1");
  await position.selectOption("0");
  await move.click();
  await expect(source.locator(".scene-button")).toHaveCount(0);
  await expect(destination.locator(".scene-button")).toHaveText(["Auf Reisen", "Szene 1"]);
  await target.selectOption({ label: "Kapitel 1" });
  await position.selectOption("1");
  await move.click();
  await expect(destination.locator(".scene-button")).toHaveText(["Szene 1", "Auf Reisen"]);
  await expect(editor).toHaveText("Dieser Satz zieht mit.");
  await page.getByText("Kapitel einordnen", { exact: true }).click();
  const chapterChoice = page.getByRole("combobox", { name: "Kapitel auswählen", exact: true });
  const chapterPosition = page.getByRole("combobox", { name: "Kapitelposition", exact: true });
  const placeChapter = page.getByRole("button", { name: "Kapitel verschieben", exact: true });
  const chapterTitles = page.locator(".chapter-row strong");
  await chapterChoice.selectOption({ label: "Kapitel 1" });
  await chapterPosition.selectOption("2");
  await other.getByRole("button", { name: "+ Kapitel" }).click();
  await expect(other.getByRole("button", { name: "Neue Szene in Kapitel 4" })).toBeVisible();
  await placeChapter.click();
  await expect(chapterTitles).toHaveText(["Kapitel 1", "Kapitel 2", "Kapitel 3", "Kapitel 4"]);
  await chapterChoice.selectOption({ label: "Kapitel 1" });
  await chapterPosition.selectOption("3");
  await placeChapter.click();
  await expect(chapterTitles).toHaveText(["Kapitel 2", "Kapitel 3", "Kapitel 4", "Kapitel 1"]);
  await expect(destination.locator(".scene-button")).toHaveText(["Szene 1", "Auf Reisen"]);
  await expect(editor).toHaveText("Dieser Satz zieht mit.");
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(editor).toHaveText("");
  await other.getByRole("button", { name: "Manuskriptbaum aktualisieren" }).click();
  await expect(
    other
      .locator(".tree-chapter")
      .filter({ has: other.getByRole("button", { name: "Neue Szene in Kapitel 1" }) })
      .locator(".scene-button"),
  ).toHaveText(["Szene 1", "Auf Reisen"]);
});

test("Projekt, Autosave und Dokumentbaum bleiben über Wiederöffnen konsistent", async ({
  page,
}) => {
  const projectName = "Der höfliche Weltuntergang";
  const manuscriptText = "Der Kolkrabe prüft die Tür. Die Tür prüft höflich zurück.";

  await page.goto("/");
  await page.getByLabel("Projektname").fill(projectName);
  await page.getByRole("button", { name: "Projekt anlegen" }).click();

  await expect(page.getByRole("heading", { level: 1, name: projectName })).toBeVisible();
  const editor = page.getByRole("textbox", { name: "Text von Szene 1" });
  await editor.fill(manuscriptText);
  await expect(page.getByText("10 Wörter", { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        localStorage.getItem("kraqel-e2e-command-state-v1")?.includes("Der Kolkrabe"),
      ),
    )
    .toBe(true);
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible({ timeout: 5_000 });

  const firstScene = page.locator(".scene-row").first();
  await firstScene.getByRole("button", { name: "Umbenennen" }).click();
  const titleDraft = firstScene.getByLabel("Neuer Titel für Szene 1");
  await titleDraft.fill("Ein Titel auf Wanderschaft");
  const titleWarning = page.getByText(
    "Speichere den offenen Titelentwurf oder brich die Umbenennung ab.",
    { exact: true },
  );
  for (const name of ["Story-Bibel", "Projektübersicht"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(titleWarning).toBeVisible();
    await expect(titleDraft).toHaveValue("Ein Titel auf Wanderschaft");
  }
  const firstChapterRow = page.locator(".chapter-row").first();
  await firstChapterRow.getByRole("button", { name: "Löschen", exact: true }).click();
  await firstChapterRow.getByRole("button", { name: "Kapitel mit 1 Szene löschen" }).click();
  await expect(titleDraft).toHaveValue("Ein Titel auf Wanderschaft");
  await expect(editor).toContainText(manuscriptText);
  await titleDraft.press("Escape");
  const renameScene = firstScene.getByRole("button", { name: "Umbenennen" });
  await expect(renameScene).toBeFocused();
  await renameScene.press("Enter");
  await expect(titleDraft).toHaveValue("Szene 1");
  await titleDraft.press("Enter");
  await expect(renameScene).toBeFocused();

  await page.getByRole("button", { name: "Projektübersicht" }).click();
  await page.getByRole("button", { name: new RegExp(`${projectName}.*Öffnen`) }).click();
  await expect(page.getByRole("textbox", { name: "Text von Szene 1" })).toContainText(
    manuscriptText,
  );

  const addChapter = page.getByRole("button", { name: "+ Kapitel" });
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-hold-create-document", "1"));
  await addChapter.click();
  await expect(addChapter).toBeDisabled();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-create-document")))
    .toBe("ready");
  await page.evaluate(() => {
    sessionStorage.removeItem("kraqel-e2e-hold-create-document");
    window.dispatchEvent(new Event("kraqel-e2e-release-create-document"));
  });
  await expect(addChapter).toBeEnabled();
  const secondChapter = page.locator(".tree-chapter").filter({ hasText: "Kapitel 2" });
  await secondChapter.getByRole("button", { name: "Neue Szene in Kapitel 2" }).click();

  await secondChapter.getByRole("button", { name: "Umbenennen" }).last().click();
  await secondChapter.getByLabel("Neuer Titel für Szene 1").fill("Zwischenspiel");
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-hold-rename", "1"));
  await secondChapter.getByRole("button", { name: "Speichern" }).click();
  await expect(secondChapter.getByLabel("Neuer Titel für Szene 1")).not.toBeEditable();
  const chapterRow = secondChapter.locator(".chapter-row");
  await chapterRow.getByRole("button", { name: "Umbenennen" }).click();
  const chapterTitle = chapterRow.getByLabel("Neuer Titel für Kapitel 2");
  await chapterTitle.fill("Noch ungespeicherter Kapiteltitel");
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-rename")))
    .toBe("ready");
  await page.evaluate(() => {
    sessionStorage.removeItem("kraqel-e2e-hold-rename");
    window.dispatchEvent(new Event("kraqel-e2e-release-rename"));
  });
  await expect(
    secondChapter.getByRole("button", { name: "Zwischenspiel", exact: true }),
  ).toBeVisible();
  await expect(chapterTitle).toBeFocused();
  await expect(chapterTitle).toHaveValue("Noch ungespeicherter Kapiteltitel");
  await chapterRow.getByRole("button", { name: "Abbrechen" }).click();

  await secondChapter.getByRole("button", { name: "Neue Szene in Kapitel 2" }).click();
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-hold-order", "1"));
  await secondChapter.getByRole("button", { name: "Zwischenspiel nach unten" }).click();
  await expect(secondChapter.getByRole("button", { name: "Szene 2 nach oben" })).toBeDisabled();
  await expect(secondChapter.getByRole("button", { name: "Kapitel 2 nach oben" })).toBeEnabled();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-order")))
    .toBe("ready");
  await page.evaluate(() => {
    sessionStorage.removeItem("kraqel-e2e-hold-order");
    window.dispatchEvent(new Event("kraqel-e2e-release-order"));
  });
  await expect(secondChapter.locator(".scene-button")).toHaveText(["Szene 2", "Zwischenspiel"]);
  await expect(
    secondChapter.getByRole("button", { name: "Zwischenspiel nach oben" }),
  ).toBeEnabled();

  await secondChapter.getByRole("button", { name: "Kapitel 2 nach oben" }).click();
  await expect(page.locator(".tree-chapter").first()).toContainText("Kapitel 2");
  await page.getByRole("button", { name: "Projektübersicht" }).click();
  await page.getByRole("button", { name: new RegExp(`${projectName}.*Öffnen`) }).click();
  await expect(page.getByRole("textbox", { name: "Text von Szene 2" })).toBeVisible();

  const sceneToDelete = secondChapter.locator(".scene-row").filter({ hasText: "Szene 2" });
  const remove = sceneToDelete.getByRole("button", { name: "Löschen", exact: true });
  const activeEditor = page.getByRole("textbox", { name: "Text von Szene 2" });
  await remove.press("Enter");
  const cancel = sceneToDelete.getByRole("button", { name: "Abbrechen", exact: true });
  await expect(cancel).toBeFocused();
  await expect(activeEditor).toBeVisible();
  await cancel.press("Escape");
  await expect(remove).toBeFocused();
  await expect(activeEditor).toBeVisible();
  await remove.press("Enter");
  await sceneToDelete
    .getByRole("button", { name: "Löschen bestätigen", exact: true })
    .press("Enter");
  await expect(page.getByRole("heading", { name: "Manuskript", exact: true })).toBeFocused();
  await expect(secondChapter.getByRole("button", { name: "Szene 2", exact: true })).toHaveCount(0);
  await secondChapter.getByRole("button", { name: "Zwischenspiel", exact: true }).click();
  const remainingEditor = page.getByRole("textbox", { name: "Text von Zwischenspiel" });
  await expect(remainingEditor).toBeVisible();
  const chapterActions = secondChapter.locator(".chapter-row");
  await chapterActions.getByRole("button", { name: "Löschen", exact: true }).press("Enter");
  await expect(remainingEditor).toBeVisible();
  await chapterActions
    .getByRole("button", { name: "Kapitel mit 1 Szene löschen", exact: true })
    .press("Enter");
  await expect(secondChapter).toHaveCount(0);
  await expect(remainingEditor).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Manuskript", exact: true })).toBeFocused();
});

test("Textimport ergänzt eine editierbare Szene und behandelt Abbruch neutral", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Import und die Kunst des Ankommens");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  const chapter = page.locator(".tree-chapter").filter({ hasText: "Kapitel 1" });

  const original = page.getByRole("textbox", { name: "Text von Szene 1" });
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-hold-text-import", "1"));
  await chapter.getByRole("button", { name: "Import: Textdatei in Kapitel 1" }).click();
  await expect(chapter.getByRole("button", { name: "Neue Szene in Kapitel 1" })).toBeDisabled();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-text-import")))
    .toBe("ready");
  await original.fill("Der lokale Entwurf bleibt offen.");
  await page.evaluate(() => {
    sessionStorage.removeItem("kraqel-e2e-hold-text-import");
    window.dispatchEvent(new Event("kraqel-e2e-release-import"));
  });
  await expect(page.getByText("Die neue Szene ist im Manuskriptbaum verfügbar.")).toBeVisible();
  await expect(original).toHaveText("Der lokale Entwurf bleibt offen.");
  await chapter.getByRole("button", { name: "importierte-szene", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Text von importierte-szene" })).toContainText(
    "Importierter Text",
  );
  await chapter.getByRole("button", { name: "Umbenennen" }).last().click();
  await chapter.getByLabel("Neuer Titel für importierte-szene").fill("Ankunft");
  await chapter.getByRole("button", { name: "Speichern" }).click();
  await expect(chapter.getByRole("button", { name: "Ankunft", exact: true })).toBeVisible();

  await chapter.getByRole("button", { name: "Szene 1", exact: true }).click();
  await expect(original).toHaveText("Der lokale Entwurf bleibt offen.");

  await page.evaluate(() => localStorage.setItem("kraqel-e2e-cancel-text-import", "1"));
  const scenesBeforeCancel = await chapter.locator(".scene-row").count();
  await chapter.getByRole("button", { name: "Import: Textdatei in Kapitel 1" }).click();
  await expect(chapter.locator(".scene-row")).toHaveCount(scenesBeforeCancel);
  await expect(page.getByText(/konnte nicht importiert werden/i)).toHaveCount(0);
});
