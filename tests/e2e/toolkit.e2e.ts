/**
 * The GIS toolkit gates (docs/features/toolkit/SPEC.md §7): hidden by
 * default behind the compact Tools button (owner request, 2026-12-31),
 * then the bottom bar with its readout, scale and format toggle; the
 * corridor buffer; the
 * PNG/SVG/print export; and the elevation profile — every one through the
 * public interface only (the bar's own buttons and fieldset, the visible
 * copy, taps at viewport points MapLibre says are over a suburb,
 * downloads and print emulation — the same rule as tests/e2e/helpers.ts:
 * no src/map or src/toolkit imports). The mg94, scale, corridor and
 * profile behaviour is covered by the unit tests beside src/toolkit/;
 * here the bar must work on the integrated map, at both viewports, every
 * gate a §7 phase demanded.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  expandSheet,
  failOnPageError,
  findRenderedPixel,
  isPhone,
  openOverview,
  searchSuburb,
  settleCamera,
} from "./helpers";

/** A toolkit or card control by its accessible name (the visible copy). */
const control = (page: Page, name: string) =>
  page.getByRole("button", { name }).filter({ visible: true }).first();

/**
 * Open the toolkit: it is hidden by default, so every gate first presses
 * the compact Tools button and waits for the bar.
 */
const openTools = async (page: Page) => {
  await control(page, "Tools").click();
  await expect(page.locator("fieldset.toolkit-bar")).toBeVisible();
};

/**
 * A click that drifts a few px between down and up, as a real finger or
 * trackpad tap does. MapLibre's own click (3 px tolerance) dropped
 * these, so elevation/corridor taps added no points (2026-12-31 bug).
 */
const driftClick = async (page: Page, x: number, y: number) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 6, y + 5, { steps: 3 });
  await page.mouse.up();
};

/** A point (CSS px) where the map is painting a locality fill. */
const suburbPixel = (page: Page) => findRenderedPixel(page, { source: "suburbs" });

/**
 * A tap point whose event target is the map canvas — not the bar, a card
 * or any other chrome. On the phone the bar and its cards cover the
 * lower-middle of the map (measured: the card y 318–510, the bar
 * y 518–680), so phone taps use the upper band; the candidate x's scan
 * away from the centre so two points can differ in x as well as y.
 */
const mapPoint = async (page: Page, y: number, dx = 0): Promise<{ x: number; y: number }> => {
  const size = page.viewportSize() ?? { width: 390, height: 844 };
  const point = await page.evaluate(
    ({ width, y, dx }) => {
      const candidates = [width / 2 + dx, width / 2 + dx - 60, width / 2 + dx + 60, 40, width - 44];
      for (const x of candidates) {
        if (document.elementFromPoint(x, y) instanceof HTMLCanvasElement) return { x, y };
      }
      return null;
    },
    { width: size.width, y, dx },
  );
  expect(point, `a map-canvas tap point near y=${y}`).not.toBeNull();
  if (point === null) throw new Error(`no map-canvas tap point near y=${y}`);
  return point;
};

/** The two tap points for a drawn line, clear of every chrome at both viewports. */
const linePoints = async (page: Page) =>
  isPhone(page)
    ? { a: await mapPoint(page, 110), b: await mapPoint(page, 220, -80) }
    : { a: await mapPoint(page, 380), b: await mapPoint(page, 420, -120) };

/** The boxes of the chrome the bar must stay clear of (§3.1/§8); absent
 *  chrome (the desktop has no sheet) reads as null and never collides. */
type Box = { x: number; y: number; width: number; height: number } | null;

const chromeBoxes = (page: Page) =>
  page.evaluate(() => {
    const rect = (selector: string): Box => {
      const element = document.querySelector(selector);
      if (!(element instanceof HTMLElement)) return null;
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        bounds.width === 0 ||
        bounds.height === 0
      )
        return null;
      return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
    };
    return {
      bar: rect("fieldset.toolkit-bar"),
      legend: rect('[data-testid="map-legend"]'),
      zoom: rect(".zoom-buttons"),
      sheet: rect('[data-testid="bottom-sheet"]'),
      attribution: rect(".maplibregl-ctrl-bottom-right"),
    };
  });

/** True when two boxes share pixels (a 2 px tolerance for subpixel edges). */
const overlaps = (a: Box, b: Box): boolean =>
  a !== null &&
  b !== null &&
  a.x < b.x + b.width - 2 &&
  b.x < a.x + a.width - 2 &&
  a.y < b.y + b.height - 2 &&
  b.y < a.y + a.height - 2;

