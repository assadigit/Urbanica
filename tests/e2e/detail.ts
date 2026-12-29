/**
 * Camera + sampling helpers for the map-detail gates (spec-map-detail.md
 * §7, orchestrator/CONTRACTS-DETAIL.md). Everything drives the app through
 * public interfaces only:
 *
 *  - camera: the cross-lane `urbanica:fly-to-centre` window event
 *    (orchestrator/CONTRACTS.md §6) lands a deterministic camera — the
 *    centre fitted into the interface-free area (selectionPadding:
 *    desktop {left 380, top 70}, phone {top 110, bottom 120}) at
 *    CENTRE_FLY_ZOOM, measured MapLibre zoom 12.0000 on both sizes (the
 *    fitted marker projection of tests/e2e/helpers.ts reports it as
 *    "13.0000" because its formula assumes 256-px worlds; MapLibre uses
 *    512-px — every zoom in this module is a MAPLIBRE zoom unless a name
 *    says helperZoom).
 *  - projection: analytic Web Mercator anchored at the landing (the centre
 *    point projects at the free-area centre at zoom 12), COMPOSED across
 *    the zoom buttons — MapLibre zoomIn/zoomOut ease exactly ±1 zoom
 *    around the canvas centre, so screenᵢ₊₁(p) = centre +
 *    (screenᵢ(p) − centre)·2^Δ. The analytic camera is validated against
 *    the marker fit in detail.e2e.ts's camera test (≤ 2 CSS px).
 *  - pixels: canvas-only screenshots decoded in the page
 *    (scripts/e2e/lib/dom.mjs `sampleDetailPatches`), classified against
 *    the contract §7 colours.
 *
 * Road/stop/park/taxi/landmark/shop sample points are derived from the
 * committed fixture at import time (tests/lib/fixtureTiles.ts) — the gates
 * sample where the tiles really hold that geometry, never invented
 * coordinates.
 */
import { expect, type Page } from "@playwright/test";
import { sampleDetailPatches, setCanvasOnlyDeep } from "../../scripts/e2e/lib/dom.mjs";
import { waitForMap } from "./helpers";
import {
  fixtureRoads,
  fixturePois,
  fixtureAreas,
  fixtureShopping,
  fixtureTransit,
  pointInArea,
  distanceM,
  roadClassOf,
} from "../lib/fixtureTiles";

/* ---------------------------- camera ---------------------------- */

export const PLACES = {
  cbd: { centreId: "melbourne-central-city", point: [144.9643, -37.81329] as [number, number] },
  footscray: { centreId: "footscray", point: [144.90286, -37.80277] as [number, number] },
  boxHill: { centreId: "box-hill", point: [145.12406, -37.82129] as [number, number] },
  frankston: { centreId: "frankston", point: [145.12307, -38.14449] as [number, number] },
  ringwood: { centreId: "ringwood", point: [145.22369, -37.81387] as [number, number] },
} as const;

/** MapLibre zoom of the fly-to-centre landing (measured 12.0000; CENTRE_FLY_ZOOM). */
export const CENTRE_LANDING_ZOOM = 12;

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

export type Composed = {
  /** MapLibre zoom (512-px world), not the helpers' 256-px "equivalent" zoom */
  zoom: number;
  project: (lngLat: [number, number]) => { x: number; y: number };
  canvas: { width: number; height: number };
};

/** The interface-free area centre the fly-to cameras centre on (selectionPadding, src/map/selection.ts). */
const freeCentre = (canvas: { width: number; height: number }, phone: boolean) =>
  phone
    ? { x: (0 + canvas.width - 0) / 2, y: (110 + canvas.height - 120) / 2 }
    : { x: (380 + canvas.width - 0) / 2, y: (70 + canvas.height - 0) / 2 };

/** The analytic projection of a fly-to-centre landing: the point at the free centre, MapLibre zoom 12. */
const landingProjection = (point: [number, number], canvas: { width: number; height: number }, phone: boolean): Composed => {
  const anchor = freeCentre(canvas, phone);
  const world = 512 * 2 ** CENTRE_LANDING_ZOOM;
  return {
    zoom: CENTRE_LANDING_ZOOM,
    canvas,
    project: ([lng, lat]) => ({
      x: anchor.x + ((lng - point[0]) * world) / 360,
      y: anchor.y - ((mercY(lat) - mercY(point[1])) * world) / (2 * Math.PI),
    }),
  };
};

