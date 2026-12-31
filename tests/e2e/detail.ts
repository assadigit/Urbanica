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
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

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

/**
 * A drag pan by (dx, dy): a synthetic mousedown → mousemoves → mouseup
 * sequence on the canvas, dispatched in-page with the buttons state
 * (buttons: 1 while held — MapLibre's drag handler cancels a move whose
 * buttons flag reads 0, measured) and the cursor at the points. The
 * camera translates by exactly the pointer delta (validated: a +100 px
 * drag moves a marker +100 px), which is what the camera model records.
 * A Playwright `mouse` drag — real CDP events — is ignored by this
 * MapLibre build's drag handler (the same way its wheel events are, both
 * measured), so the DOM-event path is the one used.
 */
const dragBy = async (page: Page, dx: number, dy: number) => {
  await page.evaluate(
    ({ dx, dy }) => {
      const canvas = document.querySelector(".maplibregl-canvas");
      if (!(canvas instanceof HTMLCanvasElement)) throw new Error("no .maplibregl-canvas");
      const rect = canvas.getBoundingClientRect();
      const x0 = rect.x + rect.width / 2 - dx / 2;
      const y0 = rect.y + rect.height / 2 - dy / 2;
      const fire = (type: string, x: number, y: number, buttons: number) =>
        canvas.dispatchEvent(
          new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons }),
        );
      fire("mousedown", x0, y0, 1);
      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        fire("mousemove", x0 + (dx * i) / steps, y0 + (dy * i) / steps, 1);
      }
      fire("mouseup", x0 + dx, y0 + dy, 0);
    },
    { dx, dy },
  );
  await page.waitForTimeout(800); // the pan settles
};

/**
 * The centred camera of a fly-to-centre: the landing, then a real drag
 * that moves the target onto the CANVAS centre. The drag fixes the
 * Session-2 finding (the closing record's E item): the landing centres
 * the target at the FREE-area centre (desktop (830, 435)), so composing
 * the ±1-zoom button steps about the canvas centre — geometrically
 * correct, MapLibre eases around the map's own centre — pushed every
 * sampled point off-screen (×8 after three steps: the CBD point at
 * (830, 435) lands at (2160, 680)). With the target dragged onto the
 * canvas centre, the zoom steps keep it there and the fixture samples
 * around it stay on-screen — no `ZoomButtons zoomIn({around})` anchor
 * needed in the app (B's matching option in the closing record), and no
 * re-picking of samples. The model is the landing projection translated
 * by the drag vector.
 */
