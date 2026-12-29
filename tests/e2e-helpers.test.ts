/**
 * Unit tests for the map-detail browser helpers (tests/e2e/helpers.ts and
 * the in-page observers of scripts/e2e/lib/dom.mjs) without a browser: a
 * fake page for the Node-side collectors and, under jsdom, a fake
 * `window.__urbanicaMap` for the in-page observers — the same surface
 * MapLibre exposes to them (jumpTo, once, getStyle, queryRenderedFeatures,
 * getLayer, project).
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  busSwitchState,
  detailSources,
  hasMapHook,
  layersForSource,
  layersForSourceLayer,
  layerRanges,
  lineWidths,
  mapViewInPage,
  projectPoint,
  renderedFeatures,
  tileBox,
} from "../scripts/e2e/lib/dom.mjs";
import {
  BUS_SWITCH_MISSING,
  consoleErrors,
  consoleMessages,
  MAP_HOOK_MISSING,
  MapHookMissingError,
  metresPerPixel,
  requests,
  setView,
  tileCentre,
  tileIntersects,
  tileOf,
  tileRequests,
  toggleBusRoutes,
  trackRequests,
  transitRequestsFor,
} from "./e2e/helpers";

/** A page that only knows how to register event handlers; tests fire them. */
type Handlers = Record<string, ((...args: unknown[]) => void)[]>;
const fakePage = () => {
  const handlers: Handlers = {};
  return {
    handlers,
    on: (event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] ??= [];
      handlers[event].push(handler);
    },
    emit: (event: string, ...args: unknown[]) => {
      for (const handler of handlers[event] ?? []) handler(...args);
    },
    evaluate: vi.fn(async () => null),
    getByTestId: () => ({ count: async () => 0 }),
  };
};

afterEach(() => {
  delete (window as { __urbanicaMap?: unknown }).__urbanicaMap;
});

describe("the console collector", () => {
  it("collects console errors and page errors, filters nothing, and keeps warnings out of the error list", () => {
    const page = fakePage();
    expect(consoleErrors(page)).toEqual([]);
    page.emit("console", { type: () => "warning", text: () => "a warning", location: () => ({ url: "/x.js" }) });
    page.emit("console", { type: () => "error", text: () => "Failed to load resource", location: () => ({ url: "/data/detail/14/1/2.pbf" }) });
    page.emit("pageerror", { name: "TypeError", message: "boom" });
    page.emit("console", { type: () => "log", text: () => "hello", location: () => ({}) });
    expect(consoleMessages(page)).toHaveLength(4);
    expect(consoleErrors(page)).toEqual([
      { kind: "console", type: "error", text: "Failed to load resource", url: "/data/detail/14/1/2.pbf" },
      { kind: "pageerror", type: "error", text: "TypeError: boom", url: "" },
    ]);
  });
});

describe("the request log", () => {
  it("records every request with its status and parses the detail tiles", () => {
    const page = fakePage();
    const key = {};
    trackRequests(page);
    page.emit("request", { url: () => "http://127.0.0.1:4184/data/detail/14/14788/10053.pbf", resourceType: () => "xhr", method: () => "GET" });
    page.emit("request", { url: () => "http://127.0.0.1:4184/data/transit/train-lines.geojson", resourceType: () => "fetch", method: () => "GET" });
    page.emit("response", { request: () => key, status: () => 200 });
    expect(requests(page)).toHaveLength(2);
    const tiles = tileRequests(page);
    expect(tiles).toMatchObject([{ z: 14, x: 14788, y: 10053, path: "/data/detail/14/14788/10053.pbf", status: null, failed: null }]);
    expect(transitRequestsFor(page, "train")).toMatchObject([{ path: "/data/transit/train-lines.geojson" }]);
    expect(transitRequestsFor(page, "bus")).toEqual([]);
  });

  it("refuses a page it was never attached to", () => {
    expect(() => requests(fakePage())).toThrow(/trackRequests\(page\)/);
  });
});

describe("setView and the switch without their contract hooks", () => {
  it("setView names the missing test hook", async () => {
    await expect(setView(fakePage() as never, { lng: 144.9, lat: -37.8, zoom: 15 })).rejects.toThrow(MAP_HOOK_MISSING);
    await expect(setView(fakePage() as never, { lng: 144.9, lat: -37.8, zoom: 15 })).rejects.toBeInstanceOf(MapHookMissingError);
  });

  it("setView fails when the camera did not land on the zoom asked for", async () => {
    const page = fakePage();
    page.evaluate.mockResolvedValue({ zoom: 14, lng: 144.9, lat: -37.8, idle: true, moving: false });
    await expect(setView(page as never, { lng: 144.9, lat: -37.8, zoom: 15 })).rejects.toThrow(/zoom 15/);
    page.evaluate.mockResolvedValue({ zoom: 15, lng: 144.9, lat: -37.8, idle: true, moving: false });
    await expect(setView(page as never, { lng: 144.9, lat: -37.8, zoom: 15 })).resolves.toMatchObject({ zoom: 15 });
  });

  it("toggleBusRoutes names the missing legend switch", async () => {
    await expect(toggleBusRoutes(fakePage() as never, true)).rejects.toThrow(BUS_SWITCH_MISSING);
  });
});

