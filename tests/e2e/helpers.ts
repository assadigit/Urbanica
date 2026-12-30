/**
 * Shared driver for the Playwright gates. Everything here acts through
 * public interfaces only — the zoom buttons, the search box, deep links,
 * the contract's DOM hooks (orchestrator/CONTRACTS.md §5.2) and visible
 * text — never through imports from src/map/** or map internals.
 *
 * In-page observers come from scripts/e2e/lib/dom.mjs (self-contained
 * functions Playwright serialises into the page).
 */
import { expect, test, type Page } from "@playwright/test";
import {
  contrastRatio,
  focusIsVisible,
  hasMapHook,
  mapReady,
  markerAnchors,
  minContrastAgainst,
  overlaySnapshot,
  renderedFeatures,
  runningOverlayAnimations,
  samplePatches,
  setCanvasOnly,
  shellColor,
  transitionDurations,
  uiContrast,
  visibleCount,
  visibleElements,
  zoomBand,
} from "../../scripts/e2e/lib/dom.mjs";

export const BANDS = ["overview", "transition", "locality", "detail"] as const;
export type Band = (typeof BANDS)[number];

/** CONTRACTS §7 floors at the opening view, per viewport. */
export const OVERVIEW_FLOORS = {
  desktop: { lgaLabels: 20, suburbLabels: 0, centresExisting: 8 },
  phone: { lgaLabels: 10, suburbLabels: 0, centresExisting: 6 },
} as const;

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) <= 480;

export const snapshot = (page: Page) => page.evaluate(overlaySnapshot);

/** Waits until the canvas is painted and the loading state is gone. */
export const waitForMap = (page: Page) =>
  expect.poll(() => page.evaluate(mapReady), { timeout: 30_000, message: "map canvas painted" }).toBe(true);

/** Waits until the map shell reports the given zoom band (CONTRACTS §5.2). */
export const waitForBand = (page: Page, band: Band, timeout = 20_000) =>
  expect
    .poll(() => page.evaluate(zoomBand), { timeout, message: `data-zoom-band = ${band}` })
    .toBe(band);

/**
 * Waits until the camera has stopped moving: the zoom band and the
 * selected label's transform read the same twice in a row. A software-
 * rendered engine (Firefox under Xvfb) finishes a selection flight
 * later than Chromium, and a zoom click during the flight is overridden.
 */
export const settleCamera = async (page: Page, timeout = 20_000) => {
  let previous = "";
  await expect
    .poll(
      async () => {
        const state = await page.evaluate(() => {
          const band = document.querySelector('[data-testid="map"]')?.getAttribute("data-zoom-band") ?? "";
          const selected = document.querySelector(".suburb-label.is-selected");
          const transform = selected instanceof HTMLElement ? selected.style.transform : "";
          return `${band}|${transform}`;
        });
        const settled = state === previous && state !== "";
        previous = state;
        return settled;
      },
      { timeout, intervals: [300, 300, 300], message: "camera settled" },
    )
    .toBe(true);
};

/**
 * Steps the camera with the zoom buttons until the map shell reports the
 * wanted band. The opening view sits in the overview; a selection camera
 * usually lands in detail — both ends converge on the band in between.
 * Each click waits for the band to change (or settle) before the next
 * read. Fails when the hook is missing or the band cannot be reached in
 * `maxClicks` steps.
 */
export const zoomToBand = async (page: Page, target: Band, maxClicks = 6) => {
  const targetIndex = BANDS.indexOf(target);
  await settleCamera(page);
  for (let i = 0; i < maxClicks; i++) {
    const current = await page.evaluate(zoomBand);
    if (current === target) return;
    expect(current, "the map shell must carry data-zoom-band (CONTRACTS §5.2)").not.toBeNull();
    const index = BANDS.indexOf(current as Band);
    expect(index, `known zoom band, got "${current}"`).toBeGreaterThanOrEqual(0);
    const name = index < targetIndex ? "Zoom in" : "Zoom out";
    await page.getByRole("button", { name }).click();
    // the camera animates ~300 ms; the band is read again once it settled
    await page.waitForTimeout(400);
    await settleCamera(page, 5_000);
  }
  await waitForBand(page, target);
};