/** Waits for the strategic-centres data, dispatches fly-to-centre, waits for the flight to settle. */
export const flyToCentre = async (page: Page, centreId: string) => {
  await page.goto("/");
  await waitForMap(page);
  await expect
    .poll(() => page.evaluate(() => document.querySelectorAll(".centre-marker[data-centre-id]").length), {
      timeout: 30_000,
      message: "strategic-centre data loaded (the fly-to events resolve centreIds against it)",
    })
    .toBeGreaterThan(0);
  await page.evaluate(
    (id) => window.dispatchEvent(new CustomEvent("urbanica:fly-to-centre", { detail: { centreId: id } })),
    centreId,
  );
  await page.waitForTimeout(4200); // the flight eases from the overview
  // settle: a visible marker's transform reads the same twice
  let previous = "";
  for (let i = 0; i < 20; i++) {
    const state = await page.evaluate(() => {
      const marker = document.querySelector('.centre-marker[data-centre-id]:not([style*="display: none"])');
      return marker instanceof HTMLElement ? marker.style.transform : "";
    });
    if (state !== "" && state === previous) break;
    previous = state;
    await page.waitForTimeout(400);
  }
};

/** The landing camera of a fly-to-centre (analytic; validated against the marker fit in the camera test). */
export const centreCamera = async (page: Page, centreId: string, point: [number, number]): Promise<Composed> => {
  await flyToCentre(page, centreId);
  const canvas = await canvasSize(page);
  const phone = (page.viewportSize()?.width ?? 1280) <= 480;
  return landingProjection(point, canvas, phone);
};

/** Steps the camera with the zoom buttons (each click = exactly ±1 MapLibre zoom). */
export const stepZoom = async (page: Page, clicks: number) => {
  const name = clicks >= 0 ? "Zoom in" : "Zoom out";
  for (let i = 0; i < Math.abs(clicks); i++) {
    await page.getByRole("button", { name }).click();
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(400); // the last ease finishes
};

/** The projection after ±1-zoom button steps, composed around the canvas centre. */
export const afterSteps = (base: Composed, steps: number): Composed => ({
  zoom: base.zoom + steps,
  canvas: base.canvas,
  project: ([lng, lat]) => {
    const p = base.project([lng, lat]);
    const k = 2 ** steps;
    return {
      x: base.canvas.width / 2 + (p.x - base.canvas.width / 2) * k,
      y: base.canvas.height / 2 + (p.y - base.canvas.height / 2) * k,
    };
  },
});

/**
 * Opens the overlay layer control's disclosure (Agent C's LayerControl is a
 * real <button aria-expanded> that defaults collapsed on the compact panel
 * — every window ≤ 880 px tall, which includes the 1280×800 desktop — and
 * on phones; its checkbox rows are in the DOM but `hidden`, so getByRole
 * excludes them). Public interface only: the button's accessible name
 * "Map layers" (`layers.title`). Idempotent — a click only when collapsed.
 */
export const expandLayerControl = async (page: Page) => {
  const toggle = page.getByRole("button", { name: "Map layers" });
  await expect(toggle, "the overlay layer control exists (CONTRACTS-DETAIL §9)").toHaveCount(1);
  if ((await toggle.getAttribute("aria-expanded")) === "false") {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // the rows unhide with the disclosure body
  await expect(page.getByRole("checkbox", { name: "Streets & roads" })).toBeVisible();
};

/** Canvas client size in CSS px. */
export const canvasSize = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector(".maplibregl-canvas");
    return { width: canvas?.clientWidth ?? 0, height: canvas?.clientHeight ?? 0 };
  });

/* ---------------------------- pixels ---------------------------- */

export type PatchSample = {
  id: string;
  box: [number, number, number, number];
  median: [number, number, number];
  classes: Record<string, number>;
};

