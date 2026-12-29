/**
 * Map-detail gates on the built app (orchestrator/CONTRACTS-DETAIL.md §6
 * and §12) for the map-detail round. They read the map through the
 * contract's test hook `window.__urbanicaMap` (§6.1), the request log and
 * the console collector in ./helpers — never through src/map imports —
 * and discover layers by what they draw (a `source-layer`, a kind, a
 * line file), never by Agent B's layer ids.
 *
 * What is measured, per gate:
 *  - "renders" is MapLibre's own answer: `queryRenderedFeatures` returns a
 *    feature only when its line, dot, pin or label glyphs meet the query,
 *    and it honours each layer's zoom range; the tests jump to a zoom and
 *    ask what is on screen. (d) also samples the painted canvas at a pixel
 *    MapLibre says a train line covers.
 *  - (c) evaluates the road layers' `line-width` as MapLibre itself did at
 *    zoom 15 (every style layer recalculates on each zoom update) through
 *    the hook — not painted pixels across roads, which the CBD grid makes
 *    ambiguous (crossings, parallel casings).
 *  - lazy loading (§10) is read from the request log: which line files the
 *    page fetched at which zoom, and which detail tiles it asked for.
 *  - "no error" is the console collector's list, which filters nothing.
 *
 * Session 1 (the fixture, before Agents B and C land): every test that
 * needs the hook or the switch is marked `test.fixme` with the reason;
 * the opening-view test is live. Session 2 removes the fixme markers.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  around,
  boxAround,
  busSwitch,
  consoleErrors,
  consoleMessages,
  detailSourceIds,
  fetchData,
  findRenderedPixel,
  isPhone,
  layersOfSource,
  layersOfSourceLayer,
  lineWidthsOf,
  mapHookPresent,
  metresPerPixel,
  openOverview,
  project,
  rangesOf,
  rendered,
  requests,
  sampleCanvas,
  setView,
  skipWithoutMapHook,
  tileCentre,
  tileIntersects,
  tileOf,
  tileRequests,
  tileScreenBox,
  toggleBusRoutes,
  transitRequests,
  transitRequestsFor,
  trackRequests,
  waitForMap,
  waitForRendered,
} from "./helpers";

/** Each jump waits for MapLibre's idle, and the lazy line files load after it. */
test.setTimeout(120_000);

const FIXME = "needs Agent B's layers / Agent A's published set";

/** Contract §13 fixture facts; the published set carries the same places. */
const CBD: [number, number] = [144.952, -37.814];
const SOUTHERN_CROSS: [number, number] = [144.9525, -37.8184];
/** Footscray station: tile 15/29573/20105 carries the tram stops, bus stops, fruit shops and supermarkets of §13. */
const FOOTSCRAY: [number, number] = [144.9024, -37.8014];
/** Over Port Phillip Bay, outside the fixture's bounds: the detail set carries nothing there. */
const BAY: [number, number] = [144.98, -38.05];

type DetailMeta = { bounds: [number, number, number, number]; minzoom: number; maxzoom: number; fixture: boolean };

/** The page Cloudflare's single-page-application fallback serves for any missing path. */
const SPA_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Urbanica</title></head><body><div id="root"></div></body></html>';

/**
 * A zoom-14 tile the served set does not carry although it lies inside the
 * source bounds — a gap the camera may ask for. Candidates in order: the
 * tile east of the CBD tile (a fixture gap), a tile over the bay, then the
 * four corners of the bounds (outside the metropolitan build). A gap is a
 * 404 or an HTML answer; the test server answers 404, Cloudflare the page.
 */
