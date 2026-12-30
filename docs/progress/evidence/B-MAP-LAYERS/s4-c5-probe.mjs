/**
 * C-5 browser probe (REQUEST C-5, docs/progress/C-UI-SHELL.md session 2):
 * the bus sub-toggle follows its parent group. Driven entirely through the
 * app's public UI — the search box, the zoom buttons, the floating legend
 * ("Map layers") and its overlay rows — plus the contract's test hook
 * window.__urbanicaMap (CONTRACTS-DETAIL §6.1). Two phases:
 *
 *   A (the loader gate): bus stored on, transit unticked at the opening
 *      view, then the camera climbs into the detail band over Footscray.
 *      Asserts ZERO requests for /data/transit/bus-lines.geojson (the 1 MB
 *      file the defect fetched), the tile-backed bus stop layer hidden
 *      (getLayoutProperty "detail-stop-bus" → "none"), the bus line layer
 *      never in the style, and the stored bus flag still true.
 *
 *   B (the visibility gate, C's pixel repro): both flags on at the detail
 *      band — the bus file loads once, legitimately — then transit is
 *      unticked and the loaded bus line layer must flip to "none"
 *      (pre-fix it kept drawing: C measured 117→120 px unchanged).
 *
 * Run: node docs/progress/evidence/B-MAP-LAYERS/s4-c5-probe.mjs [base-url]
 * against `node scripts/e2e/serve.mjs --port 4175 --fixture
 * tests/fixtures/detail-tiles` over a fresh `npm run build`.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const BASE = process.argv[2] ?? "http://127.0.0.1:4175";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const results = { base: BASE, phases: {} };
const failures = [];
const check = (phase, name, ok, detail) => {
  results.phases[phase] ??= {};
  results.phases[phase][name] = { ok, detail };
  if (!ok) failures.push(`${phase}: ${name} (${detail})`);
  console.log(`${ok ? "PASS" : "FAIL"} [${phase}] ${name} — ${detail}`);
};

const camera = (page) =>
  page.evaluate(() => {
    const map = window.__urbanicaMap;
    if (!map) return null;
    const center = map.getCenter();
    return { lng: +center.lng.toFixed(4), lat: +center.lat.toFixed(4), zoom: +map.getZoom().toFixed(2) };
  });

const layout = (page, layer, prop) =>
  page.evaluate(([l, p]) => window.__urbanicaMap?.getLayoutProperty(l, p) ?? null, [layer, prop]);

const layerInStyle = (page, id) =>
  page.evaluate((l) => window.__urbanicaMap?.getStyle().layers.some((layer) => layer.id === l) ?? false, id);

const storedOverlays = async (page) =>
  await page.evaluate(() => JSON.parse(localStorage.getItem("urbanica.overlays.v1") ?? "null"));

/** unset layout.visibility means the layer's default: visible */
const drawn = (visibility) => (visibility ?? "visible") === "visible";

/** waits for the map hook and the painted canvas */
const openMap = async (page) => {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.locator('[data-testid="map"]').waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForFunction(() => {
    const map = document.querySelector('[data-testid="map"]');
    return map?.getAttribute("data-map-ready") === "true" && window.__urbanicaMap !== undefined;
  }, null, { timeout: 30_000, polling: 500 });
};