/** Canvas-only patch samples: DOM overlays hidden, screenshot decoded and classified in the page. */
export const sampleAt = async (page: Page, patches: { id: string; x: number; y: number; r: number }[]) => {
  const hidden = await page.evaluate(setCanvasOnlyDeep, true);
  expect(hidden, "the shell and map overlays are hidden for the canvas-only capture").toBeGreaterThan(0);
  try {
    await page.waitForTimeout(150);
    const png = await page.screenshot({ type: "png" });
    const result = await page.evaluate(sampleDetailPatches, {
      b64: png.toString("base64"),
      patches: patches.map((p) => ({ id: p.id, x1: p.x - p.r, y1: p.y - p.r, x2: p.x + p.r, y2: p.y + p.r })),
    });
    return result.patches as PatchSample[];
  } finally {
    await page.evaluate(setCanvasOnlyDeep, false);
  }
};

/** Collects console errors, excluding the known baseline 404 of the optional precincts file (CONTRACTS §4.3, fail-closed loader). */
export const watchConsole = (page: Page): string[] => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    // the optional central-precincts.geojson is absent by contract; the
    // browser logs its 404 though the app handles it fail-closed
    if (text.includes("404") && text.includes("Failed to load resource")) return;
    errors.push(text);
  });
  page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
  return errors;
};

/* ---------------- fixture-derived sample points ---------------- */

export type RoadSample = { kind: "highway" | "street" | "lane"; lngLat: [number, number]; name: string | null; isolationM: number };

/** ~220 m grid over road vertices for fast isolation lookups. */
const gridOf = (vertices: [number, number][]) => {
  const cell = (p: [number, number]) => `${Math.round(p[0] * 450)},${Math.round(p[1] * 450)}`;
  const grid = new Map<string, [number, number][]>();
  for (const v of vertices) {
    const key = cell(v);
    const bucket = grid.get(key);
    if (bucket) bucket.push(v);
    else grid.set(key, [v]);
  }
  return { grid, cell };
};

const nearestInGrid = (point: [number, number], g: ReturnType<typeof gridOf>): number => {
  const [gx, gy] = g.cell(point).split(",").map(Number);
  let best = Number.POSITIVE_INFINITY;
  for (const dx of [0, -1, 1]) {
    for (const dy of [0, -1, 1]) {
      const bucket = g.grid.get(`${gx + dx},${gy + dy}`);
      if (!bucket) continue;
      for (const v of bucket) {
        const d = distanceM(point, v);
        if (d < best) best = d;
      }
    }
  }
  return best;
};

/** The most isolated mid-segment vertex of one road class near `around`: farthest from any other-class road vertex. */
const isolatedRoadSample = (kind: "highway" | "street" | "lane", around: [number, number], maxKm: number): RoadSample | null => {
  const roads = fixtureRoads().filter((r) => {
    const any = r.lines.flat()[0];
    return any && distanceM(any, around) < maxKm * 1000 * 1.5;
  });
  const othersGrid = gridOf(
    roads.filter((r) => roadClassOf(r) !== kind).flatMap((r) => r.lines.flat() as [number, number][]),
  );
  let best: RoadSample | null = null;
  for (const road of roads) {
    if (roadClassOf(road) !== kind) continue;
    for (const line of road.lines) {
      if (line.length < 2) continue;
      const mid = line[Math.floor(line.length / 2)] as [number, number];
      if (distanceM(mid, around) > maxKm * 1000) continue;
      const isolation = nearestInGrid(mid, othersGrid);
      if (!best || isolation > best.isolationM)
        best = { kind, lngLat: [mid[0], mid[1]], name: road.name ?? null, isolationM: isolation };
    }
  }
  return best;
};

/** Road-hierarchy sample points in the CBD fixture tiles (used at zoom 15/16). */
export const cbdRoadSamples = () => ({
  highway: isolatedRoadSample("highway", [144.955, -37.81], 2.5),
  street: isolatedRoadSample("street", [144.955, -37.81], 1.5),
  lane: isolatedRoadSample("lane", [144.955, -37.81], 1.5),
});

