/**
 * Map-detail gates on the built app (orchestrator/CONTRACTS-DETAIL.md §6,
 * §6.1, §12) for the map-detail round. They read the map through the
 * contract's test hook `window.__urbanicaMap` (§6.2), the request log and
 * the console collector in ./helpers — never through src/map imports —
 * and address layers by the contract's ids (§6.1) or by what they draw.
 *
 * What is measured, per gate:
 *  - "renders" is MapLibre's own answer: `queryRenderedFeatures` returns a
 *    feature only when its line, dot or pin meets the query, and it honours
 *    each layer's zoom range; the tests jump to a zoom and ask what is on
 *    screen. (d) also samples the painted canvas at a pixel MapLibre says a
 *    train line covers.
 *  - Names are DOM overlays (§6.1: `.station-label`, `.shopping-label`, …;
 *    shown when `style.display` is not "none"), placed by Agent B's passes
 *    after the camera settles, so the tests poll for them.
 *  - (c) evaluates the road layers' `line-width` as MapLibre itself did at
 *    zoom 15 (every style layer recalculates on each zoom update) through
 *    the hook — not painted pixels across roads, which the CBD grid makes
 *    ambiguous (crossings, parallel casings).
 *  - lazy loading (§10) is read from the request log: which line files the
 *    page fetched at which zoom, and which detail tiles it asked for.
 *  - "no error" is the console collector's list, which filters nothing.
 */
import { readFileSync, readdirSync } from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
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
  labelTexts,
  layersOfSource,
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

/** Each jump waits for MapLibre's idle; the lazy line files and the label passes settle after it. */
test.setTimeout(120_000);

/** Contract §13 fixture facts; the published set carries the same places. */
const CBD: [number, number] = [144.952, -37.814];
const SOUTHERN_CROSS: [number, number] = [144.9525, -37.8184];
/** Footscray station: the tile 15/29573/20105 area carries the tram stops, bus stops, fruit shops and supermarkets of §13. */
const FOOTSCRAY: [number, number] = [144.9024, -37.8014];
/** The West Gate Freeway at zoom 15 (tile 15/29568/20108): freeways, arterials, streets and lanes all paint on one screen. */
const WEST_GATE: [number, number] = [144.85, -37.83];
/** Over Port Phillip Bay: inside the published bounds, where only the tile water layer may paint. */
const BAY: [number, number] = [144.98, -38.05];

type DetailMeta = { bounds: [number, number, number, number]; minzoom: number; maxzoom: number; fixture: boolean };

/**
 * A zoom-14 tile the served set does not carry although it lies inside the
 * source bounds — a gap the camera may ask for. Candidates in order: the
 * tile east of the CBD tile (the fixture's gap), tiles over the bay, then
 * the four corners of the bounds (outside the metropolitan build). A gap is
 * a 404 or an HTML answer; the test server answers as Cloudflare does.
 */