describe("web mercator helpers", () => {
  it("finds the tiles of CONTRACTS-DETAIL §13's fixture facts", () => {
    expect(tileOf([144.9525, -37.8184], 15)).toEqual({ z: 15, x: 29577, y: 20107 }); // Southern Cross
    expect(tileOf([144.90208, -37.80059], 15)).toEqual({ z: 15, x: 29573, y: 20105 }); // Footscray Market
    expect(tileOf([144.79905, -37.7697], 15)).toEqual({ z: 15, x: 29563, y: 20101 }); // Costco Ardeer
    expect(tileOf([145.03248, -37.74214], 15)).toEqual({ z: 15, x: 29585, y: 20098 }); // Panda Mart Preston
    const centre = tileCentre({ z: 14, x: 14788, y: 10053 });
    expect(tileOf(centre, 14)).toEqual({ z: 14, x: 14788, y: 10053 });
    expect(tileIntersects({ z: 14, x: 14789, y: 10053 }, [144.77783, -37.85751, 145.0415, -37.73597])).toBe(true);
    expect(tileIntersects({ z: 14, x: 14781, y: 10049 }, [144.77783, -37.85751, 145.0415, -37.73597])).toBe(true);
    expect(tileIntersects({ z: 14, x: 14790, y: 10067 }, [144.77783, -37.85751, 145.0415, -37.73597])).toBe(false);
    expect(metresPerPixel(-37.8, 15)).toBeGreaterThan(3.5);
    expect(metresPerPixel(-37.8, 15)).toBeLessThan(4);
  });
});

/* ---- in-page observers, with a fake MapLibre instance on window ---- */