/** A station, tram stop, bus stop, taxi rank and landmark of the CBD fixture tiles. */
export const cbdPoiSamples = () => {
  const pois = fixturePois();
  const near = (p: { point: number[] }, km = 2) => distanceM([p.point[0], p.point[1]], [144.955, -37.81]) < km * 1000;
  const landmarkKinds = ["museum", "library", "gallery", "theatre", "arts_centre", "stadium", "university", "college", "hospital", "townhall", "attraction", "memorial", "monument"];
  return {
    station: pois.find((p) => p.kind === "station" && near(p) && (p.name === "Parliament" || p.name === "Southern Cross")) ?? null,
    stationLabelled: pois.find((p) => p.kind === "station" && near(p, 2.5) && (p.minZoom ?? 99) <= 13) ?? null,
    tramStop: pois.find((p) => p.kind === "tram_stop" && near(p)) ?? null,
    busStop: pois.find((p) => p.kind === "bus_stop" && near(p)) ?? null,
    taxi: pois.find((p) => p.kind === "taxi" && near(p)) ?? null,
    landmark: pois.find((p) => near(p, 2) && p.name && landmarkKinds.includes(p.kind)) ?? null,
  };
};

/** A small park (landuse) of the CBD fixture tiles with an interior sample point. */
export const cbdParkSample = (): { lngLat: [number, number]; kind: string; name: string | null } | null => {
  for (const area of fixtureAreas("landuse")) {
    const ring = area.rings.reduce((a, b) => (b.length > a.length ? b : a), []);
    if (ring.length < 4) continue;
    const centre = ring[Math.floor(ring.length / 2)];
    if (distanceM(centre, [144.955, -37.81]) > 2000) continue;
    if (pointInArea(centre, area)) return { lngLat: [centre[0], centre[1]], kind: area.kind, name: area.name ?? null };
  }
  return null;
};

/** Owner-named and class stores of the fixture shopping index (pins render from the shopping source at their real coordinates). */
export const shoppingPins = () => {
  const inCbd = (s: { lng: number; lat: number }) => s.lng > 144.93 && s.lng < 144.98 && s.lat > -37.83 && s.lat < -37.78;
  const stores = fixtureShopping().stores;
  return {
    costco: stores.find((s) => s.chain === "Costco") ?? null,
    pandaMart: stores.find((s) => /panda/i.test(s.chain ?? "")) ?? null,
    footscrayMarket: stores.find((s) => s.name === "Footscray Market") ?? null,
    greengrocer: stores.find((s) => s.kind === "greengrocer" && inCbd(s)) ?? null,
    supermarket: stores.find((s) => s.kind === "supermarket" && s.chain === null && inCbd(s)) ?? null,
  };
};

const lineVertices = (geometry: { type: string; coordinates: unknown }): [number, number][] => {
  const out: [number, number][] = [];
  const walk = (node: unknown): void => {
    if (!Array.isArray(node)) return;
    if (typeof node[0] === "number" && typeof node[1] === "number") {
      out.push([node[0], node[1]]);
      return;
    }
    for (const child of node) walk(child);
  };
  walk(geometry.coordinates);
  return out;
};

/** A train line vertex near the CBD for the zoom-12 network-view pixel gate. */
export const trainLineSample = (): { lngLat: [number, number]; line: string; operator: string } | null => {
  for (const feature of fixtureTransit("train").features) {
    const vertices = lineVertices(feature.geometry as { type: string; coordinates: unknown });
    const mid = vertices[Math.floor(vertices.length / 2)];
    if (mid && distanceM(mid, [144.96, -37.815]) < 1500)
      return { lngLat: mid, line: String(feature.properties?.name ?? ""), operator: String(feature.properties?.operator ?? "") };
  }
  return null;
};

/** A bus route vertex near the CBD for the bus-switch pixel gate. */
export const busLineSample = (): { lngLat: [number, number]; route: string } | null => {
  for (const feature of fixtureTransit("bus").features) {
    const vertices = lineVertices(feature.geometry as { type: string; coordinates: unknown });
    const mid = vertices[Math.floor(vertices.length / 2)];
    if (mid && distanceM(mid, [144.958, -37.812]) < 600)
      return { lngLat: mid, route: String(feature.properties?.name ?? "") };
  }
  return null;
};
