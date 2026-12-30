/**
 * Scenery gates — the regression that turned the map black and white.
 *
 * On main (ed4de8e) `src/map/style.ts` never registered the `water` and
 * `parks` sources while `buildStyle()` added their layers; MapLibre
 * rejected the whole diffed style ("layers[8]: source "water" not
 * found"), so Port Phillip Bay, Western Port, every park, the regional
 * context and the station dots stopped painting after PR #37 — while
 * every DOM-hook gate stayed green, because the overlays are React, not
 * canvas. These gates look at what the visitor sees: the painted canvas.
 *
 * How the samples are taken
 *   1. Open the metropolitan overview and let it settle (the council
 *      labels' floor, CONTRACTS §7, then a short settle).
 *   2. Fit the view's projection from public hooks alone — the visible
 *      `.centre-marker[data-centre-id]` boxes are centred on the
 *      projected strategic-centres points, and the Mercator screen
 *      position is linear in longitude and in the Mercator ordinate of
 *      latitude (helpers.fitProjection). Residuals must be ≤ 1 CSS px.
 *      No import from src/map/**, no map instance.
 *   3. Wait until the canvas has PAINTED (helpers.waitForPaintedCanvas:
 *      the land sample is no longer pure white, polled every 250 ms for up
 *      to 30 s) and until the scenery has landed (helpers.waitForScenery:
 *      the bay is blue). A software-GL engine can place every DOM overlay
 *      seconds before the first painted frame (PR #48, WebKit on CI); a
 *      blank canvas after 30 s fails naming the engine and the colour.
 *   4. Hide the DOM overlays (visibility only), screenshot the page,
 *      decode the PNG inside the page (an <img> drawn into a 2D canvas,
 *      no PNG dependency) and classify the pixels of each patch.
 *
 * Sample points (WGS84), verified against the shipped files at test time
 * so a data change that moves a sample out of its feature is reported as
 * a stale sample, not as a product failure:
 *   - bay      Port Phillip Bay, open water south of the Nepean bank
 *              [144.95, −38.30] — inside the "Port Phillip Bay" feature.
 *   - park     Royal Park (Parkville). The brief's ≈ [144.955, −37.781]
 *              falls in a HOLE of the Royal Park polygon (the nearest
 *              park vertex is 36 m away) and, at the desktop overview,
 *              under the "Melbourne" council label; the sample is the
 *              park's deepest interior point [144.95305, −37.78451]
 *              (360 m from every edge), inside the "ROYAL PARK" feature.
 *   - regional [144.72, −37.40]: 9 km north of the perimeter at that
 *              longitude, inside Macedon Ranges Shire in
 *              regional-context-lgas.geojson. (The brief calls it
 *              "Mitchell ≈ [144.72, −37.40]"; Mitchell Shire lies east
 *              of 144.87 at that latitude — the point is in Macedon
 *              Ranges, which is what the shipped data says.)
 *   - land     [144.75, −37.55] in Hume, inside the perimeter and in no
 *              park or water feature (checked below).
 *
 * Tolerances (CSS px; the phone's screenshot is 2× and is scaled by the
 * screenshot's own size)
 *   - bay: the per-channel median of a 9×9 patch is blue-dominant
 *     (b > r + 10 and b ≥ g — both palettes: #dce7f2 and #cfe2f5) and
 *     ≥ 80 % of the patch's pixels are blue (the coast is far away).
 *   - park at the overview: the window is the ROYAL PARK feature's
 *     geographic bbox projected through the fitted projection plus 1 px;
 *     ≥ 20 % of its pixels must be green-dominant (g > r + 8 and
 *     g > b + 8). The park is 8 × 12 CSS px at the desktop overview
 *     (z ≈ 9.3) and 3 × 5 on the phone (z ≈ 8.2), so a single pixel
 *     would be a coin toss; the window is the park's own footprint.
 *   - park after flying to Parkville (the locality band, z ≥ 10.5): at
 *     least 1 % of the central window of the canvas (40–75 % of the
 *     width, 25–75 % of the height — never under the header, the panel
 *     or the sheet) is green-dominant. The markers that anchor the
 *     projection are off screen at this zoom, so the gate counts colour
 *     instead of sampling a point; Royal Park alone is hundreds of
 *     pixels here, and on main nothing is green.
 *   - station dots are not sampled: they paint only from zoom 14 and no
 *     public camera move frames the CBD grid deterministically at that
 *     zoom (measured: East Melbourne's flight leaves the grid under the
 *     panel, Melbourne's leaves it under the header). They arrive in the
 *     same style update as the water and parks — the bay turning blue is
 *     the proof that update was accepted — and stations.e2e.ts covers the
 *     station layer's data and label gate at zoom ≥ 15.5.
 *   - regional: the median of a 9×9 patch is at least 4 levels below
 *     white in some channel (measured 10 on a build with the sources
 *     registered; 0 on main) and the patch is neither water nor park.
 *   - land: the median of a 9×9 patch is neither blue nor green
 *     (the active land tone, land #f4f6f8 / #f5f4ec).
 */
