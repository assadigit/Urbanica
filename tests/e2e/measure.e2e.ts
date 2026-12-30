/**
 * The measuring tools gate (docs/features/measure/SPEC.md §7 Phase 2):
 * every tool through the public interface only — the three toolbar
 * buttons, the result card, the drawing's own SVG classes, taps at
 * viewport points MapLibre says are over a suburb, and the keyboard
 * (tests/e2e/helpers.ts has the same rule: no src/map or src/measure
 * imports). The geodesy, formatting and store behaviour is covered by
 * the 215 unit tests beside src/measure/; here the tools must work on
 * the integrated map.
 */
import { expect, test, type Page } from "@playwright/test";
import { findRenderedPixel, openOverview, searchSuburb, waitForMap } from "./helpers";

/** A toolbar or card control by its accessible name (the visible copy). */
const control = (page: Page, name: string) =>
  page.getByRole("button", { name }).filter({ visible: true }).first();

/** A point (CSS px) where the map is painting a locality fill. */
const suburbPixel = (page: Page) => findRenderedPixel(page, { source: "suburbs" });

test("distance: taps build the line, never touch the selection, Esc turns the tool off", async ({ page }) => {
  await openOverview(page);
  // a selection exists: a tap while measuring must neither move it nor clear it
  await searchSuburb(page, "carlton");
  const selected = page.locator(".suburb-label.is-selected");
  await expect(selected).toHaveCount(1);

  const distance = control(page, "Measure distance");
  await expect(distance).toBeVisible();
  await distance.click();
  await expect(distance).toHaveAttribute("aria-pressed", "true");
  const card = page.locator('[data-measure-card="distance"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText("No points yet");

  const centre = await suburbPixel(page);
  expect(centre, "a rendered locality pixel to tap").not.toBeNull();
  // the two taps sit on a diagonal so the line's bounding box is not empty
  // (a horizontal SVG path has zero height, which reads as hidden)
  await page.mouse.click(centre.x - 100, centre.y - 40);
  await expect(page.locator(".measure-dot")).toHaveCount(1);
  await page.mouse.click(centre.x + 100, centre.y + 40);
  await expect(page.locator(".measure-dot")).toHaveCount(2);
  await expect(page.locator(".measure-line")).toBeVisible();
  await expect(page.locator(".measure-total")).toBeVisible();
  await expect(card).toContainText(/Total \d[\d,.]* (m|km)/);
  // the tap selected nothing and cleared nothing (spec §3.2)
  await expect(selected).toHaveCount(1);

  // Esc removes the drawing and must not also clear the suburb (§3.6)
  await page.keyboard.press("Escape");
  await expect(distance).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".measure-dot")).toHaveCount(0);
  await expect(page.locator('[data-measure-card]')).toHaveCount(0);
  await expect(selected).toHaveCount(1);
});

test("distance: tapping the last point again finishes; the next tap starts a new line", async ({ page }) => {
  await openOverview(page);
  await control(page, "Measure distance").click();
  const centre = await suburbPixel(page);
  expect(centre).not.toBeNull();
  await page.mouse.click(centre.x - 100, centre.y);
  await page.mouse.click(centre.x + 100, centre.y);
  await expect(page.locator(".measure-dot")).toHaveCount(2);
  const done = control(page, "Done");
  await expect(done).toBeEnabled();

  // the second tap lands within the finish point's hit radius (§3.3)
  await page.mouse.click(centre.x + 100, centre.y);
  await expect(done).toBeDisabled();
  // a tap after finishing starts a new line
  await page.mouse.click(centre.x, centre.y - 80);
  await expect(page.locator(".measure-dot")).toHaveCount(1);
});

test("area: three taps fill the shape; tapping the first point closes it", async ({ page }) => {
  await openOverview(page);
  await control(page, "Measure area").click();
  const card = page.locator('[data-measure-card="area"]');
  await expect(card).toBeVisible();
  const centre = await suburbPixel(page);
  expect(centre).not.toBeNull();
  const triangle = [
    { x: centre.x - 90, y: centre.y - 50 },
    { x: centre.x + 90, y: centre.y - 50 },
    { x: centre.x, y: centre.y + 70 },
  ];
  for (const point of triangle) await page.mouse.click(point.x, point.y);
  await expect(page.locator(".measure-dot")).toHaveCount(3);
  await expect(page.locator(".measure-fill")).toBeVisible();
  await expect(card).toContainText(/Area [\d,.]+ (m²|ha|km²)/);

  // the first tap again closes the shape (§3.4)
  await page.mouse.click(triangle[0].x, triangle[0].y);
  await expect(control(page, "Done")).toBeDisabled();
});