/** The readout's DD form: `37.8183°S 144.9671°E` (§3.3, four decimals). */
const ddForm = /^\d+\.\d{4}°S \d+\.\d{4}°E$/;

test("hidden by default behind a compact Tools button; opened, the bar floats bottom-centre with a readout, a 1-2-5 scale label, and no overlap with legend, zoom, sheet or attribution (§7 Phase 1)", async ({ page }) => {
  failOnPageError(page);
  await openOverview(page);

  // fresh load: no bar, no readout, no tool options — just Tools, on one
  // line, with no horizontal scroll (owner request, 2026-12-31)
  const bar = page.locator("fieldset.toolkit-bar");
  await expect(bar).toHaveCount(0);
  await expect(page.locator(".toolkit-readout")).toHaveCount(0);
  await expect(control(page, "Corridor buffer")).toHaveCount(0);
  await expect(control(page, "Elevation profile")).toHaveCount(0);
  await expect(control(page, "Export map")).toHaveCount(0);
  const tools = control(page, "Tools");
  await expect(tools).toBeVisible();
  await expect(tools).toHaveAttribute("aria-expanded", "false");
  const noSideScroll = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(noSideScroll, "no horizontal scroll on a fresh load").toBe(true);

  await openTools(page);
  await expect(bar).toBeVisible();
  // the fieldset's legend is screen-reader-only but carries the name
  await expect(page.locator(".toolkit-legend")).toHaveText("Map toolkit");

  // the readout shows the view centre in DD until the cursor moves
  await expect(page.locator(".toolkit-readout")).toHaveText(ddForm);

  // the scale: a 1-2-5 distance whose bar is 56–140 px (§3.4)
  const label = page.locator(".toolkit-scale-label");
  await expect(label).toHaveText(/^[\d,.]+ (m|km)$/);
  const text = (await label.textContent()) ?? "";
  const metres = Number.parseFloat(text.replace(/,/g, "")) * (text.endsWith("km") ? 1000 : 1);
  let mantissa = metres;
  while (mantissa >= 10) mantissa /= 10;
  expect([1, 2, 5], `the scale distance is a 1-2-5 value (got "${text}")`).toContain(Math.round(mantissa));
  const barPx = await page.evaluate(() => {
    const bar = document.querySelector(".toolkit-scale-bar");
    return bar ? Number.parseInt(bar.style.width, 10) : 0;
  });
  expect(barPx).toBeGreaterThanOrEqual(56);
  expect(barPx).toBeLessThanOrEqual(140);

  // no overlap with the resting chrome (§3.1, §8) — measured, not assumed
  const boxes = await chromeBoxes(page);
  for (const chrome of ["legend", "zoom", "sheet", "attribution"] as const) {
    expect(overlaps(boxes.bar, boxes[chrome]), `the bar overlaps the ${chrome}`).toBe(false);
  }

  // the phone sheet: the bar hides while the sheet is expanded (§3.1)
  if (isPhone(page)) {
    await expandSheet(page);
    await expect(bar).toBeHidden();
    // collapse again (the sheet's own toggle — inner disclosures carry
    // aria-expanded too): the bar returns
    await page.locator('[data-testid="bottom-sheet"] .u-sheet-toggle').click();
    await expect(bar).toBeVisible();
  }

  // Hide tools returns to just the compact button
  await control(page, "Hide tools").click();
  await expect(bar).toHaveCount(0);
  await expect(control(page, "Tools")).toBeVisible();
});

test("the readout follows the cursor on desktop, and the format toggles DD ↔ MGA94 (§3.3)", async ({ page }) => {
  failOnPageError(page);
  await openOverview(page);
  await openTools(page);

  const readout = page.locator(".toolkit-readout");
  await expect(readout).toHaveText(ddForm);
  const centre = (await readout.textContent()) ?? "";

  if (!isPhone(page)) {
    // the cursor drives the readout (a canvas point — the top-left panel
    // would swallow the move); leaving the map returns the centre
    const at = await mapPoint(page, 300);
    await page.mouse.move(at.x, at.y);
    await expect(readout).not.toHaveText(centre);
    await page.mouse.move(2, 2);
    await expect(readout).toHaveText(centre);
  }

  // MGA94: zone, grouped easting and northing (§3.3; the §6 accuracy is
  // unit-gated — here the shape and the toggle are the gate)
  const mga = control(page, "MGA94");
  await mga.click();
  await expect(mga).toHaveAttribute("aria-pressed", "true");
  await expect(readout).toHaveText(/^55 E \d{1,3}(,\d{3})* N \d{1,3}(,\d{3})*$/);
  await control(page, "DD").click();
  await expect(readout).toHaveText(ddForm);
});