/** Picks a suburb through the search box (the public selection path). */
export const searchSuburb = async (page: Page, query: string) => {
  const input = page.getByTestId("search-box").locator("input");
  await input.click();
  await input.fill(query);
  await page.keyboard.press("Enter");
};

/** Flies to a locality and stops in the locality band — the contract's "zooming into <place>". */
export const flyToLocalityBand = async (page: Page, query: string) => {
  await searchSuburb(page, query);
  await expect
    .poll(() => page.evaluate(zoomBand), { timeout: 20_000, message: "the selection camera left the overview" })
    .not.toBe("overview");
  await settleCamera(page); // let the flight land before stepping
  await zoomToBand(page, "locality");
  await page.waitForTimeout(300); // one more placement pass at the final zoom
};

/** Reads a shipped data file through the site (the same bytes the app fetches). */
export const fetchData = async <T>(page: Page, url: string): Promise<T> => {
  const response = await page.request.get(url);
  expect(response.status(), `${url} is served`).toBe(200);
  return (await response.json()) as T;
};

/**
 * A shell surface by test id. Agent C renders the scope card, council
 * index and key centres in both the desktop panel and the phone sheet
 * (the inactive copy is display:none), so the test id matches two
 * elements; the visible instance is the one a visitor can use.
 */
export const surface = (page: Page, testId: string) => page.getByTestId(testId).filter({ visible: true }).first();

/** Expands the phone bottom sheet when it is collapsed (the sheet holds the scope card on phones). */
export const expandSheet = async (page: Page) => {
  const sheet = page.getByTestId("bottom-sheet");
  if (!(await sheet.isVisible().catch(() => false))) return;
  const toggle = sheet.locator("button[aria-expanded]").first();
  if ((await toggle.getAttribute("aria-expanded")) === "false") {
    await toggle.click();
    await page.waitForTimeout(500);
  }
};

/**
 * Opens a disclosure surface by its test id (the shell's public hook):
 * on phones it lives inside the bottom sheet, so the sheet is expanded
 * first; then the surface's own toggle is opened.
 */
export const openSurface = async (page: Page, testId: string) => {
  let panel = surface(page, testId);
  if (!(await panel.isVisible().catch(() => false))) await expandSheet(page);
  panel = surface(page, testId);
  await expect(panel, `${testId} surface is rendered`).toBeVisible();
  const toggle = panel.locator("button[aria-expanded]").first();
  if ((await toggle.count()) > 0 && (await toggle.getAttribute("aria-expanded")) === "false") {
    await toggle.click();
    await page.waitForTimeout(300);
  }
  return panel;
};

export const countVisible = (page: Page, selector: string) => page.evaluate(visibleCount, selector);
export const listVisible = (page: Page, selector: string, attrs: string[] = []) =>
  page.evaluate(visibleElements, { selector, attrs });

export const contrastAgainst = (page: Page, selector: string, surface: string) =>
  page.evaluate(minContrastAgainst, { selector, surface });

export {
  contrastRatio,
  focusIsVisible,
  minContrastAgainst,
  runningOverlayAnimations,
  shellColor,
  transitionDurations,
  uiContrast,
  zoomBand,
};

/** Any uncaught page error fails the test that was running (the existing suites' pattern). */
export const failOnPageError = (page: Page) => {
  page.on("pageerror", (error) => {
    throw new Error(`page error: ${error.message}`);
  });
};

/**
 * Opens the app on the metropolitan overview and waits until the
 * council-label floor is met and the first placement passes settle.
 */
