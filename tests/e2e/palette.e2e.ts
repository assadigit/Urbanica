/**
 * Palette and accessibility gates for the round-2 palette amendment
 * (orchestrator/VISUAL-FIDELITY-ROUND.md §2; spec §10 "Accessibility and
 * motion"; docs/UI-UX-LAWS.md §7). They read what the page computes and
 * what the canvas painted — never the theme module:
 *
 *  - label colours from computed styles (`.lga-label`, `.suburb-label`,
 *    the lock markers' text);
 *  - fills from the painted canvas (the scenery gates' sample points: the
 *    bay for water, Royal Park's dominant green for parks, the regional
 *    tone and the active land) and, for the regional tone, the legend
 *    swatch that imports the theme (`.u-swatch-regional`), taking the
 *    darker of the two as the worst case;
 *  - the perimeter tone from the legend swatch (`.u-swatch-perimeter`)
 *    and at vertices of the shipped perimeter, where the line must be
 *    painted in that tone.
 *
 * Every pixel sample waits for the canvas to have painted and for the
 * scenery to have landed first (helpers.waitForPaintedCanvas /
 * waitForScenery, 30 s, failing with the engine's name and the sampled
 * colour), and the reset reads the camera through helpers.stableProjection.
 *
 * Contrast is WCAG 2.x relative luminance (helpers.contrastRatio); AA
 * needs 4.5:1 for text of this size. "Distinct from the canvas" means the
 * measured fill sits at least 8 levels (of 255) below white in some
 * channel — the previous land tone #f4f6f8 (7 levels) fails it, the
 * amendment's ivory #f5f4ec (19 levels) passes.
 *
 * Lock markers and the reset button are Agent B's round-2 controls: the
 * gates look for the brief's literal names (`aria-label="Outside current
 * MVP coverage"`, the button "Metropolitan view") and fail with a clear
 * message until they ship.
 */
import { expect, test, type Page } from "@playwright/test";
import { bboxOf, partsOf, pointInGeometry } from "../lib/geo";
import {
  around,
  contrastRatio,
  failOnPageError,
  fetchData,
  fitProjection,
  flyToLocalityBand,
  hexOf,
  isPhone,
  listVisible,
  openOverview,
  runningOverlayAnimations,
  sampleCanvas,
  stableProjection,
  transitionDurations,
  waitForBand,
  waitForPaintedCanvas,
  waitForScenery,
  zoomToBand,
} from "./helpers";

type Geometry = { type: string; coordinates: unknown };
type File = { features: { type: string; geometry: Geometry; properties: Record<string, unknown> }[] };

const LOCK_NAME = "Outside metropolitan Melbourne";
const LOCK_TEXT = "Outside metropolitan Melbourne";
const LOCK_SELECTOR = `[aria-label="${LOCK_NAME}"]`;
const RESET_NAME = "Metropolitan view";
const AA = 4.5;
const LAND_MIN_BELOW_WHITE = 8;
const PERIMETER_TOLERANCE = 24; // levels per channel

/** the scenery gates' sample points (tests/e2e/scenery.e2e.ts) */
const POINTS = {
  bay: [144.95, -38.3],
  park: [144.95305, -37.78451],
  regional: [144.72, -37.4],
  land: [144.75, -37.55],
} as const;

const hexToRgb = (hex: string): number[] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** "#rrggbb" from a computed CSS colour (alpha flattened onto white). */
const toHex = (cssColour: string): string => {
  const trimmed = cssColour.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  const match = /rgba?\(([^)]+)\)/.exec(cssColour);
  if (!match) throw new Error(`not an rgb() colour: ${cssColour}`);
  const [r, g, b, a = 1] = match[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return hexOf([r, g, b].map((c) => Math.round(c * a + 255 * (1 - a))));
};

/** The computed colours of a selector's visible elements. */
const computedColours = async (page: Page, selector: string, property = "color"): Promise<string[]> => {
  const colours = await page.evaluate(
    ({ selector, property }) =>
      [...document.querySelectorAll(selector)]
        .filter((element) => {
          const style = getComputedStyle(element);
          if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        })
        .map((element) => getComputedStyle(element).getPropertyValue(property)),
    { selector, property },
  );
  expect(colours.length, `${selector} is visible (for its computed ${property})`).toBeGreaterThan(0);
  return colours;
};

const isGreenPx = ([r, g, b]: number[]) => g > r + 8 && g > b + 8;
const colourHex = (entry: string) => hexOf(entry.split(",").map(Number));