import { expect, test, type Page } from "@playwright/test";
import { bboxOf, pointInGeometry } from "../lib/geo";
import {
  around,
  failOnPageError,
  fetchData,
  fitProjection,
  flyToLocalityBand,
  hexOf,
  openOverview,
  sampleCanvas,
  settleCamera,
  waitForPaintedCanvas,
  waitForScenery,
  type Patch,
  type PatchStats,
} from "./helpers";

type Feature = { type: string; geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> };
type File = { features: Feature[] };

const SAMPLES = {
  bay: [144.95, -38.3],
  park: [144.95305, -37.78451],
  regional: [144.72, -37.4],
  land: [144.75, -37.55],
} as const;

const PARK_NAME = "ROYAL PARK";
const PATCH_RADIUS = 4; // 9 × 9 CSS px
const BAY_BLUE_FRACTION = 0.8;
const PARK_GREEN_FRACTION_AT_OVERVIEW = 0.2;
const PARK_GREEN_SHARE_AT_LOCALITY = 0.01;
const REGIONAL_MIN_BELOW_WHITE = 4;

const fraction = (patch: PatchStats, cls: "blue" | "green") => {
  const total = Object.values(patch.classes).reduce((a, b) => a + b, 0);
  return total === 0 ? 0 : patch.classes[cls] / total;
};
const medianHex = (patch: PatchStats) => hexOf(patch.median);
const describe = (patch: PatchStats) =>
  `${patch.id}: median ${medianHex(patch)} in a ${patch.box[2]}×${patch.box[3]} device-px patch — white ${patch.classes.white}, blue ${patch.classes.blue}, green ${patch.classes.green}, dark ${patch.classes.dark}, other ${patch.classes.other}`;
const isBlue = ([r, g, b]: number[]) => b > r + 10 && b >= g;
const isGreen = ([r, g, b]: number[]) => g > r + 8 && g > b + 8;

/** The shipped files the samples are verified against and the windows derived from them. */
const loadScenery = async (page: Page) => {
  const [water, parks, regional, metro] = await Promise.all([
    fetchData<File>(page, "/data/water.geojson"),
    fetchData<File>(page, "/data/parks.geojson"),
    fetchData<File>(page, "/data/regional-context-lgas.geojson"),
    fetchData<File>(page, "/data/metro-boundary.geojson"),
  ]);
  const containing = (point: [number, number], file: File, key: string) =>
    file.features.filter((f) => pointInGeometry(point, f.geometry)).map((f) => String(f.properties[key] ?? "?"));

  expect(containing(SAMPLES.bay, water, "name"), "the bay sample is inside a water feature").toContain("Port Phillip Bay");
  const parkFeatures = parks.features.filter((f) => f.properties.name === PARK_NAME);
  expect(parkFeatures, `${PARK_NAME} is in parks.geojson`).toHaveLength(1);
  expect(pointInGeometry(SAMPLES.park, parkFeatures[0].geometry), "the park sample is inside the Royal Park polygon").toBe(true);
  expect(containing(SAMPLES.regional, regional, "name").length, "the regional sample is inside a regional-context LGA").toBeGreaterThan(0);
  expect(pointInGeometry(SAMPLES.regional, metro.features[0].geometry), "the regional sample is outside the active perimeter").toBe(false);
  expect(pointInGeometry(SAMPLES.land, metro.features[0].geometry), "the land sample is inside the perimeter").toBe(true);
  expect(containing(SAMPLES.land, parks, "name"), "the land sample is in no park").toEqual([]);
  expect(containing(SAMPLES.land, water, "name"), "the land sample is in no water").toEqual([]);

  return { regional: containing(SAMPLES.regional, regional, "name"), parkBbox: bboxOf(parkFeatures[0].geometry) };
};