export const openOverview = async (page: Page, settleMs = 800) => {
  await page.goto("/");
  await waitForMap(page);
  await waitForBand(page, "overview");
  const floors = isPhone(page) ? OVERVIEW_FLOORS.phone : OVERVIEW_FLOORS.desktop;
  await expect
    .poll(async () => (await snapshot(page)).lgaLabels, { timeout: 30_000, message: "council labels at the opening view" })
    .toBeGreaterThanOrEqual(floors.lgaLabels);
  await page.waitForTimeout(settleMs);
};

/**
 * Map surface tones the labels can sit on, read from the map shell's CSS
 * variables where the app defines them, with the committed contract
 * values (CONTRACTS §5.6 / the existing theme) as the floor set.
 */
export const mapSurfaces = async (page: Page): Promise<string[]> => {
  const land = await page.evaluate(shellColor, "--u-land");
  const regional = await page.evaluate(shellColor, "--u-regional-land");
  const surfaces = new Set<string>(["#ffffff", "#f7f8fa", "#eef0f3"]);
  for (const colour of [land, regional]) if (colour) surfaces.add(colour);
  return [...surfaces];
};

/**
 * A screen projection of the current view, fitted from public hooks
 * alone: the visible `.centre-marker[data-centre-id]` elements (CONTRACTS
 * §5.2) are centred on the projected point of the strategic-centres
 * feature with the same id (fetched as the app fetches it). MapLibre's
 * Web Mercator screen position is linear in longitude and in the Mercator
 * ordinate of latitude (at the opening view bearing 0, pitch 0), so a
 * least-squares line through the markers' anchors reproduces
 * `map.project()` for every other coordinate. With ≥ 3 markers the
 * residuals prove it: they must stay under 1 CSS px, or the fit (or the
 * marker anchoring) is wrong and the gate stops rather than sampling
 * the wrong pixel. The inverse is exact too, so a screen position can be
 * asked of the shipped polygons.
 */
export type Projection = {
  project: (lngLat: [number, number]) => { x: number; y: number };
  unproject: (point: { x: number; y: number }) => [number, number];
  /** CSS px per degree of longitude */
  scale: number;
  /** the equivalent zoom (256 px tiles), for the report */
  zoom: number;
  markers: number;
  maxResidualPx: number;
};

const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
/** inverse of mercatorY: the Gudermannian, latitude in degrees from the Mercator ordinate */
const mercatorLat = (y: number) => (Math.atan(Math.sinh(y)) * 180) / Math.PI;

const fitLine = (xs: number[], ys: number[]) => {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    numerator += (xs[i] - mx) * (ys[i] - my);
    denominator += (xs[i] - mx) ** 2;
  }
  const slope = numerator / denominator;
  const intercept = my - slope * mx;
  const residuals = xs.map((x, i) => Math.abs(slope * x + intercept - ys[i]));
  return { slope, intercept, maxResidual: Math.max(...residuals) };
};

type CentresFile = { features: { geometry: { coordinates: [number, number] }; properties: { centreId: string } }[] };

