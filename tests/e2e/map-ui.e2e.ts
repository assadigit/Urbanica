import { expect, test } from "@playwright/test";
import { expandLayerControl } from "./detail";
import { expandSheet, openOverview, searchSuburb, waitForMap } from "./helpers";

test("opening view is the minimum zoom: zoom-out disabled, map cannot go further out", async ({ page }) => {
  await openOverview(page);
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  await expect(zoomOut).toBeDisabled();
  const zooms = await page.evaluate(() => {
    const map = (window as unknown as { __urbanicaMap: { getZoom(): number; getMinZoom(): number; setZoom(z: number): void } }).__urbanicaMap;
    const before = map.getZoom(); const min = map.getMinZoom();
    map.setZoom(min - 2);
    return { before, min, after: map.getZoom() };
  });
  expect(Math.abs(zooms.before - zooms.min)).toBeLessThan(0.05);
  expect(zooms.after).toBeGreaterThanOrEqual(zooms.min - 0.001);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(zoomOut).toBeEnabled();
});

test("legend floats bottom-right without coverage group; no leader-line artifacts; outside label wording", async ({ page }) => {
  await openOverview(page);
  const legend = page.getByTestId("map-legend");
  await expect(legend).toBeVisible();
  await expect(legend).not.toContainText("Coverage and centres");
  await expect(page.locator(".lga-leader-line")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Outside MVP coverage");
  const locks = page.locator('[aria-label="Outside metropolitan Melbourne"]');
  if ((await locks.count()) > 0) await expect(locks.first()).toContainText("Outside metropolitan Melbourne");
});

test("rent tile label and credits behind information disclosure", async ({ page }) => {
  await page.goto("/");
  await waitForMap(page);
  await searchSuburb(page, "carlton");
  await expect(page.locator("body")).toContainText("Rent");
  await expect(page.locator("body")).not.toContainText("Affordability");
  await expandSheet(page);
  const info = page.getByRole("button", { name: "Data sources & credits" }).filter({ visible: true }).first();
  await expect(info).toBeVisible();
  await expect(info).toHaveAttribute("aria-expanded", "false");
  await info.click();
  await expect(info).toHaveAttribute("aria-expanded", "true");
});

test("socio-economic profile: stars row, layer off by default, legend bands when on", async ({ page }) => {
  await page.goto("/");
  await waitForMap(page);
  await searchSuburb(page, "toorak");
  await expandSheet(page);
  const profile = page.getByTestId("socio-economic-profile").filter({ visible: true }).first();
  await expect(profile).toContainText("Socio-economic profile");
  await expect(profile).toContainText("Upper-income");
  // Row is heading + stars + grade only: no subtitle, numbers or fifth wording.
  await expect(profile).not.toContainText("Income, education, occupation & housing · ABS 2021");
  await expect(profile).not.toContainText("5 / 5 · decile 10/10");
  await expect(profile).not.toContainText("Highest fifth nationally");
  await expect(page.locator("body")).not.toContainText("old money");
  await expect(page.locator("body")).not.toContainText("Upper-class");
  // Heading stays on one line (no Socio-/economic/profile stacking).
  const title = profile.locator(".u-seifa-title");
  const titleBox = await title.boundingBox();
  const titleFont = await title.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(titleBox).not.toBeNull();
  expect(titleBox?.height ?? 999).toBeLessThan(titleFont * 2.2);
  expect(await title.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("nowrap");
  // Explanation and numbers live behind the information icon.
  await profile.getByRole("button", { name: "About the socio-economic profile" }).click();
  await expect(profile).toContainText("income, education, occupation and housing in the 2021 Census");
  await expect(profile).toContainText("5 / 5 · decile 10/10");
  await expect(profile).toContainText("Highest fifth nationally");
  const sheet = page.getByTestId("bottom-sheet");
  if (await sheet.isVisible().catch(() => false)) {
    const sheetToggle = sheet.locator("button[aria-expanded]").first();
    if ((await sheetToggle.getAttribute("aria-expanded")) === "true") await sheetToggle.click();
  }
  // The legend disclosure is the round's layer control (CONTRACTS-DETAIL §9):
  // the toggle's accessible name is "Map layers" (`layers.title`). Main's
  // socio-economic round opened it by main's older "Map key" label; the
  // release merge (10a868cc) kept the round's ScopeCard, so the locator
  // follows the product. The shared idempotent helper also asserts the
  // control exists and the rows unhide.
  await expandLayerControl(page);
  const legend = page.getByTestId("map-legend");
  const toggle = page.getByTestId("seifa-switch");
  await expect(toggle).not.toBeChecked();
  await expect(legend).not.toContainText("Upper-income · deciles 9–10");
  await toggle.check();
  await expect(legend).toContainText("Upper-income · deciles 9–10");
  await expect(legend).toContainText("Lower-income · 1–2");
  await expect(legend).toContainText("Relative to Australian suburbs · ABS SEIFA IRSAD");
  await page.waitForFunction(() => {
    const map = (window as unknown as { __urbanicaMap?: { getLayer(id: string): unknown } }).__urbanicaMap;
    return Boolean(map?.getLayer("socio-economic-profile-fill"));
  });
});
