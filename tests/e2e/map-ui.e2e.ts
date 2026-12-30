import { expect, test } from "@playwright/test";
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