export const fitProjection = async (page: Page): Promise<Projection> => {
  const centres = await fetchData<CentresFile>(page, "/data/strategic-centres.geojson");
  const byId = new Map(centres.features.map((f) => [f.properties.centreId, f.geometry.coordinates]));
  const anchors = await page.evaluate(markerAnchors);
  const used = anchors.filter((anchor) => byId.has(anchor.id));
  expect(used.length, "visible .centre-marker[data-centre-id] anchors matched to strategic-centres.geojson").toBeGreaterThanOrEqual(3);
  for (const anchor of used) {
    if (anchor.tx === null || anchor.ty === null) continue;
    expect(Math.hypot(anchor.x - anchor.tx, anchor.y - anchor.ty), `${anchor.id}: the marker box centre is the projected point (the app's translate(-50%, -50%))`).toBeLessThanOrEqual(1);
  }
  const coordinates = used.map((anchor) => byId.get(anchor.id) ?? [Number.NaN, Number.NaN]);
  const lngs = coordinates.map(([lng]) => lng);
  const ys = coordinates.map(([, lat]) => mercatorY(lat));
  const fitX = fitLine(lngs, used.map((anchor) => anchor.x));
  const fitY = fitLine(ys, used.map((anchor) => anchor.y));
  const maxResidualPx = Math.max(fitX.maxResidual, fitY.maxResidual);
  expect(maxResidualPx, "projection residuals (CSS px) — the view is an unrotated Web Mercator frame and the markers are centred on their points").toBeLessThanOrEqual(1);
  return {
    project: ([lng, lat]) => ({ x: fitX.slope * lng + fitX.intercept, y: fitY.slope * mercatorY(lat) + fitY.intercept }),
    unproject: (point) => [(point.x - fitX.intercept) / fitX.slope, mercatorLat((point.y - fitY.intercept) / fitY.slope)],
    scale: fitX.slope,
    zoom: Math.log2((fitX.slope * 360) / 256),
    markers: used.length,
    maxResidualPx,
  };
};

/** A rectangular pixel patch of the viewport, in CSS px (inclusive edges). */
export type Patch = { id: string; x1: number; y1: number; x2: number; y2: number };

/** A square patch of ±radius CSS px around a projected point. */
export const around = (id: string, centre: { x: number; y: number }, radius: number): Patch => ({
  id,
  x1: Math.floor(centre.x - radius),
  y1: Math.floor(centre.y - radius),
  x2: Math.ceil(centre.x + radius),
  y2: Math.ceil(centre.y + radius),
});

export type PatchStats = {
  id: string;
  /** device-px box: x, y, width, height */
  box: [number, number, number, number];
  /** per-channel median RGB */
  median: [number, number, number];
  classes: { white: number; dark: number; blue: number; green: number; other: number };
  top: { colour: string; count: number }[];
};

/**
 * Screenshots the current view with the DOM overlays hidden (so the
 * sample is what MapLibre painted, not a label over it), decodes the PNG
 * in the page and summarises the patches. Overlays are restored after
 * the capture. Returns the PNG too, for evidence.
 */
export const sampleCanvas = async (page: Page, patches: Patch[]): Promise<{ png: Buffer; image: [number, number]; scale: [number, number]; patches: PatchStats[] }> => {
  const hidden = await page.evaluate(setCanvasOnly, true);
  expect(hidden, "overlay roots hidden for the canvas-only capture").toBeGreaterThan(0);
  try {
    await page.waitForTimeout(150); // one compositor frame with the overlays hidden
    const png = await page.screenshot({ type: "png" });
    const result = await page.evaluate(samplePatches, { b64: png.toString("base64"), patches });
    return { png, image: result.image, scale: result.scale, patches: result.patches };
  } finally {
    await page.evaluate(setCanvasOnly, false);
  }
};

export const hexOf = (rgb: number[]) => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;

const browserOf = (page: Page) => page.context().browser()?.browserType().name() ?? "unknown browser";

const whiteShare = (patch: PatchStats) => {
  const total = Object.values(patch.classes).reduce((a, b) => a + b, 0);
  return total === 0 ? 1 : patch.classes.white / total;
};

/**
 * Waits until MapLibre has PAINTED the canvas — not merely created it.
 * `mapReady` only proves the canvas element exists with a size; on a
 * software-GL engine (WebKit on the CI runners) the first frames can
 * arrive seconds after the DOM overlays are placed, and a sample taken
 * then reads pure white (PR #48: Royal Park's window was 672 white px on
 * WebKit desktop and phone while every label was already on screen).
 *
 * Polls a patch every 250 ms until fewer than half of its pixels are
 * pure white: either a geographic point projected through the current
 * view (the markers must be on screen for the fit) or a fixed patch.
 * After `timeout` it FAILS, naming the engine and the sampled colour —
 * a blank canvas is never skipped silently, so a runner on which an
 * engine never paints the overview is seen, not hidden.
 *
 * @returns the last patch statistics
 */