type Fake = Record<string, unknown>;
const STYLE = {
  layers: [
    { id: "freeway-casing", type: "line", source: "detail", "source-layer": "roads" },
    { id: "freeway-fill", type: "line", source: "detail", "source-layer": "roads", minzoom: 14, maxzoom: 16 },
    { id: "train-line", type: "line", source: "transit-train", layout: { visibility: "visible" } },
    { id: "stop-label", type: "symbol", source: "detail", "source-layer": "stops", minzoom: 15.5 },
  ],
  sources: {
    detail: { type: "vector", tiles: ["urbanica-tiles://detail/{z}/{x}/{y}.pbf"] },
    // Agent B's shape: the fetched lines themselves, identified by the contract id (§6.1)
    "transit-train": { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    // the fixture-era shape: a URL
    "bus-lines": { type: "geojson", data: "/data/transit/bus-lines.geojson" },
  },
};

const fakeMap = (overrides: Fake = {}) =>
  ({
    jumpTo: vi.fn(),
    once: vi.fn((_event: string, callback: () => void) => setTimeout(callback, 0)),
    getZoom: () => 15,
    getCenter: () => ({ lng: 144.9, lat: -37.8 }),
    isMoving: () => false,
    getStyle: () => STYLE,
    queryRenderedFeatures: vi.fn(() => []),
    getLayer: () => undefined,
    getPaintProperty: () => ["interpolate", ["linear"], ["zoom"], 14, 3.5, 15.5, 8],
    project: ([lng, lat]: number[]) => ({ x: lng * 1000, y: -lat * 1000 }),
    ...overrides,
  }) as unknown as Fake;

const hook = (overrides?: Fake) => {
  (window as { __urbanicaMap?: unknown }).__urbanicaMap = fakeMap(overrides);
  return window.__urbanicaMap as Fake;
};

describe("the hook", () => {
  it("is absent until the map is there", () => {
    expect(hasMapHook()).toBe(false);
    hook();
    expect(hasMapHook()).toBe(true);
  });

  it("jumps to the view and resolves on idle, reporting where the camera landed", async () => {
    expect(await mapViewInPage({ lng: 144.9, lat: -37.8, zoom: 15 })).toBeNull();
    const map = hook();
    const landed = await mapViewInPage({ lng: 144.9, lat: -37.8, zoom: 15 });
    expect(map.jumpTo).toHaveBeenCalledWith({ center: [144.9, -37.8], zoom: 15 });
    expect(landed).toMatchObject({ zoom: 15, lng: 144.9, lat: -37.8, idle: true, moving: false });
  });

  it("resolves without idle once the wait is over", async () => {
    hook({ once: vi.fn() });
    vi.useFakeTimers();
    const pending = mapViewInPage({ lng: 0, lat: 0, zoom: 1, maxWaitMs: 50 });
    await vi.advanceTimersByTimeAsync(60);
    vi.useRealTimers();
    expect(await pending).toMatchObject({ idle: false });
  });
});

describe("reading the style through the hook", () => {
  it("finds the detail and transit sources by their data", () => {
    expect(detailSources()).toBeNull();
    hook();
    expect(detailSources()).toEqual({ detail: "detail", train: "transit-train", tram: null, bus: "bus-lines" });
    expect(layersForSourceLayer("roads")).toEqual({ line: ["freeway-casing", "freeway-fill"], fill: [], circle: [], symbol: [], other: [] });
    expect(layersForSourceLayer("stops").symbol).toEqual(["stop-label"]);
    expect(layersForSource("transit-train").line).toEqual(["train-line"]);
    expect(layerRanges(["freeway-fill", "stop-label", "train-line"])).toEqual([
      { id: "freeway-fill", minzoom: 14, maxzoom: 16, visibility: "visible" },
      { id: "train-line", minzoom: null, maxzoom: null, visibility: "visible" },
      { id: "stop-label", minzoom: 15.5, maxzoom: null, visibility: "visible" },
    ]);
  });

  it("returns what MapLibre rendered, narrowed to a source, a source layer, a kind and a screen box", () => {
    expect(renderedFeatures({})).toBeNull();
    const features = [
      { layer: { id: "freeway-fill" }, source: "detail", sourceLayer: "roads", properties: { kind: "freeway", name: "CityLink" } },
      { layer: { id: "freeway-casing" }, source: "detail", sourceLayer: "roads", properties: { kind: "street" } },
      { layer: { id: "train-line" }, source: "transit-train", properties: { mode: "train" } },
    ];
    // like MapLibre, the fake honours the layers option and returns every layer's hits otherwise
    const query = vi.fn((_geometry: unknown, options: { layers?: string[] }) =>
      features.filter((feature) => !options?.layers || options.layers.includes(feature.layer.id)),
    );
    hook({ queryRenderedFeatures: query });
    expect(renderedFeatures({ source: "detail", sourceLayer: "roads", kind: "freeway" })).toEqual([
      { layer: "freeway-fill", layerType: "line", source: "detail", sourceLayer: "roads", properties: { kind: "freeway", name: "CityLink" } },
    ]);
    expect(renderedFeatures({ source: "transit-train" })).toHaveLength(1);
    expect(renderedFeatures({ layers: ["train-line"] })).toHaveLength(1);
    expect(query).toHaveBeenLastCalledWith(undefined, { layers: ["train-line"] });
    renderedFeatures({ box: [10, 20, 30, 40] });
    expect(query).toHaveBeenLastCalledWith(
      [
        [10, 20],
        [30, 40],
      ],
      {},
    );
  });

  it("reads each line layer's evaluated width, evaluating a data-driven one with the kind", () => {
    expect(lineWidths({ layers: ["x"] })).toBeNull();
    const constant = { isConstant: () => true, constantOr: () => 6.5 };
    const driven = { isConstant: () => false, evaluate: (feature: { properties: { kind: string } }) => (feature.properties.kind === "lane" ? 1.4 : 3.3) };
    hook({
      getLayer: (id: string) => ({ paint: { get: (name: string) => (name === "line-width" ? (id === "a" ? constant : driven) : undefined) } }),
    });
    expect(lineWidths({ layers: ["a", "b"], kind: "lane" })).toMatchObject([
      { layer: "a", width: 6.5 },
      { layer: "b", width: 1.4 },
    ]);
    expect(lineWidths({ layers: ["b"], kind: "street" })[0].width).toBe(3.3);
  });

  it("projects points and tiles", () => {
    expect(projectPoint([1, 2])).toBeNull();
    hook();
    expect(projectPoint([144.9, -37.8])).toEqual({ x: 144_900, y: 37_800 });
    const box = tileBox({ z: 0, x: 0, y: 0 });
    expect(box?.[0]).toBe(-180_000);
    expect(box?.[2]).toBe(180_000);
  });
});

describe("the bus-route switch", () => {
  it("reports an absent switch, and a present one with its state and label", () => {
    expect(busSwitchState()).toEqual({ present: false, visible: false, checked: null, label: "" });
    document.body.innerHTML = '<label><input type="checkbox" data-testid="bus-routes-switch">Bus routes</label>';
    expect(busSwitchState()).toMatchObject({ present: true, checked: false, label: "Bus routes" });
  });
});
