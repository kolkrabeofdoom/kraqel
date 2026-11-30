import { expect, test } from "@playwright/test";

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});

test("Medienbibliothek importiert Metadaten und verknüpft die aktive Szene", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("Das Museum der solidarischen Kolkraben");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();

  await page.getByRole("button", { name: "Medien", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Medienbibliothek" })).toBeVisible();
  await page.getByLabel("PNG, JPEG oder WebP auswählen").setInputFiles({
    name: "kolkrabe.png",
    mimeType: "image/png",
    buffer: onePixelPng,
  });
  await page.getByLabel("Titel", { exact: true }).fill("Kolkrabe im Archiv");
  await page.getByLabel("Schlagwörter, durch Komma getrennt").fill("Kolkrabe, Archiv");
  await page.getByRole("button", { name: "Bild lokal importieren" }).click();
  await expect(page.getByRole("status")).toHaveText("Bild „Kolkrabe im Archiv“ importiert.");
  await page.setViewportSize({ width: 360, height: 900 });

  const card = page.locator(".media-card");
  await expect(page.getByRole("article", { name: "Bild: Kolkrabe im Archiv" })).toBeVisible();
  await expect(
    card.getByRole("combobox", { name: "Weiteres Linkziel für Kolkrabe im Archiv" }),
  ).toBeVisible();
  await expect(card.getByRole("img", { name: "Kolkrabe im Archiv" })).toBeVisible();
  await expect(card.getByLabel("Titel", { exact: true })).toHaveValue("Kolkrabe im Archiv");
  await expect(card.getByLabel("Schlagwörter", { exact: true })).toHaveValue("Kolkrabe, Archiv");
  await expect(card.getByText("image/png", { exact: true })).toBeVisible();
  await expect(card.getByText("1 × 1", { exact: true })).toBeVisible();
  await expect(card.getByTitle("7a".repeat(32))).toHaveText(`${"7a".repeat(8)}…`);

  await card.getByRole("button", { name: "Mit aktiver Szene verknüpfen" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Bild „Kolkrabe im Archiv“ mit Szene: Szene 1 verknüpft.",
  );
  const sceneLink = card.getByRole("button", { name: "Szene: Szene 1", exact: true });
  await expect(sceneLink).toBeVisible();

  const cardLayout = await card.evaluate((element) => {
    const body = element.querySelector<HTMLElement>(".media-card-body");
    if (!body) throw new Error("Medienkarteninhalt fehlt.");
    const cardBounds = element.getBoundingClientRect();
    const clippedChildren = [...body.children].filter((child) => {
      const bounds = child.getBoundingClientRect();
      return bounds.left < cardBounds.left - 1 || bounds.right > cardBounds.right + 1;
    });
    return {
      cardOverflows: element.scrollWidth > element.clientWidth + 1,
      bodyOverflows: body.scrollWidth > body.clientWidth + 1,
      clippedChildren: clippedChildren.length,
    };
  });
  expect(cardLayout).toEqual({
    cardOverflows: false,
    bodyOverflows: false,
    clippedChildren: 0,
  });

  await sceneLink.click();
  await expect(page.getByRole("textbox", { name: "Text von Szene 1" })).toBeVisible();
});

test("Medienimport meldet ungültige Dateien als Alarm und bleibt bedienbar", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Projektname").fill("M3 Fehleransage");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  await page.getByRole("button", { name: "Medien", exact: true }).click();
  await page.getByLabel("PNG, JPEG oder WebP auswählen").setInputFiles({
    name: "ungueltig.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Kein Bild"),
  });
  await page.getByRole("button", { name: "Bild lokal importieren" }).click();
  await expect(page.getByRole("alert")).toContainText("Das Bild konnte nicht importiert werden.");
  await expect(page.getByRole("button", { name: "Bild lokal importieren" })).toBeEnabled();
  await expect(page.locator(".media-card")).toHaveCount(0);
  await page.getByLabel("PNG, JPEG oder WebP auswählen").setInputFiles({
    name: "gueltig.png",
    mimeType: "image/png",
    buffer: onePixelPng,
  });
  await page.evaluate(() => sessionStorage.setItem("kraqel-e2e-hold-media-list", "1"));
  await page.getByLabel("Titel", { exact: true }).fill("gueltig");
  await page.getByRole("button", { name: "Bild lokal importieren" }).click();
  await expect(page.getByRole("status")).toContainText("importiert.");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByLabel("PNG, JPEG oder WebP auswählen")).toHaveValue("");
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("kraqel-e2e-hold-media-list")))
    .toBe("ready");
  await page.evaluate(() => sessionStorage.removeItem("kraqel-e2e-hold-media-list"));
  const card = page.getByRole("article", { name: "Bild: gueltig" });
  const remove = card.getByRole("button", { name: "Bild löschen", exact: true });
  await remove.press("Enter");
  const cancel = card.getByRole("button", { name: "Abbrechen", exact: true });
  await expect(cancel).toBeFocused();
  await cancel.press("Enter");
  await expect(remove).toBeFocused();
  await expect(card).toBeVisible();
  await remove.press("Enter");
  await card.getByRole("button", { name: "Löschen endgültig bestätigen" }).press("Enter");
  await expect(card).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Bild „gueltig“ gelöscht.");
  await page.evaluate(async () => {
    window.dispatchEvent(new Event("kraqel-e2e-release-media-list"));
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  await expect(card).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Medienbibliothek" })).toBeFocused();
});