const findGapTile = async (page: Page, bounds: [number, number, number, number]) => {
  const inset = 1e-4;
  const corners: [number, number][] = [
    [bounds[0] + inset, bounds[3] - inset],
    [bounds[2] - inset, bounds[3] - inset],
    [bounds[0] + inset, bounds[1] + inset],
    [bounds[2] - inset, bounds[1] + inset],
  ];
  const carried: string[] = [];
  for (const point of [[144.9646, -37.8141] as [number, number], BAY, ...corners]) {
    const tile = tileOf(point, 14);
    if (!tileIntersects(tile, bounds)) continue;
    const path = `/data/detail/${tile.z}/${tile.x}/${tile.y}.pbf`;
    const response = await page.request.get(path);
    const type = response.headers()["content-type"] ?? "";
    if (response.status() !== 200 || /text\/html/.test(type)) return { tile, path };
    carried.push(`${tile.z}/${tile.x}/${tile.y}`);
  }
  throw new Error(`no gap among the candidate tiles inside bounds ${bounds.join(", ")}: the set carries ${carried.join(", ")}`);
};

const openApp = async (page: Page) => {
  await page.goto("/");
  await waitForMap(page);
};

/** Opens the app and waits for the hook; skips the test with the contract reference when it never appears. */
const openDetailMap = async (page: Page) => {
  await openApp(page);
  await expect
    .poll(() => mapHookPresent(page), { timeout: 15_000, intervals: [250, 500, 1000], message: "the hook appears once the map has loaded" })
    .toBe(true);
  await skipWithoutMapHook(page);
};

/**
 * Station names on screen, however Agent B labels them: a rendered
 * `stops`/`station` symbol (through the hook) or the existing DOM
 * `.station-label`.
 */
const stationNamesOnScreen = async (page: Page, detailSource: string) => {
  const names = new Set<string>();
  const symbols = (await layersOfSourceLayer(page, "stops")).symbol;
  for (const feature of await rendered(page, { source: detailSource, sourceLayer: "stops", kind: "station", layers: symbols })) {
    if (typeof feature.properties.name === "string" && feature.properties.name !== "") names.add(feature.properties.name);
  }
  const dom = await page.evaluate(() => [...document.querySelectorAll(".station-label")].filter((e) => e.style.display !== "none").map((e) => (e.textContent ?? "").trim()));
  for (const name of dom) names.add(name);
  return [...names];
};

test.describe("map detail — the opening view (CONTRACTS-DETAIL §10)", () => {
  test.beforeEach(async ({ page }) => {
    trackRequests(page);
    consoleErrors(page);
  });

  test("(b) the opening view requests no detail tile and no transit line file", async ({ page }) => {
    await openOverview(page);
    expect(tileRequests(page), "detail tiles requested at the opening view").toEqual([]);
    expect(transitRequests(page), "transit line files requested at the opening view").toEqual([]);
  });

  test("(b+) the opening view loads detail.json once, in phase 3, and nothing else of the detail set", async ({ page }) => {
    test.fixme(true, FIXME);
    await openOverview(page);
    expect(requests(page).filter((entry) => entry.path === "/data/detail.json")).toHaveLength(1);
    expect(
      requests(page).filter((entry) => entry.path === "/data/shopping.json" || entry.path === "/data/transit/transit.json"),
      "the index files the browser does not read (§10)",
    ).toEqual([]);
  });
});