export const centreCamera = async (
  page: Page,
  centreId: string,
  point: [number, number],
  centreOn: [number, number] = point,
): Promise<Composed> => {
  await flyToCentre(page, centreId);
  const canvas = await canvasSize(page);
  const phone = (page.viewportSize()?.width ?? 1280) <= 480;
  // the landing model anchors on `point` (the centre's own coordinates —
  // what the fly-to actually puts at the free centre)
  const landing = landingProjection(point, canvas, phone);
  // the drag then moves `centreOn` onto the canvas centre: the view is
  // centred wherever the gate needs its samples, not only on the centre
  const at = landing.project(centreOn);
  const canvasCentre = { x: canvas.width / 2, y: canvas.height / 2 };
  const dx = canvasCentre.x - at.x;
  const dy = canvasCentre.y - at.y;
  await dragBy(page, dx, dy);
  return {
    ...landing,
    project: (lngLat: [number, number]) => {
      const p = landing.project(lngLat);
      return { x: p.x + dx, y: p.y + dy };
    },
  };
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
 * Opens the map legend's disclosure (the floating map-legend is a real
 * <button aria-expanded> that defaults collapsed on the compact panel
 * — every window ≤ 880 px tall, which includes the 1280×800 desktop — and
 * on phones; its checkbox rows are in the DOM but `hidden`, so getByRole
 * excludes them). Public interface only: the map-legend testid and the
 * toggle's accessible name "Map key" (`scope.legendLabel`) — the same
 * selector main's suites use, so the merged wording cannot drift again
 * (the release merge briefly renamed this toggle "Map layers", which
 * broke main's socio-economic gate). Idempotent — a click only when
 * collapsed.
 */
export const expandLayerControl = async (page: Page) => {
  const legend = page.getByTestId("map-legend");
  const toggle = legend.getByRole("button", { name: /Map key/ });
  await expect(toggle, "the map legend exists (CONTRACTS-DETAIL §9, map-legend)").toHaveCount(1);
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

/**
 * Road-hierarchy sample points in the CBD fixture tiles — the street probe
 * of the overlay gate (within the zoom-15 view of the CBD anchor).
 */
export const cbdRoadSamples = () => ({
  highway: isolatedRoadSample("highway", [144.955, -37.81], 2.5),
  street: isolatedRoadSample("street", [144.9643, -37.81329], 0.7),
  lane: isolatedRoadSample("lane", [144.955, -37.81], 1.5),
});

/**
 * Road-hierarchy samples as a CLUSTER: the freeway/street/lane triple near
 * `around` whose bounding box is smallest. Three independent
 * most-isolated picks scatter across 1.5 km — farther than a zoom-15
 * screen's ±750 m of latitude — while a cluster sits well inside the view
 * wherever the fixture holds all three classes together.
 */
export const clusteredRoadSamples = (around: [number, number], maxKm: number) => {
  const candidates = (kind: "highway" | "street" | "lane") => {
    const out: RoadSample[] = [];
    const roads = fixtureRoads().filter((r) => {
      const any = r.lines.flat()[0];
      return any && distanceM(any, around) < maxKm * 1000 * 1.5;
    });
    const othersGrid = gridOf(
      roads.filter((r) => roadClassOf(r) !== kind).flatMap((r) => r.lines.flat() as [number, number][]),
    );
    for (const road of roads) {
      if (roadClassOf(road) !== kind) continue;
      for (const line of road.lines) {
        if (line.length < 2) continue;
        const mid = line[Math.floor(line.length / 2)] as [number, number];
        if (distanceM(mid, around) > maxKm * 1000) continue;
        const isolation = nearestInGrid(mid, othersGrid);
        if (isolation < 8) continue;
        out.push({ kind, lngLat: [mid[0], mid[1]], name: road.name ?? null, isolationM: isolation });
      }
    }
    return out;
  };
  const byKind = {
    highway: candidates("highway"),
    street: candidates("street"),
    lane: candidates("lane"),
  };
  const span = (triple: RoadSample[]) => {
    const lats = triple.map((s) => s.lngLat[1]);
    const lngs = triple.map((s) => s.lngLat[0]);
    // latitude is the scarce axis (±0.0068° of a zoom-15 screen); weight it
    return Math.max(...lats) - Math.min(...lats) + (Math.max(...lngs) - Math.min(...lngs)) / 2;
  };
  let best: { samples: { highway: RoadSample; street: RoadSample; lane: RoadSample }; span: number } | null = null;
  for (const highway of byKind.highway) {
    for (const street of byKind.street) {
      for (const lane of byKind.lane) {
        const triple = [highway, street, lane];
        const s = span(triple);
        if (!best || s < best.span) best = { samples: { highway, street, lane }, span: s };
      }
    }
  }
  expect(best, `the fixture holds freeway, street and lane samples together within ${maxKm} km of ${around.map((v) => v.toFixed(4)).join(",")}`).not.toBeNull();
  return best.samples;
};

/**
 * Road-hierarchy sample points around Footscray — the one fixture place
 * whose zoom-15 view holds freeway, street AND lane together (the CBD
 * view has no freeway: the nearest motorway runs 1.5 km south of the
 * Hoddle Grid centre). All three classes sit within 1 km of the Footscray
 * centre, well inside the ±1.2 km × ±750 m zoom-15 view.
 */
export const footscrayRoadSamples = () => ({
  highway: isolatedRoadSample("highway", [144.90286, -37.80277], 1),
  street: isolatedRoadSample("street", [144.90286, -37.80277], 1),
  lane: isolatedRoadSample("lane", [144.90286, -37.80277], 1),
});

/** A station, tram stop, bus stop, taxi rank and landmark of the CBD fixture tiles. */
export const cbdPoiSamples = () => {
  const pois = fixturePois();
  /** Inside the zoom-15 view of the CBD anchor: ±0.0136° lng (±640 px) ×
 *  ±0.0068° lat (±400 px) — the box the samples must project into. */
const inZ15View = (p: { point: number[] }) =>
  Math.abs(p.point[0] - 144.9643) < 0.0136 && Math.abs(p.point[1] - (-37.81329)) < 0.0068;
/** Inside the zoom-16 view of the CBD anchor: ±0.0069° lng (±640 px at
 *  93,206 px/°) × ±0.0034° lat (±400 px at 118,000 px/°). */
const inZ16View = (p: { point: number[] }) =>
  Math.abs(p.point[0] - 144.9643) < 0.0069 && Math.abs(p.point[1] - (-37.81329)) < 0.0034;
  const landmarkKinds = ["museum", "library", "gallery", "theatre", "arts_centre", "stadium", "university", "college", "hospital", "townhall", "attraction", "memorial", "monument"];
  return {
    station: pois.find((p) => p.kind === "station" && inZ15View(p)) ?? null,
    stationLabelled: pois.find((p) => p.kind === "station" && Math.abs(p.point[0] - 144.9643) < 0.02 && (p.minZoom ?? 99) <= 13) ?? null,
    tramStop: pois.find((p) => p.kind === "tram_stop" && inZ15View(p)) ?? null,
    busStop: pois.find((p) => p.kind === "bus_stop" && inZ16View(p)) ?? null,
    // the taxi rank is sampled at zoom 16 (its contract threshold is 15.6): pick one inside the zoom-16 view
    taxi: pois.find((p) => p.kind === "taxi" && inZ16View(p)) ?? null,
    landmark: pois.find((p) => inZ15View(p) && p.name && landmarkKinds.includes(p.kind)) ?? null,
  };
};

/** A small park (landuse) of the CBD fixture tiles with an interior sample point. */
export const cbdParkSample = (): { lngLat: [number, number]; kind: string; name: string | null } | null => {
  for (const area of fixtureAreas("landuse")) {
    const ring = area.rings.reduce((a, b) => (b.length > a.length ? b : a), []);
    if (ring.length < 4) continue;
    const centre = ring[Math.floor(ring.length / 2)];
    if (Math.abs(centre[0] - 144.9643) > 0.0136 || Math.abs(centre[1] - (-37.81329)) > 0.0068) continue;
    if (pointInArea(centre, area)) return { lngLat: [centre[0], centre[1]], kind: area.kind, name: area.name ?? null };
  }
  return null;
};

/** Owner-named and class stores of the fixture shopping index (pins render from the shopping source at their real coordinates). */
export const shoppingPins = () => {
  const stores = fixtureShopping().stores;
  // Costco: the Ringwood branch — the one inside the Ringwood camera's
  // zoom-15 view (the index's first Costco is Ardeer, 40 km west)
  const ringwood = [145.22369, -37.81387] as const;
  const costco =
    stores
      .filter((s) => s.chain === "Costco")
      .sort((a, b) => distanceM([a.lng, a.lat], [ringwood[0], ringwood[1]]) - distanceM([b.lng, b.lat], [ringwood[0], ringwood[1]]))[0] ?? null;
  // the greengrocer and the independent supermarket of the FOOTSCRAY
  // zoom-16 view — the CBD view holds no greengrocer (measured: the
  // nearest sits 1.2 km north of the Hoddle Grid centre)
  const inFootscrayZ16 = (s: { lng: number; lat: number }) =>
    Math.abs(s.lng - 144.90286) < 0.0069 && Math.abs(s.lat - (-37.80277)) < 0.0034;
  // the nearest in-view store: a dot at the view's edge is a fragile
  // sample (its patch clips at the canvas edge) — pick the central one
  const nearestInView = (kind: string) => {
    const candidates = stores
      .filter((s) => s.kind === kind && s.chain === null && inFootscrayZ16(s))
      .sort(
        (a, b) =>
          distanceM([a.lng, a.lat], [144.90286, -37.80277]) - distanceM([b.lng, b.lat], [144.90286, -37.80277]),
      );
    return candidates[0] ?? null;
  };
  return {
    costco,
    pandaMart: stores.find((s) => /panda/i.test(s.chain ?? "")) ?? null,
    footscrayMarket: stores.find((s) => s.name === "Footscray Market") ?? null,
    greengrocer: nearestInView("greengrocer"),
    supermarket: nearestInView("supermarket"),
  };
};

/** The curated newcomer pins of the published index (Round 4 enrichment
 * layer): newcomer.json is small and committed, so the gate reads the real
 * public file — no fixture cut-out exists (the GeoJSON source renders the
 * pins wherever the camera goes; only the base tiles are fixtures). */
export const newcomerPins = () => {
  const places = JSON.parse(
    readFileSync(path.join(ROOT, "public", "data", "newcomer.json"), "utf8"),
  ).places as { category: string; kind: string; name: string; lng: number; lat: number }[];
  // the Iranian pin inside the Box Hill camera's reach (the index's
  // closest to the box-hill centre) and the government pin at the CBD
  // (Medicare Service Centre Melbourne, 219 m from the melbourne-central-city point)
  const nearest = (kind: string, to: [number, number]) =>
    places
      .filter((p) => p.kind === kind)
      .sort((a, b) => distanceM([a.lng, a.lat], to) - distanceM([b.lng, b.lat], to))[0] ?? null;
  return {
    iranian: nearest("iranian_grocer", [145.12406, -37.82129]),
    government: nearest("government_service", [144.9643, -37.81329]),
  };
};

/** The REQUEST-1 port's service dot for the pixel gate: the medical centre
 * nearest the CBD point (Collins St Medical Center, 324 m — inside the CBD
 * fixture camera's reach, like the government pin), from the real
 * services.json (the fixture maps only the tile set, shopping and the
 * sprite; the services index serves from the built tree). */
export const servicePlace = () => {
  const places = JSON.parse(
    readFileSync(path.join(ROOT, "public", "data", "services.json"), "utf8"),
  ).places as { category: string; kind: string; name: string; lng: number; lat: number }[];
  return (
    places
      .filter((p) => p.kind === "medical_centre")
      .sort((a, b) => distanceM([a.lng, a.lat], [144.9643, -37.81329]) - distanceM([b.lng, b.lat], [144.9643, -37.81329]))[0] ?? null
  );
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