export const waitForPaintedCanvas = async (
  page: Page,
  options: { point?: [number, number]; patch?: Patch; label: string; timeout?: number },
): Promise<PatchStats> => {
  const timeout = options.timeout ?? 30_000;
  let patch: Patch;
  if (options.point) {
    const centre = (await fitProjection(page)).project(options.point);
    patch = around("paint-probe", centre, 4);
  } else if (options.patch) {
    patch = options.patch;
  } else {
    throw new Error("waitForPaintedCanvas needs a point or a patch");
  }
  const deadline = Date.now() + timeout;
  let last: PatchStats | null = null;
  while (Date.now() < deadline) {
    last = (await sampleCanvas(page, [patch])).patches[0];
    if (whiteShare(last) < 0.5) return last;
    await page.waitForTimeout(250);
  }
  throw new Error(
    `${browserOf(page)}: the canvas is still blank at ${options.label} (patch ${patch.x1},${patch.y1}–${patch.x2},${patch.y2} CSS px) after ${timeout / 1000} s — sampled median ${last ? hexOf(last.median) : "n/a"}, ${last ? `${Math.round(whiteShare(last) * 100)} % white` : "no sample"}; the DOM overlays render but the map has not painted`,
  );
};

/**
 * Waits until the scenery has landed at the overview: the bay sample
 * (Port Phillip Bay, [144.95, −38.30]) is blue. The scenery streams in
 * after the opening hierarchy (phase 3), so a painted land tone does not
 * imply painted water. Fails after `timeout`, naming the engine and the
 * sampled colour.
 */
export const waitForScenery = async (page: Page, timeout = 30_000): Promise<PatchStats> => {
  const centre = (await fitProjection(page)).project([144.95, -38.3]);
  const patch = around("bay", centre, 4);
  const deadline = Date.now() + timeout;
  let last: PatchStats | null = null;
  const isBlue = ([r, g, b]: number[]) => b > r + 10 && b >= g;
  while (Date.now() < deadline) {
    last = (await sampleCanvas(page, [patch])).patches[0];
    if (isBlue(last.median)) return last;
    await page.waitForTimeout(250);
  }
  throw new Error(
    `${browserOf(page)}: Port Phillip Bay at [144.95, −38.30] is still not blue after ${timeout / 1000} s — sampled median ${last ? hexOf(last.median) : "n/a"} (${last ? `${Math.round(whiteShare(last) * 100)} % white` : "no sample"}); the scenery (water, parks, regional context) has not painted`,
  );
};

/**
 * A projection read once the camera has stopped: the fitted scale must
 * agree across `reads` consecutive fits spaced 500 ms apart (1.5 s without
 * movement by default). Under software GL frames are sparse, so two reads
 * 300 ms apart can both fall between two frames of a running flight and
 * agree by accident (PR #48: the Firefox phone reset read the opening
 * scale 2.2 % off). Fails after `timeout` with the scales seen.
 */
export const stableProjection = async (page: Page, options: { reads?: number; timeout?: number } = {}): Promise<Projection> => {
  const reads = options.reads ?? 3;
  const deadline = Date.now() + (options.timeout ?? 30_000);
  const scales: number[] = [];
  let latest: Projection | null = null;
  while (Date.now() < deadline) {
    latest = await fitProjection(page);
    scales.push(latest.scale);
    const window = scales.slice(-reads);
    if (window.length === reads && Math.max(...window) / Math.min(...window) - 1 < 1e-3) return latest;
    await page.waitForTimeout(500);
  }
  throw new Error(`${browserOf(page)}: the camera did not settle within ${options.timeout ?? 30_000} ms — scales seen (px/°): ${scales.map((s) => s.toFixed(3)).join(", ")}`);
};


/* ---- the contract's test hook (CONTRACTS-DETAIL §6.1) ---- */