const findGapTile = async (page: Page, bounds: [number, number, number, number]) => {
  const inset = 1e-4;
  const corners: [number, number][] = [
    [bounds[0] + inset, bounds[3] - inset],
    [bounds[2] - inset, bounds[3] - inset],
    [bounds[0] + inset, bounds[1] + inset],
    [bounds[2] - inset, bounds[1] + inset],
  ];
  const points: [number, number][] = [[144.9646, -37.8141], BAY, [145.05, -38.25], [144.6, -38.2], ...corners];
  const carried: string[] = [];
  for (const point of points) {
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
    .poll(() => mapHookPresent(page), { timeout: 30_000, intervals: [250, 500, 1000], message: "the hook appears once the map has loaded" })
    .toBe(true);
  await skipWithoutMapHook(page);
};

/** Waits until a shown label of `selector` carries `text` (the label passes run after the camera settles). */
const waitForLabel = async (page: Page, selector: string, text: string) => {
  await expect.poll(() => labelTexts(page, selector), { message: `${selector} "${text}" is shown` }).toContain(text);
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
    await openOverview(page);
    expect(requests(page).filter((entry) => entry.path === "/data/detail.json")).toHaveLength(1);
    expect(
      requests(page).filter((entry) => entry.path === "/data/shopping.json" || entry.path === "/data/services.json" || entry.path === "/data/transit/transit.json"),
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
    { key: "spa-fallback", name: "the SPA fallback answers 200 text/html, as Cloudflare does", status: 200 },
    { key: "404", name: "the server answers 404", status: 404 },
  ] as const) {
    test(`(a) a missing tile inside the source bounds draws nothing and logs no error — ${answer.name}`, async ({ page }, testInfo) => {
      const meta = await fetchData<DetailMeta>(page, "/data/detail.json");
      const gap = await findGapTile(page, meta.bounds);
      if (answer.key === "404") {
        // the one shape the test server no longer gives: a plain 404 (§9 requires the same silence)
        await page.route(`**${gap.path}`, (route) => route.fulfill({ status: 404, contentType: "text/plain", body: "not found" }));
      }
      await openDetailMap(page);
      const [lng, lat] = tileCentre(gap.tile);
      await setView(page, { lng, lat, zoom: 14 });

      const asked = tileRequests(page).filter((entry) => entry.z === gap.tile.z && entry.x === gap.tile.x && entry.y === gap.tile.y);
      expect(asked.length, `the browser asked for the missing tile ${gap.path} inside bounds ${meta.bounds.join(", ")}`).toBeGreaterThan(0);
      expect(asked[0].status, "the answer the browser got").toBe(answer.status);

      const ids = await detailSourceIds(page);
      expect(ids.detail, "the detail source (urbanica-tiles://detail/) is in the style").toBe("detail");
      const box = await tileScreenBox(page, gap.tile);
      expect(box[2] - box[0], `the gap tile ${gap.path} is on screen (${box.map((v) => Math.round(v)).join(", ")})`).toBeGreaterThan(8);
      expect(await rendered(page, { source: ids.detail, box }), `features painted inside the missing tile ${gap.path}`).toEqual([]);

      const errors = consoleErrors(page);
      if (answer.key === "spa-fallback") {
        expect(errors, "console errors and page errors").toEqual([]);
      } else {
        // Chromium logs every 404 response itself, before any script sees it; that line, at the tile's URL, is the only one allowed.
        // Firefox does not log the line the same way (PR #61 CI), so only Chromium requires it; the invariant on every engine is the next assertion
        const browserLog = (entry: { kind: string; text: string; url: string }) =>
          entry.kind === "console" && /^Failed to load resource/.test(entry.text) && entry.url.endsWith(gap.path);
        if (testInfo.project.name.startsWith("chromium")) expect(errors.filter(browserLog).length, "the browser's own 404 line for the tile").toBeGreaterThan(0);
        expect(errors.filter((entry) => !browserLog(entry)), "console errors other than the browser's 404 line, and page errors").toEqual([]);
      }
    });
  }

  test("(c) at zoom 15 a freeway is wider than a street and a street wider than a lane — the layers' line-width as MapLibre evaluates it at zoom 15", async ({ page }) => {
    await openDetailMap(page);
    const landed = await setView(page, { lng: WEST_GATE[0], lat: WEST_GATE[1], zoom: 15 });
    expect(landed.zoom).toBeCloseTo(15, 6);
    // the tiles of the new view arrive after idle first fires: wait for every road kind to paint
    for (const kind of ["freeway", "arterial", "street", "lane"]) await waitForRendered(page, { sourceLayer: "roads", kind });

    const widths: Record<string, { layer: string; width: number }[]> = {};
    for (const kind of ["freeway", "arterial", "street", "lane"]) {
      // the line layers that painted this kind on screen — casings and fills, or one data-driven layer
      const layerIds = [...new Set((await rendered(page, { sourceLayer: "roads", kind })).filter((f) => f.layerType === "line").map((f) => f.layer))];
      expect(layerIds.length, `${kind} roads paint at zoom 15 on the West Gate Freeway screen`).toBeGreaterThan(0);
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
    await openDetailMap(page);
    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 12 });
    // the line file is fetched lazily once the camera is there: wait for its source before reading the style
    await expect.poll(() => detailSourceIds(page).then((ids) => ids.train), { message: "the train-lines source (lazy at zoom ≥ 11)" }).toBe("transit-train");
    const ids = await detailSourceIds(page);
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

  test("(e) tram lines appear from zoom 12.5 (checked at 12.51) — and not at 12.4", async ({ page }) => {
    await openDetailMap(page);
    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 12.4 });
    expect(transitRequestsFor(page, "tram"), "tram lines stay unfetched at zoom 12.4").toEqual([]);
    const before = await detailSourceIds(page);
    if (before.tram) expect(await rendered(page, { source: before.tram }), "no tram line below zoom 12.5").toEqual([]);

    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 12.51 }); // just above the threshold: a camera landing a hair under it does not draw a minzoom layer
    await expect.poll(() => detailSourceIds(page).then((ids) => ids.tram), { message: "the tram-lines source (lazy at zoom ≥ 12.5)" }).toBe("transit-tram");
    const ids = await detailSourceIds(page);
    await waitForRendered(page, { source: ids.tram ?? "" });
    expect(transitRequestsFor(page, "tram").length, "tram lines fetched once").toBe(1);
    expect(transitRequestsFor(page, "bus"), "bus lines stay unfetched below zoom 14.5").toEqual([]);
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(f) a station label at zoom 15.5 near Southern Cross; tram-stop and bus-stop dots at zoom 15 in Footscray", async ({ page }) => {
    await openDetailMap(page);
    const source = (await detailSourceIds(page)).detail ?? "";

    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 14 });
    await waitForRendered(page, { source, sourceLayer: "stops", kind: "station" }, 1); // the dot from zoom 14
    expect(await labelTexts(page, ".station-label"), "no station name below zoom 15.5").not.toContain("Southern Cross");
    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 15.5 });
    await waitForLabel(page, ".station-label", "Southern Cross");

    await setView(page, { lng: FOOTSCRAY[0], lat: FOOTSCRAY[1], zoom: 14.9 });
    expect(await rendered(page, { source, sourceLayer: "stops", kind: "tram_stop" }), "no tram-stop dot below zoom 15").toEqual([]);
    expect(await rendered(page, { source, sourceLayer: "stops", kind: "bus_stop" }), "no bus-stop dot below zoom 15").toEqual([]);

    await setView(page, { lng: FOOTSCRAY[0], lat: FOOTSCRAY[1], zoom: 15 });
    const trams = await waitForRendered(page, { source, sourceLayer: "stops", kind: "tram_stop" });
    const buses = await waitForRendered(page, { source, sourceLayer: "stops", kind: "bus_stop" });
    expect(trams.every((f) => f.layerType === "circle"), `tram stops are dots: ${JSON.stringify(trams)}`).toBe(true);
    expect(buses.every((f) => f.layerType === "circle"), `bus stops are dots: ${JSON.stringify(buses)}`).toBe(true);
    // dots, no labels (§6): the only stop names shown are station names
    const stations = new Set((await rendered(page, { source, sourceLayer: "stops", kind: "station" })).map((f) => String(f.properties.name)));
    const shown = await labelTexts(page, ".station-label");
    expect(shown.filter((name) => !stations.has(name)), "station labels name rendered stations only").toEqual([]);
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(g) bus routes absent with the switch off and present with it on from zoom 14.5 (checked at 14.51)", async ({ page }) => {
    await openDetailMap(page);
    // §8: on when the viewport is at least 768 px wide, off on phones, evaluated once at start
    const initial = await busSwitch(page);
    expect(initial.present, 'the legend renders data-testid="bus-routes-switch"').toBe(true);
    expect(initial.checked, `the switch starts ${isPhone(page) ? "off" : "on"} on a ${page.viewportSize()?.width} px viewport`).toBe(!isPhone(page));
    const busSource = async () => (await detailSourceIds(page)).bus;

    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 14.4 });
    expect(transitRequestsFor(page, "bus"), "bus lines stay unfetched below zoom 14.5").toEqual([]);

    await setView(page, { lng: CBD[0], lat: CBD[1], zoom: 14.51 }); // just above the threshold (see (e))
    if (initial.checked) {
      await expect.poll(busSource, { message: "the bus-lines source loads at zoom 14.5 with the switch on" }).not.toBeNull();
      await waitForRendered(page, { source: (await busSource()) ?? "" });
    } else {
      expect(await busSource(), "no bus-lines source with the switch off").toBeNull();
      expect(transitRequestsFor(page, "bus"), "bus lines stay unfetched with the switch off").toEqual([]);
    }

    await toggleBusRoutes(page, false);
    const off = await busSource();
    expect(off, "the bus source leaves the style with the switch off (§10: lazy)").toBeNull();
    if (off) expect(await rendered(page, { source: off }), "no bus route with the switch off").toEqual([]);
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
    test(`(h) a ${pinned.kind} pin within 300 m of ${pinned.name}, named`, async ({ page }) => {
      await openDetailMap(page);
      const source = (await detailSourceIds(page)).detail ?? "";
      await setView(page, { lng: pinned.lng, lat: pinned.lat, zoom: 15.5 });
      // the box leaves room for a pin's own box, so every hit's point lies within 300 m
      const box = await boxAround(page, [pinned.lng, pinned.lat], 300 - 10 * metresPerPixel(pinned.lat, 15.5), 15.5);
      const pins = await waitForRendered(page, { source, sourceLayer: "shopping", kind: pinned.kind, box });
      // one feature draws through two circle layers (the pin and its core): count features, not layers
      const named = [...new Set(pins.filter((f) => String(f.properties.pinned) === "true" && (f.properties.name === pinned.name || f.properties.brand === pinned.name)).map((f) => `${f.properties.name}`))];
      expect(named, `a pinned ${pinned.kind} named "${pinned.name}" within 300 m of ${pinned.lng}, ${pinned.lat}; pins seen: ${JSON.stringify(pins)}`).toEqual([pinned.name]);
      expect(pins.every((f) => f.layerType === "circle"), "pins are circles").toBe(true);
      await waitForLabel(page, ".shopping-label", pinned.name); // names from 15.5 (§6)
      expect(consoleErrors(page)).toEqual([]);
    });
  }

  test("(i) a fruit and vegetable shop named dot and a supermarket plain dot at zoom 16 in Footscray; a taxi rank at zoom 16 near Southern Cross", async ({ page }) => {
    await openDetailMap(page);
    const source = (await detailSourceIds(page)).detail ?? "";

    await setView(page, { lng: FOOTSCRAY[0], lat: FOOTSCRAY[1], zoom: 16 });
    const fruit = await waitForRendered(page, { source, sourceLayer: "shopping", kind: "fruit_veg" });
    expect(fruit.every((f) => f.layerType === "circle"), `fruit and vegetable shops are dots: ${JSON.stringify(fruit)}`).toBe(true);
    const fruitNames = fruit.map((f) => String(f.properties.name));
    await expect
      .poll(async () => (await labelTexts(page, ".shopping-label")).filter((name) => fruitNames.includes(name)).length, { message: "a fruit and vegetable shop is named at zoom 16" })
      .toBeGreaterThan(0);
    const supermarkets = await waitForRendered(page, { source, sourceLayer: "shopping", kind: "supermarket" });
    expect(supermarkets.every((f) => f.layerType === "circle"), `supermarkets are plain dots: ${JSON.stringify(supermarkets)}`).toBe(true);
    const shown = await labelTexts(page, ".shopping-label");
    expect(supermarkets.filter((f) => shown.includes(String(f.properties.name))), "supermarkets are never named").toEqual([]);

    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 15.9 });
    expect(await rendered(page, { source, sourceLayer: "stops", kind: "taxi_rank" }), "no taxi rank below zoom 16").toEqual([]);
    await setView(page, { lng: SOUTHERN_CROSS[0], lat: SOUTHERN_CROSS[1], zoom: 16 });
    await waitForRendered(page, { source, sourceLayer: "stops", kind: "taxi_rank" });
    // zoom 16 is overzoom (§6): the zoom-15 tiles are scaled up, nothing else is fetched
    expect(tileRequests(page).filter((entry) => entry.z >= 16), "no zoom-16 tile request").toEqual([]);
    expect(consoleErrors(page)).toEqual([]);
  });

  // Round 4 (CONTRACTS-DETAIL §2.8, §6): the newcomer retail kinds draw at
  // the contract's zooms — pins from 15, the high-count dots from 15.5 (the
  // threshold itself is unit-checked in src/layers/detail/index.test.ts;
  // queryRenderedFeatures cannot prove a below-minzoom absence — MapLibre's
  // query path does not filter by a layer's minzoom, only the render does).
  // Gates are addressed through the shipped shopping index: the most
  // ISOLATED place of each kind, so the label cap (28 names per pass) is
  // never the reason a name is missing.
  const shoppingIndex = JSON.parse(readFileSync(new URL("../../public/data/shopping.json", import.meta.url), "utf8")) as {
    places: { kind: string; name: string; lng: number; lat: number }[];
  };
  /** The place of the kind with the fewest shopping neighbours within 350 m (the label pass's competition). */
  const isolatedOf = (kind: string) => {
    const of = shoppingIndex.places.filter((p) => p.kind === kind);
    const neighbours = (p: { lng: number; lat: number }) =>
      shoppingIndex.places.filter((q) => q !== p && Math.abs(q.lng - p.lng) < 0.004 && Math.abs(q.lat - p.lat) < 0.004).length;
    return of.reduce<(typeof of)[number] | undefined>((best, p) => (best === undefined || neighbours(p) < neighbours(best) ? p : best), undefined);
  };
  const NEWCOMER_PINS = [
    ["discount_chemist", "Discount chemist"],
    ["middle_east_grocer", "Middle Eastern grocer"],
    ["iranian_grocer", "Iranian grocer"],
    ["printing", "Printing"],
    ["bicycle_shop", "Bicycle shop"],
  ] as const;
  const NEWCOMER_DOTS = [
    ["cheap_eats", "Cheap eats"],
    ["budget_supermarket", "Budget supermarket"],
  ] as const;

  for (const [kind, label] of NEWCOMER_PINS) {
    const place = isolatedOf(kind);
    // a kind with no place in the shipped index produces no test here; the
    // data gates (scripts/data/data.test.mjs, §12) enforce the kind's scale
    if (place) {
      test(`(i+) a ${label.toLowerCase()} pin named at zoom 15.6`, async ({ page }) => {
        await openDetailMap(page);
        const source = (await detailSourceIds(page)).detail ?? "";
        await setView(page, { lng: place.lng, lat: place.lat, zoom: 15.6 });
        const found = await waitForRendered(page, { source, sourceLayer: "shopping", kind });
        expect(found.every((f) => f.layerType === "circle"), `${label} draws as circles`).toBe(true);
        expect(found.some((f) => f.properties.name === place.name), `${label} "${place.name}" of the index is on screen`).toBe(true);
        await waitForLabel(page, ".shopping-label", place.name);
        expect(consoleErrors(page)).toEqual([]);
      });
    }
  }

  for (const [kind, label] of NEWCOMER_DOTS) {
    const place = isolatedOf(kind);
    if (place) {
      test(`(i+) a ${label.toLowerCase()} named dot from zoom 15.5`, async ({ page }) => {
        await openDetailMap(page);
        const source = (await detailSourceIds(page)).detail ?? "";
        await setView(page, { lng: place.lng, lat: place.lat, zoom: 15.6 });
        const found = await waitForRendered(page, { source, sourceLayer: "shopping", kind });
        expect(found.every((f) => f.layerType === "circle"), `${label} draws as a plain dot`).toBe(true);
        expect(found.some((f) => f.properties.name === place.name), `${label} "${place.name}" of the index is on screen`).toBe(true);
        await waitForLabel(page, ".shopping-label", place.name);
        expect(consoleErrors(page)).toEqual([]);
      });
    }
  }

  // Round 4 (CONTRACTS-DETAIL §2.2, §6): the services layer — named dots
  // from zoom 15 — and the facilities layer — nameless dots from zoom 15 —
  // both z15-only (a zoom-14 tile never carries them, and the tiles are the
  // proof: at zoom 14 the source serves z14 tiles that never held these
  // layers). The zoom thresholds themselves are unit-checked on the built
  // layer specs, like the retail kinds above. Addressed through the shipped
  // services.json, at each kind's most isolated place.
  const servicesIndex = JSON.parse(readFileSync(new URL("../../public/data/services.json", import.meta.url), "utf8")) as {
    places: { kind: string; name: string; lng: number; lat: number }[];
  };
  const isolatedService = (kind: string) => {
    const of = servicesIndex.places.filter((p) => p.kind === kind);
    const neighbours = (p: { lng: number; lat: number }) =>
      servicesIndex.places.filter((q) => q !== p && Math.abs(q.lng - p.lng) < 0.004 && Math.abs(q.lat - p.lat) < 0.004).length;
    return of.reduce<(typeof of)[number] | undefined>((best, p) => (best === undefined || neighbours(p) < neighbours(best) ? p : best), undefined);
  };
  const SERVICE_CASES: [string, string][] = [
    ["medical_centre", "medical centre"],
    ["bank", "bank"],
    ["community_centre", "community centre"],
    ["budget_gym", "budget gym"],
    ["aquatic_centre", "aquatic centre"],
  ];

  for (const [kind, label] of SERVICE_CASES) {
    const place = isolatedService(kind);
    if (place) {
      test(`(k) a ${label} dot named at zoom 15.6`, async ({ page }) => {
        await openDetailMap(page);
        const source = (await detailSourceIds(page)).detail ?? "";
        await setView(page, { lng: place.lng, lat: place.lat, zoom: 15.6 });
        const found = await waitForRendered(page, { source, sourceLayer: "services", kind });
        expect(found.every((f) => f.layerType === "circle"), `${label} draws as circles`).toBe(true);
        expect(found.some((f) => f.properties.name === place.name), `${label} "${place.name}" of the index is on screen`).toBe(true);
        await waitForLabel(page, ".service-label", place.name);
        expect(consoleErrors(page)).toEqual([]);
      });
    }
  }

  // the curated government service sites (the curation PR): pins, named,
  // pinned true — addressed through services.json like the kinds above
  {
    const place = isolatedService("government_service");
    if (place) {
      test("(k) a government service centre pin named at zoom 15.6", async ({ page }) => {
        await openDetailMap(page);
        const source = (await detailSourceIds(page)).detail ?? "";
        await setView(page, { lng: place.lng, lat: place.lat, zoom: 15.6 });
        const found = await waitForRendered(page, { source, sourceLayer: "services", kind: "government_service" });
        expect(found.every((f) => f.layerType === "circle"), "the government pin draws as circles").toBe(true);
        expect(found.some((f) => f.properties.name === place.name && String(f.properties.pinned) === "true"), `"${place.name}" is the curated pin`).toBe(true);
        await waitForLabel(page, ".service-label", place.name);
        expect(consoleErrors(page)).toEqual([]);
      });
    }
  }

  test("(k+) free facility dots draw at zoom 15", async ({ page }) => {
    await openDetailMap(page);
    const source = (await detailSourceIds(page)).detail ?? "";
    // the first facility of the shipped tiles (walked in tile order at
    // collection time — deterministic on the committed set)
    const spot = facilitySpot();
    test.skip(spot === null, "the shipped set carries no facility");
    if (!spot) return;
    await setView(page, { lng: spot.lng, lat: spot.lat, zoom: 15 });
    const facilities = await waitForRendered(page, { source, sourceLayer: "facilities" });
    expect(facilities.length, `facility dots at zoom 15 around ${spot.lng}, ${spot.lat}`).toBeGreaterThan(0);
    expect(facilities.every((f) => f.layerType === "circle"), "facilities draw as plain dots").toBe(true);
    expect(consoleErrors(page)).toEqual([]);
  });

  test("(k++) the bay coast draws beach polygons in sand from zoom 14", async ({ page }) => {
    await openDetailMap(page);
    const source = (await detailSourceIds(page)).detail ?? "";
    // the first beach polygon of the shipped zoom-14 tiles (tile order —
    // deterministic on the committed set)
    const spot = beachSpot();
    test.skip(spot === null, "the shipped set carries no beach");
    if (!spot) return;
    await setView(page, { lng: spot.lng, lat: spot.lat, zoom: 14 });
    const beaches = await waitForRendered(page, { source, sourceLayer: "parks", kind: "beach" });
    expect(beaches.length, `beach polygons at ${spot.lng}, ${spot.lat} at zoom 14`).toBeGreaterThan(0);
    expect(beaches.every((f) => f.layerType === "fill"), "beaches are polygon fills").toBe(true);
    expect(consoleErrors(page)).toEqual([]);
  });

  /**
   * The first facility of the shipped zoom-15 tiles, in tile order: walk
   * the committed set (deterministic — the tests run against the built
   * app served from public/), decode each tile until a facilities feature
   * appears, and return where it sits. Null when the set carries none.
   */
  const facilitySpot = (): { lng: number; lat: number } | null => {
    const dir = new URL("../../public/data/detail/15/", import.meta.url).pathname;
    let files: string[] = [];
    const walkDir = (d: string) => {
      for (const entry of readdirSync(d, { withFileTypes: true })) {
        if (entry.isDirectory()) walkDir(`${d}/${entry.name}`);
        else if (entry.name.endsWith(".pbf")) files.push(`${d}/${entry.name}`);
      }
    };
    walkDir(dir);
    files = files.sort();
    for (const file of files) {
      const m = /15\/(\d+)\/(\d+)\.pbf$/.exec(file);
      if (!m) continue;
      const [x, y] = [Number(m[1]), Number(m[2])];
      const tile = new VectorTile(new Pbf(readFileSync(file)));
      const layer = tile.layers.facilities;
      if (!layer || layer.length === 0) continue;
      const feature = layer.feature(0);
      const { x: px, y: py } = feature.loadGeometry()[0][0];
      const n = 2 ** 15;
      const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / 4096)) / n))) * 180) / Math.PI;
      return { lng: ((x + px / 4096) / n) * 360 - 180, lat };
    }
    return null;
  };
  /** The first beach polygon of the shipped zoom-14 tiles, in tile order. */
  const beachSpot = (): { lng: number; lat: number } | null => {
    const dir = new URL("../../public/data/detail/14/", import.meta.url).pathname;
    let files: string[] = [];
    const walkDir = (d: string) => {
      for (const entry of readdirSync(d, { withFileTypes: true })) {
        if (entry.isDirectory()) walkDir(`${d}/${entry.name}`);
        else if (entry.name.endsWith(".pbf")) files.push(`${d}/${entry.name}`);
      }
    };
    walkDir(dir);
    files = files.sort();
    for (const file of files) {
      const m = /14\/(\d+)\/(\d+)\.pbf$/.exec(file);
      if (!m) continue;
      const [x, y] = [Number(m[1]), Number(m[2])];
      const tile = new VectorTile(new Pbf(readFileSync(file)));
      const layer = tile.layers.parks;
      if (!layer) continue;
      for (let i = 0; i < layer.length; i++) {
        const feature = layer.feature(i);
        if (feature.properties.kind !== "beach") continue;
        const { x: px, y: py } = feature.loadGeometry()[0][0];
        const n = 2 ** 14;
        const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / 4096)) / n))) * 180) / Math.PI;
        return { lng: ((x + px / 4096) / n) * 360 - 180, lat };
      }
    }
    return null;
  };

  test("(j) a screen over the bay logs no error and draws no geometry", async ({ page }) => {
    await openDetailMap(page);
    await setView(page, { lng: BAY[0], lat: BAY[1], zoom: 15 });
    const source = (await detailSourceIds(page)).detail ?? "";
    const painted = await rendered(page, { source });
    // the bay is water: the tile water layer may paint it; nothing else may
    expect(painted.filter((f) => f.sourceLayer !== "water"), `detail features painted over the bay: ${JSON.stringify(painted)}`).toEqual([]);
    console.log(`[detail] bay screen: ${painted.length} water feature(s) painted, ${tileRequests(page).length} detail tile(s) requested`);
    // the canvas painted (the bay is water), so "nothing" is not a blank frame
    const centre = await project(page, BAY);
    const { patches } = await sampleCanvas(page, [around("bay", centre, 4)]);
    expect(patches[0].classes.blue, `the bay is blue at ${JSON.stringify(centre)}: ${JSON.stringify(patches[0].top)}`).toBeGreaterThan(0);
    expect(consoleErrors(page)).toEqual([]);
  });
});