test.describe("map detail through the hook (CONTRACTS-DETAIL §6, §12)", () => {
  test.beforeEach(async ({ page }) => {
    trackRequests(page);
    consoleErrors(page);
  });

  test.afterEach(async ({ page }, testInfo) => {
    try {
      await testInfo.attach("page-log", { body: JSON.stringify({ console: consoleMessages(page), requests: requests(page) }, null, 2), contentType: "application/json" });
    } catch {
      // the page never navigated: nothing to attach
    }
  });

  for (const answer of [
    { key: "spa-fallback", name: "the SPA fallback answers 200 text/html (Cloudflare)", status: 200 },
    { key: "404", name: "the server answers 404 (scripts/e2e/serve.mjs)", status: 404 },
  ] as const) {
    test(`(a) a missing tile inside the source bounds draws nothing and logs no error — ${answer.name}`, async ({ page }) => {
      test.fixme(true, FIXME);
      const meta = await fetchData<DetailMeta>(page, "/data/detail.json");
      const gap = await findGapTile(page, meta.bounds);
      if (answer.key === "spa-fallback") {
        // production: the single-page-application fallback answers the missing tile with the page
        await page.route(`**${gap.path}`, (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: SPA_HTML }));
      }
      await openDetailMap(page);
      const [lng, lat] = tileCentre(gap.tile);
      await setView(page, { lng, lat, zoom: 14 });

      const asked = tileRequests(page).filter((entry) => entry.z === gap.tile.z && entry.x === gap.tile.x && entry.y === gap.tile.y);
      expect(asked.length, `the browser asked for the missing tile ${gap.path} inside bounds ${meta.bounds.join(", ")}`).toBeGreaterThan(0);
      expect(asked[0].status, "the answer the browser got").toBe(answer.status);

      const ids = await detailSourceIds(page);
      expect(ids.detail, "the detail source (urbanica-tiles://detail/) is in the style").not.toBeNull();
      const box = await tileScreenBox(page, gap.tile);
      expect(box[2] - box[0], `the gap tile ${gap.path} is on screen (${box.map((v) => Math.round(v)).join(", ")})`).toBeGreaterThan(8);
      expect(await rendered(page, { source: ids.detail ?? undefined, box }), `features painted inside the missing tile ${gap.path}`).toEqual([]);

      const errors = consoleErrors(page);
      if (answer.key === "spa-fallback") {
        expect(errors, "console errors and page errors").toEqual([]);
      } else {
        // Chromium logs every 404 response itself, before any script sees it; that line, at the tile's URL, is the only one allowed
        const browserLog = (entry: { kind: string; text: string; url: string }) =>
          entry.kind === "console" && /^Failed to load resource/.test(entry.text) && entry.url.endsWith(gap.path);
        expect(errors.filter(browserLog).length, "the browser's own 404 line for the tile").toBeGreaterThan(0);
        expect(errors.filter((entry) => !browserLog(entry)), "console errors other than the browser's 404 line, and page errors").toEqual([]);
      }
    });
  }

  test("(c) at zoom 15 a freeway is wider than a street and a street wider than a lane — the layers' line-width as MapLibre evaluates it at zoom 15", async ({ page }) => {
    test.fixme(true, FIXME);
    await openDetailMap(page);
    const landed = await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 15 });
    expect(landed.zoom).toBeCloseTo(15, 6);

    const widths: Record<string, { layer: string; width: number }[]> = {};
    for (const kind of ["freeway", "arterial", "street", "lane"]) {
      // the line layers that painted this kind on screen — casings and fills, or one data-driven layer
      const layerIds = [...new Set((await rendered(page, { sourceLayer: "roads", kind })).filter((f) => f.layerType === "line").map((f) => f.layer))];
      expect(layerIds.length, `${kind} roads paint at zoom 15 in the CBD`).toBeGreaterThan(0);
      const evaluated = await lineWidthsOf(page, layerIds, kind);
      widths[kind] = evaluated.map((entry) => ({ layer: entry.layer, width: entry.width ?? Number.NaN }));
      expect(widths[kind].every((entry) => Number.isFinite(entry.width)), `${kind}: every line layer's line-width evaluates — ${JSON.stringify(evaluated)}`).toBe(true);
    }
    const widest = (kind: string) => Math.max(...widths[kind].map((entry) => entry.width));
    const narrowest = (kind: string) => Math.min(...widths[kind].map((entry) => entry.width));
    console.log(`[detail] line widths at zoom 15 (CSS px): ${JSON.stringify(widths)}`);
    // like for like: the whole painted width (casing against casing) and the fill (fill against fill)
    expect(widest("freeway"), `a freeway's casing ${JSON.stringify(widths.freeway)} is wider than a street's ${JSON.stringify(widths.street)}`).toBeGreaterThan(widest("street"));
    expect(narrowest("freeway"), `a freeway's fill ${JSON.stringify(widths.freeway)} is wider than a street's ${JSON.stringify(widths.street)}`).toBeGreaterThan(narrowest("street"));
    expect(widest("street"), `a street's casing ${JSON.stringify(widths.street)} is wider than a lane's ${JSON.stringify(widths.lane)}`).toBeGreaterThan(widest("lane"));
    expect(narrowest("street"), `a street's fill ${JSON.stringify(widths.street)} is wider than a lane's ${JSON.stringify(widths.lane)}`).toBeGreaterThan(narrowest("lane"));
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(d) a train line renders at zoom 12 and no detail tile is requested at zoom 12", async ({ page }) => {
    test.fixme(true, FIXME);
    await openDetailMap(page);
    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 12 });
    const ids = await detailSourceIds(page);
    expect(ids.train, "the train-lines source (lazy at zoom ≥ 11)").not.toBeNull();
    const trainLayers = await layersOfSource(page, ids.train ?? "");
    expect(trainLayers.line.length, "line layers draw the train file").toBeGreaterThan(0);
    await waitForRendered(page, { source: ids.train ?? "" });
    const ranges = await rangesOf(page, trainLayers.line);
    expect(ranges.every((range) => range.minzoom === null || range.minzoom <= 12), `train line layers in range at zoom 12: ${JSON.stringify(ranges)}`).toBe(true);

    // a pixel MapLibre says a train line covers paints the line, not the land tone
    const pixel = await findRenderedPixel(page, { source: ids.train ?? "", layers: trainLayers.line });
    expect(pixel, "a train line crosses the screen at zoom 12").not.toBeNull();
    const { patches } = await sampleCanvas(page, [around("train-line", pixel ?? { x: 0, y: 0 }, 3)]);
    expect(patches[0].classes.blue + patches[0].classes.dark, `the train line paints at ${JSON.stringify(pixel)}: ${JSON.stringify(patches[0].top)}`).toBeGreaterThanOrEqual(2);

    expect(transitRequestsFor(page, "train").length, "train lines fetched once").toBe(1);
    expect(transitRequestsFor(page, "tram"), "tram lines stay unfetched below zoom 12.5").toEqual([]);
    expect(transitRequestsFor(page, "bus"), "bus lines stay unfetched below zoom 14.5").toEqual([]);
    expect(tileRequests(page), "no detail tile at zoom 12 (the source's minzoom is 14)").toEqual([]);
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(e) tram lines appear at zoom 12.5 — and not at 12.4", async ({ page }) => {
    test.fixme(true, FIXME);
    await openDetailMap(page);
    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 12.4 });
    expect(transitRequestsFor(page, "tram"), "tram lines stay unfetched at zoom 12.4").toEqual([]);
    const before = await detailSourceIds(page);
    if (before.tram) expect(await rendered(page, { source: before.tram }), "no tram line below zoom 12.5").toEqual([]);

    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 12.5 });
    const ids = await detailSourceIds(page);
    expect(ids.tram, "the tram-lines source (lazy at zoom ≥ 12.5)").not.toBeNull();
    await waitForRendered(page, { source: ids.tram ?? "" });
    expect(transitRequestsFor(page, "tram").length, "tram lines fetched once").toBe(1);
    expect(transitRequestsFor(page, "bus"), "bus lines stay unfetched below zoom 14.5").toEqual([]);
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(f) a station label at zoom 15.5 near Southern Cross; tram-stop and bus-stop dots at zoom 15 in Footscray", async ({ page }) => {
    test.fixme(true, FIXME);
    await openDetailMap(page);
    const source = (await detailSourceIds(page)).detail;
    expect(source, "the detail source is in the style").not.toBeNull();

    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 15.4 });
    expect(await stationNamesOnScreen(page, source ?? ""), "no station name below zoom 15.5").not.toContain("Southern Cross");
    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 15.5 });
    await expect.poll(() => stationNamesOnScreen(page, source ?? ""), { message: "Southern Cross is named at zoom 15.5" }).toContain("Southern Cross");

    await setView(page, { lng: FOOTSCRAY[0], lat: FOOTSCRAY[1], zoom: 14.9 });
    expect(await rendered(page, { source: source ?? "", sourceLayer: "stops", kind: "tram_stop" }), "no tram-stop dot below zoom 15").toEqual([]);
    expect(await rendered(page, { source: source ?? "", sourceLayer: "stops", kind: "bus_stop" }), "no bus-stop dot below zoom 15").toEqual([]);

    await setView(page, { lng: FOOTSCRAY[0], lat: FOOTSCRAY[1], zoom: 15 });
    const trams = await waitForRendered(page, { source: source ?? "", sourceLayer: "stops", kind: "tram_stop" });
    const buses = await waitForRendered(page, { source: source ?? "", sourceLayer: "stops", kind: "bus_stop" });
    expect(trams.every((f) => f.layerType === "circle"), `tram stops are dots: ${JSON.stringify(trams)}`).toBe(true);
    expect(buses.every((f) => f.layerType === "circle"), `bus stops are dots: ${JSON.stringify(buses)}`).toBe(true);
    // dots, no labels (§6): no symbol layer renders a tram or bus stop
    const symbols = (await layersOfSourceLayer(page, "stops")).symbol;
    const labelled = await rendered(page, { source: source ?? "", sourceLayer: "stops", layers: symbols });
    expect(labelled.filter((f) => f.properties.kind !== "station"), "labelled tram or bus stops").toEqual([]);
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(g) bus routes absent with the switch off and present with it on at zoom 14.5", async ({ page }) => {
    test.fixme(true, FIXME);
    await openDetailMap(page);
    // §8: on when the viewport is at least 768 px wide, off on phones, evaluated once at start
    const initial = await busSwitch(page);
    expect(initial.present, 'the legend renders data-testid="bus-routes-switch"').toBe(true);
    expect(initial.checked, `the switch starts ${isPhone(page) ? "off" : "on"} on a ${page.viewportSize()?.width} px viewport`).toBe(!isPhone(page));
    const busSource = async () => (await detailSourceIds(page)).bus;

    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 14.4 });
    expect(transitRequestsFor(page, "bus"), "bus lines stay unfetched below zoom 14.5").toEqual([]);

    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 14.5 });
    if (initial.checked) {
      await expect.poll(busSource, { message: "the bus-lines source loads at zoom 14.5 with the switch on" }).not.toBeNull();
      await waitForRendered(page, { source: (await busSource()) ?? "" });
    } else {
      expect(await busSource(), "no bus-lines source with the switch off").toBeNull();
      expect(transitRequestsFor(page, "bus"), "bus lines stay unfetched with the switch off").toEqual([]);
    }

    await toggleBusRoutes(page, false);
    expect(await rendered(page, { source: (await busSource()) ?? "" }), "no bus route with the switch off").toEqual([]);
    await toggleBusRoutes(page, true);
    await expect.poll(busSource, { message: "the bus-lines source loads once the switch is on" }).not.toBeNull();
    await waitForRendered(page, { source: (await busSource()) ?? "" });
    expect(transitRequestsFor(page, "bus").length, "bus lines fetched once").toBe(1);
    expect(consoleErrors(page)).toEqual([]);
  });

  const city = JSON.parse(readFileSync(new URL("../../config/city.json", import.meta.url), "utf8")) as {
    shopping: { pinned: { name: string; kind: string; lng: number; lat: number }[] };
  };
  for (const pinned of city.shopping.pinned) {
    test(`(h) a ${pinned.kind} pin within 300 m of ${pinned.name}`, async ({ page }) => {
      test.fixme(true, FIXME);
      await openDetailMap(page);
      const source = (await detailSourceIds(page)).detail;
      expect(source, "the detail source is in the style").not.toBeNull();
      const symbols = (await layersOfSourceLayer(page, "shopping")).symbol;
      expect(symbols.length, "shopping pins are symbols").toBeGreaterThan(0);
      await setView(page, { lng: pinned.lng, lat: pinned.lat, zoom: 15.5 });
      // the box leaves room for a pin's own box, so every hit's point lies within 300 m
      const box = await boxAround(page, [pinned.lng, pinned.lat], 300 - 10 * metresPerPixel(pinned.lat, 15.5), 15.5);
      const pins = await waitForRendered(page, { source: source ?? "", sourceLayer: "shopping", kind: pinned.kind, layers: symbols, box });
      const named = pins.filter((f) => String(f.properties.pinned) === "true" && (f.properties.name === pinned.name || f.properties.brand === pinned.name));
      expect(named.length, `a pinned ${pinned.kind} named "${pinned.name}" within 300 m of ${pinned.lng}, ${pinned.lat}; pins seen: ${JSON.stringify(pins)}`).toBe(1);
      expect(consoleErrors(page)).toEqual([]);
    });
  }

  test("(i) a fruit and vegetable shop named dot and a supermarket plain dot at zoom 16 in Footscray; a taxi rank at zoom 16 near Southern Cross", async ({ page }) => {
    test.fixme(true, FIXME);
    await openDetailMap(page);
    const source = (await detailSourceIds(page)).detail;
    expect(source, "the detail source is in the style").not.toBeNull();
    const symbols = (await layersOfSourceLayer(page, "shopping")).symbol;
    expect(symbols.length, "shopping labels are symbols").toBeGreaterThan(0);

    await setView(page, { lng: FOOTSCRAY[0], lat: FOOTSCRAY[1], zoom: 16 });
    const fruit = await waitForRendered(page, { source: source ?? "", sourceLayer: "shopping", kind: "fruit_veg", layers: symbols });
    expect(fruit.every((f) => typeof f.properties.name === "string" && f.properties.name !== ""), `fruit and vegetable shops are named: ${JSON.stringify(fruit)}`).toBe(true);
    const supermarkets = await waitForRendered(page, { source: source ?? "", sourceLayer: "shopping", kind: "supermarket" });
    expect(supermarkets.every((f) => f.layerType === "circle"), `supermarkets are plain dots: ${JSON.stringify(supermarkets)}`).toBe(true);
    expect(await rendered(page, { source: source ?? "", sourceLayer: "shopping", kind: "supermarket", layers: symbols }), "supermarkets are never named").toEqual([]);

    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 15.9 });
    expect(await rendered(page, { source: source ?? "", sourceLayer: "stops", kind: "taxi_rank" }), "no taxi rank below zoom 16").toEqual([]);
    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 16 });
    await waitForRendered(page, { source: source ?? "", sourceLayer: "stops", kind: "taxi_rank" });
    // zoom 16 is overzoom (§6): the zoom-15 tiles are scaled up, nothing else is fetched
    expect(tileRequests(page).filter((entry) => entry.z >= 16), "no zoom-16 tile request").toEqual([]);
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(j) a screen over the bay logs no error and draws no geometry", async ({ page }) => {
    test.fixme(true, FIXME);
    await openDetailMap(page);
    await setView(page, { lng: BAY[0], lat: BAY[1], zoom: 15 });
    const source = (await detailSourceIds(page)).detail;
    expect(source, "the detail source is in the style").not.toBeNull();
    const painted = await rendered(page, { source: source ?? "" });
    // the bay is water: the tile water layer may paint it; nothing else may
    expect(painted.filter((f) => f.sourceLayer !== "water"), `detail features painted over the bay: ${JSON.stringify(painted)}`).toEqual([]);
    console.log(`[detail] bay screen: ${painted.length} water feature(s) painted, ${tileRequests(page).length} detail tile(s) requested`);
    expect(tileRequests(page), "no detail tile requested over the bay (outside the fixture's bounds)").toEqual([]);
    // the canvas painted (the bay is water), so "nothing" is not a blank frame
    const centre = await project(page, BAY);
    const { patches } = await sampleCanvas(page, [around("bay", centre, 4)]);
    expect(patches[0].classes.blue, `the bay is blue at ${JSON.stringify(centre)}: ${JSON.stringify(patches[0].top)}`).toBeGreaterThan(0);
    expect(consoleErrors(page)).toEqual([]);
  });
});