/** The four fills as painted at the overview — once the canvas has painted and the scenery has landed. */
const paintedFills = async (page: Page) => {
  const parks = await fetchData<File>(page, "/data/parks.geojson");
  await waitForPaintedCanvas(page, { point: POINTS.land, label: "the land sample [144.75, −37.55]" });
  await waitForScenery(page);
  const projection = await fitProjection(page);
  const parkFeature = parks.features.find((f) => f.properties.name === "ROYAL PARK");
  expect(parkFeature, "ROYAL PARK in parks.geojson").toBeDefined();
  if (!parkFeature) throw new Error("ROYAL PARK missing");
  const box = bboxOf(parkFeature.geometry);
  const a = projection.project([box[0], box[1]]);
  const b = projection.project([box[2], box[3]]);
  const sample = await sampleCanvas(page, [
    around("water", projection.project(POINTS.bay), 4),
    { id: "park", x1: Math.floor(Math.min(a.x, b.x) - 1), y1: Math.floor(Math.min(a.y, b.y) - 1), x2: Math.ceil(Math.max(a.x, b.x) + 1), y2: Math.ceil(Math.max(a.y, b.y) + 1) },
    around("regional", projection.project(POINTS.regional), 4),
    around("land", projection.project(POINTS.land), 4),
  ]);
  const byId = Object.fromEntries(sample.patches.map((patch) => [patch.id, patch]));
  const green = byId.park.top.find((entry) => isGreenPx(entry.colour.split(",").map(Number)));
  expect(green, `Royal Park's window has a dominant park green\n${JSON.stringify(byId.park.top)}`).toBeDefined();
  return {
    water: hexOf(byId.water.median),
    park: green ? colourHex(green.colour) : "#000000",
    regional: hexOf(byId.regional.median),
    land: hexOf(byId.land.median),
  };
};

/** The interface-free canvas (CONTRACTS §5.4 paddings) for the current viewport. */
const freeCanvas = (page: Page) => {
  const size = page.viewportSize();
  const width = size?.width ?? 1280;
  const height = size?.height ?? 800;
  return isPhone(page) ? { x1: 0, y1: 110, x2: width, y2: height - 120 } : { x1: 380, y1: 70, x2: width - 96, y2: height - 32 };
};

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
});