test("a toolkit tool owns the taps: no selection, no hover, no camera move; a measure tool takes the pointer back and the drawing stays (§3.2)", async ({ page }) => {
  failOnPageError(page);
  await openOverview(page);
  await searchSuburb(page, "carlton");
  await settleCamera(page);
  const selected = page.locator(".suburb-label.is-selected");
  await expect(selected).toHaveCount(1);

  // best-effort control (a fine pointer): hovering a suburb normally
  // highlights its label, but the label may be collision-suppressed on
  // some engines (seen on WebKit). The gate below is that a toolkit-active
  // pointer never RE-ADDS hover after it is cleared — not that the map
  // hovers. Phones have no hover to take at all.
  if (!isPhone(page)) {
    const hoverPixel = await suburbPixel(page);
    if (hoverPixel) {
      await page.mouse.move(hoverPixel.x, hoverPixel.y);
      await page.waitForTimeout(300);
    }
    await page.mouse.move(2, 2);
    await expect(page.locator(".suburb-label.is-hover")).toHaveCount(0);
  }

  await openTools(page);
  const corridor = control(page, "Corridor buffer");
  await corridor.click();
  await expect(corridor).toHaveAttribute("aria-pressed", "true");
  const card = page.locator('[data-toolkit-card="corridor"]');
  await expect(card).toContainText("No points yet");

  // the camera must not move (a settling flight's easing tail may still
  // run on slower engines — seen drifting ~7 m on WebKit — while a real
  // tap-driven fly would move the view by hundreds of metres)
  const centreOf = () =>
    page.evaluate(() => {
      const map = (window as { __urbanicaMap?: { getCenter: () => { lat: number; lng: number } } })
        .__urbanicaMap;
      return map
        ? { lat: map.getCenter().lat, lng: map.getCenter().lng }
        : null;
    });
  await page.waitForTimeout(500);
  const mapCentreBefore = await centreOf();

  const { a, b } = await linePoints(page);
  // the first tap drifts a few px, as a real tap does (the 2026-12-31
  // bug: MapLibre's click dropped it and no point was added)
  await driftClick(page, a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await expect(page.locator(".toolkit-dot")).toHaveCount(2);
  // the ring and the centerline are drawn (§4.2)
  await expect(page.locator(".toolkit-corridor-fill")).toBeVisible();
  await expect(page.locator(".toolkit-corridor-line")).toBeVisible();
  await expect(card).toContainText(/Length [\d,.]+ (m|km)/);
  await expect(card).toContainText(/Area [\d,.]+ (m²|ha|km²)/);

  // the taps selected nothing, hovered nothing and moved nothing (§3.2, §8)
  await expect(selected).toHaveCount(1);
  if (!isPhone(page)) {
    const overMap = await mapPoint(page, 380);
    await page.mouse.move(overMap.x, overMap.y);
    await expect(page.locator(".suburb-label.is-hover")).toHaveCount(0);
  }
  const mapCentreAfter = await centreOf();
  if (mapCentreBefore && mapCentreAfter) {
    const movedMetres =
      Math.abs(mapCentreAfter.lat - mapCentreBefore.lat) * 111_000 +
      Math.abs(mapCentreAfter.lng - mapCentreBefore.lng) * 88_000;
    expect(movedMetres, "the taps never move the camera (beyond a settling tail)").toBeLessThan(100);
  }

  // a measure tool takes the pointer back: the toolkit's tool turns off,
  // its card hides, the drawing stays (§3.2's circles rule)
  const distance = control(page, "Measure distance");
  await distance.click();
  await expect(corridor).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-toolkit-card="corridor"]')).toHaveCount(0);
  await expect(page.locator(".toolkit-corridor-fill")).toBeVisible();
  await expect(page.locator(".toolkit-corridor-line")).toBeVisible();

  // and re-activating corridor turns the measure tool off in return
  await corridor.click();
  await expect(distance).toHaveAttribute("aria-pressed", "false");
  // the drawing is kept on re-activation (the measure toggle rule)
  await expect(page.locator(".toolkit-dot")).toHaveCount(2);
});

