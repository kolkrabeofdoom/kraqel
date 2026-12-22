import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("explizite Szenenbilder ergeben getrennte Pakete mit Alttext und neutralem Fehler", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Szenenbildprobe");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  await page.getByRole("button", { name: "Medien", exact: true }).click();
  const image = {
    name: "private.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  for (const title of ["Szenenbild", "Titelbild"]) {
    await page.getByLabel("PNG, JPEG oder WebP auswählen").setInputFiles(image);
    await page.locator("form.media-import").getByLabel("Titel", { exact: true }).fill(title);
    await page.getByRole("button", { name: "Bild lokal importieren" }).click();
    await page
      .getByRole("article", { name: `Bild: ${title}` })
      .getByRole("button", { name: "Mit aktiver Szene verknüpfen" })
      .click();
  }
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const action = page.getByRole("button", { name: "HTML mit Bildern erzeugen" });
  await expect(action).toBeDisabled();
  await page.getByRole("button", { name: "Bildauswahl laden", exact: true }).click();
  await page.getByRole("checkbox", { name: "Szenenbild", exact: true }).check();
  await page.getByRole("checkbox", { name: "Titelbild", exact: true }).check();
  const up = page.getByRole("button", { name: "Titelbild in Szene 1 nach oben" });
  const down = page.getByRole("button", { name: "Titelbild in Szene 1 nach unten" });
  await up.press("Enter");
  await expect(down).toBeFocused();
  await expect(up).toBeDisabled();
  await page.keyboard.press("Space");
  await expect(up).toBeFocused();
  await expect(down).toBeDisabled();
  const altText = page.getByLabel("Alternativtext für Szenenbild");
  await altText.fill(" ");
  await expect(altText).toHaveAccessibleDescription(/höchstens 500 Zeichen/);
  await expect(action).toBeDisabled();
  await altText.fill("Ein Rabe am Schreibtisch");
  await page.getByLabel("Bildunterschrift für Szenenbild").fill("Nur dieses ausgewählte Bild");
  await action.click();
  await expect(page.getByRole("status")).toContainText("Bildpaket fertig: mit-bildern/html-test-1");
  await expect(page.getByRole("status")).toContainText("vollständigen Ordner");
  const request = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("kraqel-e2e-illustrated-request")!),
  );
  expect(request.placements.map((item: { altText: string }) => item.altText)).toEqual([
    "Ein Rabe am Schreibtisch",
    "Titelbild",
  ]);
  expect(JSON.stringify(request)).not.toContain("private.png");
  await page.setViewportSize({ width: 360, height: 900 });
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
  await page.getByRole("button", { name: "Markdown mit Bildern erzeugen" }).click();
  await expect(page.getByRole("status")).toContainText("markdown-test-2");
  await page.getByRole("button", { name: "DOCX mit Bildern erzeugen" }).click();
  await expect(page.getByRole("status")).toContainText("docx-test-3");
  await page.getByRole("button", { name: "PDF mit Bildern erzeugen" }).click();
  await expect(page.getByRole("status")).toContainText("pdf-test-4");
  await page.evaluate(() => localStorage.setItem("kraqel-e2e-illustrated-failure", "1"));
  await action.click();
  await expect(page.getByRole("alert")).toContainText("nicht erzeugt");
  await expect(page.getByRole("alert")).not.toContainText("private path");
  await page.getByRole("button", { name: "Bildauswahl neu laden" }).click();
  await expect(action).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: "Szenenbild", exact: true })).not.toBeChecked();
  await page.evaluate(() => localStorage.removeItem("kraqel-e2e-illustrated-failure"));
  await page.getByRole("button", { name: "Manuskript", exact: true }).click();
  await page.getByRole("textbox", { name: "Text von Szene 1" }).fill("INT. ARCHIV");
  await page.getByRole("button", { name: "In Drehbuch umwandeln …" }).click();
  await page.getByRole("button", { name: "Umwandlung bestätigen" }).click();
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("button", { name: "Bildauswahl laden", exact: true }).click();
  await page.getByRole("checkbox", { name: "Szenenbild", exact: true }).check();
  await page.getByRole("button", { name: "PDF mit Bildern erzeugen" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Das Manuskript enthält Drehbuchszenen. Verwende für dieses Manuskript die Textausgabe ohne Szenenbilder.",
  );
});