test.describe("palette amendment (VISUAL-FIDELITY-ROUND §2): label contrast against every fill", () => {
  test("council and locality labels reach 4.5:1 on land, water, park and regional fills; land reads distinct from white", async ({ page }, testInfo) => {
    await openOverview(page, 1_500);
    const fills = await paintedFills(page);
    // the legend swatch imports the theme token; the painted regional tone is
    // the fade-blended one — the darker of the two (the higher contrast
    // against white) is the worst case for dark text
    const regionalSwatch = toHex(await page.locator(".map-shell").first().evaluate((element) => getComputedStyle(element).getPropertyValue("--u-regional-land")));
    const regionalWorst = contrastRatio(regionalSwatch, "#ffffff") > contrastRatio(fills.regional, "#ffffff") ? regionalSwatch : fills.regional;
    const surfaces: Record<string, string> = { land: fills.land, water: fills.water, park: fills.park, regional: regionalWorst };
    const results: string[] = [];

    const council = toHex((await computedColours(page, ".lga-label[data-lga-id]"))[0]);
    // spec §8.1: council labels are larger and semibold
    const councilType = await page.locator(".lga-label[data-lga-id]").first().evaluate((element) => ({ weight: Number(getComputedStyle(element).fontWeight), size: Number.parseFloat(getComputedStyle(element).fontSize) }));
    expect(councilType.weight, "council labels are semibold or bolder (font-weight ≥ 600)").toBeGreaterThanOrEqual(600);
    for (const [name, fill] of Object.entries(surfaces)) {
      const ratio = contrastRatio(council, fill);
      results.push(`council ${council} on ${name} ${fill}: ${ratio.toFixed(2)}`);
      expect(ratio, `council label ${council} on the ${name} fill ${fill}`).toBeGreaterThanOrEqual(AA);
    }

    // locality labels paint from the transition band on: measure them in inner Melbourne
    await flyToLocalityBand(page, "carlton");
    const locality = toHex((await computedColours(page, ".suburb-label"))[0]);
    // spec §8.3: locality labels are smaller and regular-weight (lighter than
    // the semibold council labels; 400 or 500, never semibold or bold)
    const localityType = await page.locator(".suburb-label").first().evaluate((element) => ({ weight: Number(getComputedStyle(element).fontWeight), size: Number.parseFloat(getComputedStyle(element).fontSize) }));
    expect(localityType.weight, "locality labels are regular-weight (font-weight < 600)").toBeLessThan(600);
    expect(localityType.size, "locality labels are smaller than council labels").toBeLessThan(councilType.size);
    results.push(`council ${councilType.weight} ${councilType.size}px, locality ${localityType.weight} ${localityType.size}px`);
    for (const [name, fill] of Object.entries(surfaces)) {
      const ratio = contrastRatio(locality, fill);
      results.push(`locality ${locality} on ${name} ${fill}: ${ratio.toFixed(2)}`);
      expect(ratio, `locality label ${locality} on the ${name} fill ${fill}`).toBeGreaterThanOrEqual(AA);
    }

    expect(255 - Math.min(...hexToRgb(fills.land)), `the active land ${fills.land} reads distinct from the white canvas (≥ ${LAND_MIN_BELOW_WHITE} levels below white)`).toBeGreaterThanOrEqual(LAND_MIN_BELOW_WHITE);
    testInfo.annotations.push({ type: "contrast", description: results.join("; ") });
  });

  test("the perimeter is painted in the perimeter tone at vertices of the shipped boundary", async ({ page }) => {
    await openOverview(page, 1_500);
    const metro = await fetchData<File>(page, "/data/metro-boundary.geojson");
    await waitForPaintedCanvas(page, { point: POINTS.land, label: "the land sample [144.75, −37.55]" });
    const projection = await fitProjection(page);
    const swatch = toHex(await page.locator(".map-shell").first().evaluate((element) => getComputedStyle(element).getPropertyValue("--u-perimeter")));
    const free = freeCanvas(page);
    // outer-ring vertices lie on the line; several are tried so that one under
    // a label or a zoom control does not decide the gate
    const patches = partsOf(metro.features[0].geometry)
      .flatMap((part) => part.outer)
      .filter((_, index) => index % 7 === 0)
      .map(([lng, lat]) => projection.project([lng, lat]))
      .filter((p) => p.x > free.x1 + 4 && p.y > free.y1 + 4 && p.x < free.x2 - 4 && p.y < free.y2 - 4)
      .slice(0, 8)
      .map((p, i) => around(`perimeter-${i}`, p, 2));
    expect(patches.length, "perimeter vertices on screen in the free canvas").toBeGreaterThan(0);
    const sample = await sampleCanvas(page, patches);
    const target = hexToRgb(swatch);
    const near = (rgb: number[]) => Math.max(...rgb.map((c, i) => Math.abs(c - target[i]))) <= PERIMETER_TOLERANCE;
    const painted = sample.patches.filter((patch) => patch.top.some((entry) => near(entry.colour.split(",").map(Number)))).length;
    const report = sample.patches.map((p) => `${p.id}: ${p.top.map((t) => `${t.colour}×${t.count}`).join(" ")}`).join("; ");
    expect(painted, `perimeter vertices painted within ${PERIMETER_TOLERANCE} levels of the legend tone ${swatch}\n${report}`).toBeGreaterThan(0);
    expect(painted / patches.length, `most sampled perimeter vertices show the perimeter tone\n${report}`).toBeGreaterThanOrEqual(0.5);
  });
});

test.describe("lock markers (VISUAL-FIDELITY-ROUND §2 lockLabel; spec §10 accessible names)", () => {
  test("at most three, named \"Outside metropolitan Melbourne\", outside active coverage, legible on white and on the regional tone", async ({ page }, testInfo) => {
    await openOverview(page, 1_500);
    const [regional, metro] = await Promise.all([fetchData<File>(page, "/data/regional-context-lgas.geojson"), fetchData<File>(page, "/data/metro-boundary.geojson")]);
    const locks = await listVisible(page, LOCK_SELECTOR, ["aria-label"]);
    expect(locks.length, "visible lock markers at the overview (the brief allows up to three)").toBeLessThanOrEqual(3);
    testInfo.annotations.push({ type: "locks", description: locks.length === 0 ? "no lock markers are rendered (allowed: \"up to three\")" : `${locks.length} lock marker(s)` });
    if (locks.length === 0) return;

    const projection = await fitProjection(page);
    const fills = await paintedFills(page);
    for (const [index, lock] of locks.entries()) {
      const element = page.locator(LOCK_SELECTOR).nth(index);
      await expect(element, "the lock has its accessible name").toHaveAccessibleName(LOCK_NAME);
      await expect(element, "the lock's visible text is the brief's").toContainText(LOCK_TEXT);
      // never inside active coverage: unproject the marker's box centre and ask the shipped polygons
      const [lng, lat] = projection.unproject({ x: lock.box.x + lock.box.w / 2, y: lock.box.y + lock.box.h / 2 });
      expect(pointInGeometry([lng, lat], metro.features[0].geometry), `lock at ${lng.toFixed(3)}, ${lat.toFixed(3)} is outside the active perimeter`).toBe(false);
      expect(regional.features.some((f) => pointInGeometry([lng, lat], f.geometry)), `lock at ${lng.toFixed(3)}, ${lat.toFixed(3)} sits on a regional LGA`).toBe(true);
    }
    const lockColour = toHex((await computedColours(page, LOCK_SELECTOR))[0]);
    expect(contrastRatio(lockColour, "#ffffff"), `lock text ${lockColour} on white`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(lockColour, fills.regional), `lock text ${lockColour} on the regional tone ${fills.regional}`).toBeGreaterThanOrEqual(AA);
  });
});