/** The message every hook-dependent helper gives when the hook is missing. */
export const MAP_HOOK_MISSING = "window.__urbanicaMap is not on the page — Agent B's test hook (CONTRACTS-DETAIL §6.1) is not in this build";

/** Whether the hook is on the page. */
export const mapHookPresent = (page: Page) => page.evaluate(hasMapHook);

/** Skips the running test with the contract reference when the hook is not on the page. */
export const skipWithoutMapHook = async (page: Page) => {
  test.skip(!(await page.evaluate(hasMapHook)), MAP_HOOK_MISSING);
};

/** Thrown by the hook-query helpers below when the test hook is missing. */
export class MapHookMissingError extends Error {
  constructor() {
    super(MAP_HOOK_MISSING);
    this.name = "MapHookMissingError";
  }
}

/**
 * What the hook's map has painted, narrowed to a source, a source layer,
 * a kind, layers and a screen box (CSS px [x1, y1, x2, y2]). Restored
 * from main (the release merge 10a868cc kept main's measure.e2e.ts,
 * whose `findRenderedPixel` walks these queries) after the round's rework
 * had dropped the hook-query family from this file.
 */
export type RenderedQuery = { source?: string; sourceLayer?: string; kind?: string; layers?: string[]; box?: number[] };
export type RenderedFeature = { layer: string; layerType: string; source: string; sourceLayer: string | null; properties: Record<string, unknown> };

export const rendered = async (page: Page, input: RenderedQuery): Promise<RenderedFeature[]> => {
  const hits = await page.evaluate(renderedFeatures, input);
  if (hits === null) throw new MapHookMissingError();
  return hits as RenderedFeature[];
};

/**
 * A screen point (CSS px) where the map renders a feature matching
 * `input`: a square grid of point queries around the screen centre,
 * `step` px apart out to `radius`. Null when nothing matches — the view
 * shows none of it, or the layer is out of its zoom range.
 */
export const findRenderedPixel = async (page: Page, input: Omit<RenderedQuery, "box">, radius = 240, step = 16) => {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  const cx = size.width / 2;
  const cy = size.height / 2;
  for (let ring = 0; ring <= radius; ring += step) {
    for (let dy = -ring; dy <= ring; dy += step) {
      for (let dx = -ring; dx <= ring; dx += step) {
        if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue; // the edge of the ring only
        const x = cx + dx;
        const y = cy + dy;
        if ((await rendered(page, { ...input, box: [x - 1, y - 1, x + 1, y + 1] })).length > 0) return { x, y };
      }
    }
  }
  return null;
};

/* ---- the request log (the search round's gates) ---- */

export type RequestEntry = { url: string; path: string; type: string; method: string; status: number | null; failed: string | null };

const requestLogs = new WeakMap<Page, Map<import("@playwright/test").Request, RequestEntry>>();

/**
 * Starts logging every request the page makes — the request, its response
 * status and, for a failed one, the browser's reason. Call it before the
 * page navigates. Installing twice is a no-op.
 */
export const trackRequests = (page: Page) => {
  if (requestLogs.has(page)) return requests(page);
  const entries = new Map<import("@playwright/test").Request, RequestEntry>();
  requestLogs.set(page, entries);
  page.on("request", (request) => {
    entries.set(request, { url: request.url(), path: new URL(request.url()).pathname, type: request.resourceType(), method: request.method(), status: null, failed: null });
  });
  page.on("response", (response) => {
    const entry = entries.get(response.request());
    if (entry) entry.status = response.status();
  });
  page.on("requestfailed", (request) => {
    const entry = entries.get(request);
    if (entry) entry.failed = request.failure()?.errorText ?? "failed";
  });
  return requests(page);
};

/** Every logged request so far, in order. */
export const requests = (page: Page): RequestEntry[] => {
  const entries = requestLogs.get(page);
  if (!entries) throw new Error("no request log for this page — call trackRequests(page) before it navigates");
  return [...entries.values()];
};