test("corridor: the width select and the step buttons change the area; Esc leaves nothing behind (§7 Phase 3)", async ({ page }) => {
  failOnPageError(page);
  await openOverview(page);
  await openTools(page);
  const corridor = control(page, "Corridor buffer");
  await corridor.click();
  const card = page.locator('[data-toolkit-card="corridor"]');

  const { a, b } = await linePoints(page);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await expect(card).toContainText(/Length [\d,.]+ (m|km)/);

  // the width select (§4.2's list): 100 m → 500 m must change the area
  const secondary = card.locator(".toolkit-result-secondary");
  const areaBefore = (await secondary.textContent()) ?? "";
  await page.getByLabel("Buffer width").selectOption({ label: "500 m" });
  await expect
    .poll(async () => (await secondary.textContent()) ?? "", { message: "the area text changes with the width" })
    .not.toBe(areaBefore);

  // the step button walks the same list the other way (the +/− keys are
  // unit-gated; a select holds focus and swallows them by design)
  const areaWide = (await secondary.textContent()) ?? "";
  await control(page, "Narrower buffer").click();
  await expect
    .poll(async () => (await secondary.textContent()) ?? "", { message: "the step button changes the width" })
    .not.toBe(areaWide);

  // Esc: the tool is off, nothing is drawn, no card remains (§4.2, §8)
  await page.keyboard.press("Escape");
  await expect(corridor).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".toolkit-corridor-fill")).toHaveCount(0);
  await expect(page.locator(".toolkit-corridor-line")).toHaveCount(0);
  await expect(page.locator(".toolkit-dot")).toHaveCount(0);
  await expect(page.locator('[data-toolkit-card]')).toHaveCount(0);
});

test("export: PNG and SVG download as urbanica-<name>-YYYYMMDD; print hides the chrome and keeps the footer (§7 Phase 4)", async ({ page }) => {
  failOnPageError(page);
  await openOverview(page);
  await openTools(page);

  // no suburb is selected: the footer falls back to the map title
  await control(page, "Export map").click();
  await expect(page.locator('[data-toolkit-card="export"]')).toBeVisible();
  // the overlay checkboxes start ticked: the file looks like the screen
  const exportCard = page.locator('[data-toolkit-card="export"]');
  for (const name of ["All overlays", "Landmarks", "Labels", "My drawings"]) {
    await expect(exportCard.getByRole("checkbox", { name }), name).toBeChecked();
  }
  const mapPng = page.waitForEvent("download");
  await control(page, "Download PNG").click();
  expect((await mapPng).suggestedFilename()).toMatch(/^urbanica-metropolitan-melbourne-\d{8}\.png$/);
  const mapSvg = page.waitForEvent("download");
  await control(page, "Download SVG").click();
  expect((await mapSvg).suggestedFilename()).toMatch(/^urbanica-metropolitan-melbourne-\d{8}\.svg$/);
  await control(page, "Close export").click();

  // a selected suburb names the file (§4.3's urbanica-<suburb> arm)
  await searchSuburb(page, "carlton");
  await settleCamera(page);
  const name = ((await page.locator(".suburb-label.is-selected").textContent()) ?? "").trim();
  expect(name.length, "the selected suburb's label names the file").toBeGreaterThan(0);
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  await control(page, "Export map").click();
  const suburbPng = page.waitForEvent("download");
  await control(page, "Download PNG").click();
  expect((await suburbPng).suggestedFilename()).toMatch(new RegExp(`^urbanica-${slug}-\\d{8}\\.png$`));

  // print: stub the dialog away, press the real button, then emulate the
  // media — the chrome hides and the header block carries the footer
  await page.evaluate(() => {
    Object.defineProperty(window, "print", { value: () => {}, configurable: true });
  });
  await control(page, "Print").click();
  await page.emulateMedia({ media: "print" });
  for (const chrome of [
    ".u-header",
    ".u-panel",
    '[data-testid="map-legend"]',
    ".u-sheet",
    ".zoom-buttons",
    ".measure-toolbar",
    ".toolkit-stack",
    ".maplibregl-ctrl-attrib",
  ]) {
    await expect(page.locator(chrome), `${chrome} hides in print`).toBeHidden();
  }
  const printHeader = page.locator(".toolkit-print-header");
  await expect(printHeader).toBeVisible();
  const printLine = printHeader.locator(".toolkit-print-line");
  await expect(printLine).toContainText(name);
  await expect(printLine).toContainText(/\d{1,2} \w+ \d{4}/);
  await expect(printLine).toContainText(/≈ 1:\d[\d,]*/);
  await expect(printHeader.locator(".toolkit-print-credits")).toContainText("OpenStreetMap");
  // back on screen the chrome returns
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator(".u-header")).toBeVisible();
});