test.describe("the reset button (VISUAL-FIDELITY-ROUND §2 B.6): \"Metropolitan view\"", () => {
  test("is a named control at the overview and restores the metropolitan fit after zooming in", async ({ page }, testInfo) => {
    await openOverview(page, 1_500);
    const reset = page.getByRole("button", { name: RESET_NAME });
    await expect(reset, `a button named "${RESET_NAME}"`).toBeVisible();
    const metro = await fetchData<File>(page, "/data/metro-boundary.geojson");
    // read each camera once it has stopped: the scale must agree across three
    // fits 500 ms apart (sparse frames on a software-GL engine can fool a
    // two-read settle — PR #48, Firefox phone read the opening 2.2 % off)
    const opening = await stableProjection(page);
    // leave the overview with the public zoom buttons, then reset
    await zoomToBand(page, "locality"); // (its own settle; too few markers remain on screen to fit a projection here)
    await reset.click();
    await waitForBand(page, "overview");
    const after = await stableProjection(page);
    expect(Math.abs(after.scale - opening.scale) / opening.scale, "the reset restores the opening scale (within 1 %)").toBeLessThanOrEqual(0.01);
    // the whole derived boundary is back inside the interface-free canvas (CONTRACTS §5.4 paddings)
    const box = bboxOf(metro.features[0].geometry);
    const tl = after.project([box[0], box[3]]);
    const br = after.project([box[2], box[1]]);
    const free = freeCanvas(page);
    expect(tl.x, "the perimeter's west edge is clear of the panel").toBeGreaterThanOrEqual(free.x1 - 1);
    expect(tl.y, "the perimeter's north edge is below the header").toBeGreaterThanOrEqual(free.y1 - 1);
    expect(br.x, "the perimeter's east edge stays inside the canvas").toBeLessThanOrEqual(free.x2 + 1);
    expect(br.y, "the perimeter's south edge stays above the sheet / margin").toBeLessThanOrEqual(free.y2 + 1);
    testInfo.annotations.push({
      type: "reset",
      description: `opening scale ${opening.scale.toFixed(3)} px/°, after reset ${after.scale.toFixed(3)} px/° (zoom ${after.zoom.toFixed(2)}); perimeter box ${Math.round(tl.x)},${Math.round(tl.y)}–${Math.round(br.x)},${Math.round(br.y)}; free canvas ${JSON.stringify(free)}`,
    });
  });
});

test.describe("prefers-reduced-motion with the new controls (spec §10; UI-UX-LAWS §7)", () => {
  test.use({ reducedMotion: "reduce" });

  test("the reset, the zoom buttons and the lock markers do not animate; the view still resets", async ({ page }) => {
    await openOverview(page, 1_500);
    for (const selector of [".zoom-button", LOCK_SELECTOR, `button[aria-label="${RESET_NAME}"]`]) {
      for (const duration of await page.evaluate(transitionDurations, selector)) {
        expect(duration, `${selector} transition under reduced motion (ms)`).toBeLessThanOrEqual(50);
      }
    }
    await zoomToBand(page, "locality");
    const reset = page.getByRole("button", { name: RESET_NAME });
    await expect(reset, `a button named "${RESET_NAME}"`).toBeVisible();
    await reset.click();
    await waitForBand(page, "overview");
    await expect.poll(() => page.evaluate(runningOverlayAnimations), { timeout: 5_000, message: "no overlay animation runs after the reset" }).toBe(0);
  });
});