test("circles: three by default, + − Space and Clear all behave as specified", async ({ page }) => {
  await openOverview(page);
  const circles = control(page, "Distance circles");
  await circles.click();
  await expect(circles).toHaveAttribute("aria-pressed", "true");
  const card = page.locator('[data-measure-card="circles"]');
  await expect(card).toContainText("No centre yet");

  const centre = await suburbPixel(page);
  expect(centre).not.toBeNull();
  await page.mouse.click(centre.x, centre.y);
  await expect(page.locator(".measure-circle")).toHaveCount(3);
  await expect(page.locator(".measure-centre-dot")).toHaveCount(1);
  await expect(card).toContainText(/Radii: /);
  // the outermost circle is always labelled (§3.5)
  await expect(page.locator(".measure-circle-label").first()).toBeVisible();

  await control(page, "Add a circle").click();
  await expect(page.locator(".measure-circle")).toHaveCount(4);
  // Space right after a mouse click on a button adds a circle and does
  // not turn the tool off (§3.6)
  await page.keyboard.press("Space");
  await expect(page.locator(".measure-circle")).toHaveCount(5);
  await expect(circles).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("-");
  await expect(page.locator(".measure-circle")).toHaveCount(4);
  await control(page, "Remove a circle").click();
  await expect(page.locator(".measure-circle")).toHaveCount(3);

  // Clear all removes every drawing and turns every tool off (§3.1)
  await control(page, "Clear all drawings").click();
  await expect(page.locator(".measure-circle")).toHaveCount(0);
  await expect(circles).toHaveAttribute("aria-pressed", "false");
  await expect(card).toHaveCount(0);
});

test("circles follow the search box: the centre moves to the picked suburb's middle", async ({ page }) => {
  await openOverview(page);
  await control(page, "Distance circles").click();
  await searchSuburb(page, "carlton");
  const card = page.locator('[data-measure-card="circles"]');
  await expect(card).toContainText(/Centred on the middle of /);
  await expect(page.locator(".measure-centre-dot")).toHaveCount(1);
});

test("a reload leaves a clean map: no drawing, no active tool", async ({ page }) => {
  await openOverview(page);
  await control(page, "Measure distance").click();
  const centre = await suburbPixel(page);
  expect(centre).not.toBeNull();
  await page.mouse.click(centre.x, centre.y);
  await expect(page.locator(".measure-dot")).toHaveCount(1);

  await page.reload();
  await waitForMap(page);
  await expect(page.locator(".measure-dot")).toHaveCount(0);
  await expect(page.locator('[data-measure-card]')).toHaveCount(0);
  await expect(control(page, "Measure distance")).toHaveAttribute("aria-pressed", "false");
});

test("every segment pill carries its bearing; a meridian reads exactly 180° S (toolkit §4.1)", async ({ page }) => {
  await openOverview(page);
  await control(page, "Measure distance").click();
  const centre = await suburbPixel(page);
  expect(centre).not.toBeNull();
  // two taps straight down a screen meridian (same x): the first point is
  // the northern one, so the segment's great-circle bearing is due south
  await page.mouse.click(centre.x, centre.y - 60);
  await page.mouse.click(centre.x, centre.y + 60);
  const label = page.locator(".measure-label");
  await expect(label).toHaveCount(1);
  await expect(label).toContainText("· 180° S");
  // a distance is still in front of the bearing (§4.1's pill form)
  await expect(label).toContainText(/(m|km) · 180° S$/);

  // a second, eastward segment adds its own bearing; north reads 0° N
  await page.mouse.click(centre.x + 160, centre.y + 60);
  await expect(page.locator(".measure-label")).toHaveCount(2);
  const second = page.locator(".measure-label").nth(1);
  await expect(second).toContainText(/· \d{1,3}° (N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW)$/);
});