/** A MapLibre style error is the root cause these gates exist for — surface it beside the pixels. */
const styleErrors = (page: Page) => {
  const messages: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/layers\[\d+\]|source .* not found|style/i.test(text)) messages.push(text);
  });
  return messages;
};

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
});

test.describe("scenery at the metropolitan overview (spec §9.2, §9.3; round-2 regression)", () => {
  test("Port Phillip Bay is blue, Royal Park is green and the regional context is not white", async ({ page }, testInfo) => {
    const errors = styleErrors(page);
    await openOverview(page, 1_500);
    const scenery = await loadScenery(page);
    const projection = await fitProjection(page);
    const size = page.viewportSize();
    expect(size).not.toBeNull();

    const project = (point: readonly [number, number]) => projection.project([point[0], point[1]]);
    const at = (point: readonly [number, number]) => {
      const screen = project(point);
      expect(screen.x, `${point.join(",")} is on screen (x)`).toBeGreaterThan(0);
      expect(screen.x, `${point.join(",")} is on screen (x)`).toBeLessThan(size?.width ?? 0);
      expect(screen.y, `${point.join(",")} is on screen (y)`).toBeGreaterThan(0);
      expect(screen.y, `${point.join(",")} is on screen (y)`).toBeLessThan(size?.height ?? 0);
      return screen;
    };
    const bay = at(SAMPLES.bay);
    at(SAMPLES.park);
    const regional = at(SAMPLES.regional);
    const land = at(SAMPLES.land);

    // the park window: the feature's geographic bbox through the projection, plus 1 px
    const parkCornerA = project([scenery.parkBbox[0], scenery.parkBbox[1]]);
    const parkCornerB = project([scenery.parkBbox[2], scenery.parkBbox[3]]);
    const parkWindow = {
      id: "park-window",
      x1: Math.floor(Math.min(parkCornerA.x, parkCornerB.x) - 1),
      y1: Math.floor(Math.min(parkCornerA.y, parkCornerB.y) - 1),
      x2: Math.ceil(Math.max(parkCornerA.x, parkCornerB.x) + 1),
      y2: Math.ceil(Math.max(parkCornerA.y, parkCornerB.y) + 1),
    };

    const read = async () =>
      sampleCanvas(page, [around("bay", bay, PATCH_RADIUS), parkWindow, around("regional", regional, PATCH_RADIUS), around("land", land, PATCH_RADIUS)]);
    // a software-GL engine paints seconds after the overlays are placed: wait
    // for the land tone, then for the scenery (phase 3) — the bay turning blue;
    // each wait fails naming the engine and the sampled colour, never a skip
    await waitForPaintedCanvas(page, { point: SAMPLES.land, label: "the land sample [144.75, −37.55]" });
    try {
      await waitForScenery(page);
    } catch (error) {
      const blank = await read();
      testInfo.annotations.push({ type: "scenery", description: `while waiting for the scenery: ${blank.patches.map(describe).join("\n")}` });
      throw error;
    }
    const sample = await read();
    const byId = Object.fromEntries(sample.patches.map((patch) => [patch.id, patch]));
    const report = sample.patches.map(describe).join("\n");
    testInfo.annotations.push({
      type: "scenery",
      description: `zoom ${projection.zoom.toFixed(2)} from ${projection.markers} markers (max residual ${projection.maxResidualPx.toFixed(3)} px); screenshot ${sample.image.join("×")} at ${sample.scale.map((s) => s.toFixed(2)).join("×")} device px per CSS px\n${report}`,
    });
    await testInfo.attach(`scenery-overview-${size?.width}x${size?.height}`, { body: sample.png, contentType: "image/png" });

    expect(isBlue(byId.bay.median), `Port Phillip Bay at ${SAMPLES.bay} is blue-dominant\n${report}`).toBe(true);
    expect(fraction(byId.bay, "blue"), `the bay patch is water, not a coast or a label\n${report}`).toBeGreaterThanOrEqual(BAY_BLUE_FRACTION);
    expect(fraction(byId["park-window"], "green"), `Royal Park's footprint at ${SAMPLES.park} has green pixels\n${report}`).toBeGreaterThanOrEqual(PARK_GREEN_FRACTION_AT_OVERVIEW);
    expect(255 - Math.min(...byId.regional.median), `the regional context at ${SAMPLES.regional} (${scenery.regional.join(", ")}) differs from white\n${report}`).toBeGreaterThanOrEqual(REGIONAL_MIN_BELOW_WHITE);
    expect(isBlue(byId.regional.median) || isGreen(byId.regional.median), `the regional tone is neither water nor park\n${report}`).toBe(false);
    expect(isBlue(byId.land.median) || isGreen(byId.land.median), `active land at ${SAMPLES.land} is neither water nor park\n${report}`).toBe(false);
    // the root cause, named: MapLibre rejects the diffed style when a layer
    // names a source the style did not register (on main: `layers[8]:
    // source "water" not found`) — the console error is the diagnosis
    expect(errors.map((text) => text.split("\n")[0]), "no MapLibre style error in the console").toEqual([]);
  });

  test("every request of the opening comes from the site itself — no third-party tiles, fonts or APIs (spec §8.4, §11)", async ({ page }, testInfo) => {
    const hosts = new Set<string>();
    page.on("request", (request) => hosts.add(new URL(request.url()).host));
    await openOverview(page, 2_500);
    const own = new URL(page.url()).host;
    const foreign = [...hosts].filter((host) => host !== own);
    testInfo.annotations.push({ type: "requests", description: `${hosts.size} host(s): ${[...hosts].join(", ")}` });
    expect(foreign, "hosts other than the site's own").toEqual([]);
  });
});