/** unticks a group's row through the floating legend's public button */
const untickThroughLegend = async (page, id) => {
  const legend = page.locator('[data-testid="map-legend"]');
  await legend.waitFor({ timeout: 10_000 });
  const toggle = legend.locator(".u-map-legend-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  const box = page.locator(`input[data-testid="overlay-${id}"]`);
  await box.scrollIntoViewIfNeeded();
  if (!(await box.isChecked())) throw new Error(`overlay ${id} is not ticked before the untick`);
  await box.click();
};

/** search → pick the Footscray suburb option → zoom buttons to ≥ 15 */
const reachFootscrayDetail = async (page) => {
  const input = page.locator('[data-testid="search-box"] input');
  await input.click();
  await input.fill("footscray");
  const options = page.getByRole("option");
  await options.first().waitFor({ timeout: 15_000 });
  const suburb = options.filter({ has: page.locator(".u-option-name", { hasText: /^Footscray$/ }) });
  const target = (await suburb.count()) > 0 ? suburb.first() : options.filter({ hasText: "Footscray" }).first();
  await target.click();
  // the flight frames the locality; the + button (300 ms steps) climbs to 15
  await page.waitForFunction(
    () => window.__urbanicaMap !== undefined && window.__urbanicaMap.getZoom() >= 11,
    null, { timeout: 20_000, polling: 500 },
  );
  const zoomIn = page.locator(".zoom-button[aria-label='Zoom in']");
  for (let i = 0; i < 8 && (await camera(page)).zoom < 15; i++) {
    await zoomIn.click();
    await page.waitForTimeout(700);
  }
  return camera(page);
};

const browser = await chromium.launch();

/* ---------------- phase A: the parent off before the climb ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  // bus stored on (desktop default), everything on, before the app boots
  await context.addInitScript(() => {
    localStorage.setItem(
      "urbanica.overlays.v1",
      JSON.stringify({ streets: true, transit: true, bus: true, shopping: true, landmarks: true, parks: true, taxi: true }),
    );
  });
  await openMap(page);

  const before = await storedOverlays(page);
  check("A", "bus stored on before the untick", before?.bus === true, JSON.stringify(before));

  await untickThroughLegend(page, "transit");

  // the control's semantics: the bus row shows the effective state, the flag survives
  const busRow = page.locator('[data-overlay="bus"]');
  check("A", "bus row disabled with data-parent-off", (await busRow.getAttribute("data-parent-off")) === "true", "data-parent-off=true");
  check("A", "bus checkbox disabled and unchecked (effective state)",
    (await page.locator('input[data-testid="overlay-bus"]').isDisabled()) &&
    !(await page.locator('input[data-testid="overlay-bus"]').isChecked()),
    "input[disabled], not checked");
  const midA = await storedOverlays(page);
  check("A", "stored bus flag survives the transit untick", midA?.bus === true, JSON.stringify(midA));

  const landed = await reachFootscrayDetail(page);
  await page.waitForTimeout(1500); // any would-be bus load had its window

  const busFetches = requests.filter((p) => p === "/data/transit/bus-lines.geojson");
  const transitFetches = requests.filter((p) => p.startsWith("/data/transit/"));
  check("A", "(a) zero requests for bus-lines.geojson", busFetches.length === 0, `${busFetches.length} request(s)`);
  check("A", "no transit line file fetched at all while the parent is off", transitFetches.length === 0, transitFetches.join(", ") || "none");

  const stopBus = await layout(page, "detail-stop-bus", "visibility");
  check("A", "(b) detail-stop-bus visibility is none", stopBus === "none", `getLayoutProperty → ${stopBus}`);
  const station = await layout(page, "detail-stop-station", "visibility");
  check("A", "detail-stop-station hidden by the transit group", station === "none", `getLayoutProperty → ${station}`);
  const busLineInStyle = await layerInStyle(page, "transit-bus-line");
  check("A", "(b) transit-bus-line never entered the style (never loaded)", busLineInStyle === false, `in style: ${busLineInStyle}`);
  const highway = await layout(page, "detail-highway", "visibility");
  check("A", "the streets group still draws (sanity)", drawn(highway), `getLayoutProperty → ${highway}`);

  const after = await storedOverlays(page);
  check("A", "(c) stored bus flag still true at the detail band", after?.bus === true, JSON.stringify(after));
  check("A", "(c) stored transit flag is false", after?.transit === false, JSON.stringify(after));
  check("A", "camera in the detail band over Footscray", landed.zoom >= 15 && landed.lat < -37.7 && landed.lat > -37.95 && landed.lng > 144.8 && landed.lng < 145.0, JSON.stringify(landed));

  const shot = path.join(HERE, "s4-1280x800-footscray-detail-transit-off.png");
  await page.screenshot({ path: shot });
  results.phases.A.screenshot = path.basename(shot);
  await context.close();
}

/* ---------------- phase B: the loaded line, then the untick ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  await openMap(page); // fresh profile: every default flag on (bus included)

  const landed = await reachFootscrayDetail(page);
  await page.waitForFunction(
    () => window.__urbanicaMap?.getStyle().layers.some((layer) => layer.id === "transit-bus-line"),
    null, { timeout: 20_000, polling: 500 },
  );
  const loadedFetches = requests.filter((p) => p === "/data/transit/bus-lines.geojson");
  check("B", "the bus file loaded exactly once with both flags on", loadedFetches.length === 1, `${loadedFetches.length} request(s)`);

  const beforeLine = await layout(page, "transit-bus-line", "visibility");
  const beforeStops = await layout(page, "detail-stop-bus", "visibility");
  check("B", "the loaded bus layers draw before the untick", drawn(beforeLine) && drawn(beforeStops),
    `line ${beforeLine}, stops ${beforeStops}`);

  await untickThroughLegend(page, "transit");
  await page.waitForFunction(
    () => window.__urbanicaMap?.getLayoutProperty("transit-bus-line", "visibility") === "none",
    null, { timeout: 10_000, polling: 250 },
  );
  const afterLine = await layout(page, "transit-bus-line", "visibility");
  const afterStops = await layout(page, "detail-stop-bus", "visibility");
  check("B", "the untick hides the loaded bus line (C-5's keep-drawing repro)", afterLine === "none", `getLayoutProperty → ${afterLine}`);
  check("B", "the untick hides the bus stops too", afterStops === "none", `getLayoutProperty → ${afterStops}`);

  const refetches = requests.filter((p) => p === "/data/transit/bus-lines.geojson");
  check("B", "no second fetch after the untick", refetches.length === 1, `${refetches.length} request(s) total`);
  const afterB = await storedOverlays(page);
  check("B", "stored bus flag survives the untick", afterB?.bus === true, JSON.stringify(afterB));
  check("B", "camera in the detail band", landed.zoom >= 15, JSON.stringify(landed));
  await context.close();
}

await browser.close();

writeFileSync(path.join(HERE, "s4-c5-probe-results.json"), `${JSON.stringify(results, null, 2)}\n`);
console.log(failures.length === 0 ? "C-5 probe: ALL PASS" : `C-5 probe: ${failures.length} FAILURE(S)`);
process.exit(failures.length === 0 ? 0 : 1);