test("export overlays: unticking Labels removes them from the SVG; All overlays restores", async ({ page }) => {
  failOnPageError(page);
  await openOverview(page);
  await openTools(page);
  await control(page, "Export map").click();
  const exportCard = page.locator('[data-toolkit-card="export"]');
  await expect(exportCard).toBeVisible();
  for (const name of ["All overlays", "Landmarks", "Labels", "My drawings"]) {
    await expect(exportCard.getByRole("checkbox", { name }), name).toBeChecked();
  }
  // a visible council label is in the SVG as its own text node
  const council = ((await page.locator(".lga-label:visible").first().textContent()) ?? "").trim();
  expect(council.length, "a visible council label at the overview").toBeGreaterThan(0);
  const withLabels = page.waitForEvent("download");
  await control(page, "Download SVG").click();
  const withPath = await (await withLabels).path();
  expect(withPath, "the SVG download landed").not.toBeNull();
  expect(readFileSync(withPath as string, "utf8")).toContain(`>${council}<`);
  // unticking Labels gives the clean map: that label leaves the file,
  // and All overlays unticks with it
  await exportCard.getByRole("checkbox", { name: "Labels" }).uncheck();
  await expect(exportCard.getByRole("checkbox", { name: "All overlays" })).not.toBeChecked();
  const clean = page.waitForEvent("download");
  await control(page, "Download SVG").click();
  const cleanPath = await (await clean).path();
  expect(readFileSync(cleanPath as string, "utf8")).not.toContain(`>${council}<`);
  // All overlays back on restores every checkbox
  await exportCard.getByRole("checkbox", { name: "All overlays" }).check();
  for (const name of ["All overlays", "Landmarks", "Labels", "My drawings"]) {
    await expect(exportCard.getByRole("checkbox", { name }), name).toBeChecked();
  }
  // no horizontal scroll with the card open (phone included)
  const scrolls = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(scrolls, "no horizontal scroll").toBe(false);
});

test("elevation: a drawn line yields a profile with stats and the terrain attribution, or the honest unavailable message — never a hang, never a page error (§7 Phase 5)", async ({ page }) => {
  failOnPageError(page);
  await openOverview(page);
  await searchSuburb(page, "carlton");
  await settleCamera(page);

  await openTools(page);
  const elevation = control(page, "Elevation profile");
  await elevation.click();
  await expect(elevation).toHaveAttribute("aria-pressed", "true");
  const card = page.locator('[data-toolkit-card="profile"]');
  await expect(card).toContainText("Tap the map to add points");

  // a short line at the locality view: a few z13 tiles, well under the
  // cap. Three taps, the first drifting a few px as a real tap does —
  // each one must add a point (the 2026-12-31 "No points yet" bug)
  const { a, b } = await linePoints(page);
  const c = await mapPoint(page, isPhone(page) ? 160 : 340, 60);
  await driftClick(page, a.x, a.y);
  await expect(page.locator(".toolkit-dot")).toHaveCount(1);
  await expect(card).toContainText("1 point");
  await page.mouse.click(b.x, b.y);
  await expect(page.locator(".toolkit-dot")).toHaveCount(2);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator(".toolkit-dot")).toHaveCount(3);
  await expect(card).not.toContainText("No points yet");
  await control(page, "Done").click();

  // either outcome is a pass (§4.4): the chart with stats and the
  // attribution, or "Elevation data unavailable" — bounded waits only
  const chart = card.locator(".toolkit-chart");
  const unavailable = card.getByText("Elevation data unavailable");
  await expect
    .poll(async () => (await chart.isVisible()) || (await unavailable.isVisible()), {
      timeout: 20_000,
      message: "the profile resolves to a chart or the honest message",
    })
    .toBe(true);

  if (await chart.isVisible()) {
    await expect(card.locator(".toolkit-stats")).toContainText(/Distance [\d,.]+ (m|km)/);
    await expect(card.locator(".toolkit-stats")).toContainText(/Min -?\d+ m/);
    await expect(card.locator(".toolkit-stats")).toContainText(/Max -?\d+ m/);
    await expect(card.locator(".toolkit-attribution")).toHaveText(
      "Terrain: Mapzen terrarium tiles via AWS Open Data",
    );
  }

  // either way the map and the selection are untouched
  await expect(page.locator(".suburb-label.is-selected")).toHaveCount(1);
});