test.describe("scenery at the locality band (spec §8.4: water and parks at every zoom)", () => {
  /**
   * At these zooms the strategic-centre markers that anchor the
   * projection are mostly off screen, so the gates count colour classes
   * over a central window of the canvas-only screenshot instead of
   * sampling a projected point: the UI (header, panel, sheet) never
   * reaches it, and with the overlays hidden nothing but the painted
   * canvas is in it.
   */
  const centralWindow = (page: Page): Patch => {
    const size = page.viewportSize();
    const width = size?.width ?? 1280;
    const height = size?.height ?? 800;
    return { id: "central", x1: Math.round(width * 0.4), y1: Math.round(height * 0.25), x2: Math.round(width * 0.75), y2: Math.round(height * 0.75) };
  };
  const total = (patch: PatchStats) => Object.values(patch.classes).reduce((a, b) => a + b, 0);
  const share = (patch: PatchStats, cls: "green") => patch.classes[cls] / total(patch);

  test("after flying to Parkville the park tone covers a visible share of the canvas", async ({ page }, testInfo) => {
    await openOverview(page);
    await flyToLocalityBand(page, "parkville"); // Royal Park lies in the Parkville locality
    await settleCamera(page);
    await page.waitForTimeout(1_500);
    // the markers that anchor a projected probe are off screen here: wait on the window itself
    await waitForPaintedCanvas(page, { patch: centralWindow(page), label: "the central window after flying to Parkville" });
    const sample = await sampleCanvas(page, [centralWindow(page)]);
    const report = describe(sample.patches[0]);
    testInfo.annotations.push({ type: "scenery", description: `parkville locality band — ${report}` });
    await testInfo.attach(`scenery-locality-${page.viewportSize()?.width}x${page.viewportSize()?.height}`, { body: sample.png, contentType: "image/png" });
    expect(share(sample.patches[0], "green"), `park-green share of the central window after flying to Parkville\n${report}`).toBeGreaterThanOrEqual(PARK_GREEN_SHARE_AT_LOCALITY);
  });
});
