// Build public/data/detail/{z}/{x}/{y}.pbf: self-hosted OpenStreetMap detail
// tiles for zooms 14 and 15 (orchestrator/CONTRACTS-DETAIL.md). Repeatable;
// every knob is in config/city.json under "detail" and "shopping".
//
// Pipeline: Protomaps daily build (OpenStreetMap, ODbL; one HTTP range
//           request per tile)
//           -> curate into the contract's eight layers (lib/detail-kinds.mjs)
//           -> re-encode with vt-pbf (only the contract's properties kept)
//           -> public/data/detail/{z}/{x}/{y}.pbf + public/data/detail.json
//           -> public/data/shopping.json (every named affordable place)
//
// Run:  node scripts/data/build-detail-tiles.mjs                 metropolitan Melbourne, clipped to the 31 LGAs
//       node scripts/data/build-detail-tiles.mjs --tiles 15/29581/20110,14/14790/10055
//       node scripts/data/build-detail-tiles.mjs --out /tmp/detail   (anywhere else)
// A missing or empty tile is simply not written: the browser's protocol
// handler turns the SPA fallback's HTML into an empty tile.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { PMTiles, FetchSource } from "pmtiles";
import vtPbf from "vt-pbf";
import {
  DETAIL_LAYERS,
  PARK_LANDUSE_KINDS,
  WATER_KINDS,
  WATERWAY_KINDS,
  facilitiesKind,
  landmarkClass,
  railKind,
  roadKind,
  servicesKind,
  shoppingKind,
  stopKind,
} from "./lib/detail-kinds.mjs";
import { CONFIG, ROOT, log, pointInPolygons } from "./lib/shared.mjs";

const detail = CONFIG.detail;
const shopping = CONFIG.shopping;
const services = CONFIG.services ?? {};
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i === -1 ? fallback : argv[i + 1];
};
const outDir = path.resolve(arg("--out", path.join(ROOT, "public", "data", "detail")));
const metroFile = path.join(ROOT, detail.metroBoundary);

// ---- tile addressing -------------------------------------------------------
export const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
export const latToY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
export const tileOf = (lng, lat, z) => [Math.floor(lonToX(lng, z)), Math.floor(latToY(lat, z))];
/** [west, south, east, north] of a tile. */
export const tileBounds = (z, x, y) => {
  const n = 2 ** z;
  const yToLat = (yy) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * yy) / n))) * 180) / Math.PI;
  return [(x / n) * 360 - 180, yToLat(y + 1), ((x + 1) / n) * 360 - 180, yToLat(y)];
};

/** The metropolitan perimeter as the Polygon list `pointInPolygons` reads. */
export const metroPolygons = (geometry) =>
  geometry.type === "Polygon" ? [geometry] : geometry.coordinates.map((p) => ({ type: "Polygon", coordinates: p }));

/**
 * Every tile of the metropolitan bbox that touches the metropolitan
 * perimeter: a tile is kept when its centre or any point of a
 * `clipGrid` × `clipGrid` sample lies inside the metro polygon.
 */
export function metroTiles(bbox, geometry, zooms, clipGrid = 4) {
  const polygons = metroPolygons(geometry);
  const [xmin, ymin, xmax, ymax] = bbox;
  const tiles = [];
  for (const z of zooms) {
    const x0 = Math.floor(lonToX(xmin, z));
    const x1 = Math.ceil(lonToX(xmax, z)) - 1;
    const y0 = Math.floor(latToY(ymax, z));
    const y1 = Math.ceil(latToY(ymin, z)) - 1;
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const [w, s, e, n] = tileBounds(z, x, y);
        let inside = false;
        for (let i = 0; i < clipGrid && !inside; i++) {
          for (let j = 0; j < clipGrid && !inside; j++) {
            const lng = w + ((i + 0.5) * (e - w)) / clipGrid;
            const lat = s + ((j + 0.5) * (n - s)) / clipGrid;
            if (pointInPolygons([lng, lat], polygons)) inside = true;
          }
        }
        if (inside) tiles.push([z, x, y]);
      }
    }
  }
  return tiles;
}

// ---- curation ----------------------------------------------------------------
/** @mapbox/vector-tile geometry (arrays of {x, y}) → plain coordinates for vt-pbf. */
const toCoords = (geometry, type) => {
  const pt = (p) => [p.x, p.y];
  if (type === 1) return [pt(geometry[0][0])];
  if (type === 2) return [geometry[0].map(pt)];
  return geometry.map((ring) => ring.map(pt));
};
const cleanName = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * Curates one Protomaps tile into the contract's layers. Returns
 * `{ layers: {name: [{type, geometry, tags}]} }` — the shape vt-pbf's
 * fromGeojsonVt reads. Counts are kept by the caller, from the layers as
 * written (after the zoom-14 filter, the perimeter clip and the pinned places).
 */
export function curateTile(mvt) {
  const layers = Object.fromEntries(DETAIL_LAYERS.map((name) => [name, []]));
  const add = (layer, type, geometry, tags) => {
    layers[layer].push({ type, geometry, tags });
  };

  const roads = mvt.layers.roads;
  if (roads) {
    for (let i = 0; i < roads.length; i++) {
      const feature = roads.feature(i);
      const p = feature.properties;
      const rail = railKind(p);
      if (rail) { add("rail", 2, toCoords(feature.loadGeometry(), 2), { kind: rail }); continue; }
      const kind = roadKind(p);
      if (!kind) continue;
      const name = cleanName(p.name);
      add("roads", 2, toCoords(feature.loadGeometry(), 2), name ? { kind, name } : { kind });
    }
  }
  const water = mvt.layers.water;
  if (water) {
    for (let i = 0; i < water.length; i++) {
      const feature = water.feature(i);
      const kind = String(feature.properties.kind);
      if (!WATER_KINDS.includes(kind)) continue;
      const name = cleanName(feature.properties.name);
      add("water", 3, toCoords(feature.loadGeometry(), 3), name ? { kind, name } : { kind });
    }
  }
  const waterway = mvt.layers.waterway;
  if (waterway) {
    for (let i = 0; i < waterway.length; i++) {
      const feature = waterway.feature(i);
      const kind = String(feature.properties.kind);
      if (!WATERWAY_KINDS.includes(kind)) continue;
      const name = cleanName(feature.properties.name);
      add("waterway", 2, toCoords(feature.loadGeometry(), 2), name ? { kind, name } : { kind });
    }
  }
  const landuse = mvt.layers.landuse;
  if (landuse) {
    for (let i = 0; i < landuse.length; i++) {
      const feature = landuse.feature(i);
      const kind = String(feature.properties.kind);
      if (!PARK_LANDUSE_KINDS.includes(kind)) continue;
      const name = cleanName(feature.properties.name);
      add("parks", 3, toCoords(feature.loadGeometry(), 3), name ? { kind, name } : { kind });
    }
  }
  const pois = mvt.layers.pois;
  if (pois) {
    /**
     * Protomaps emits a poi and its polygon label for the same place, and a
     * market can appear both as `marketplace` and as `attraction`: the same
     * kind and name within ~120 tile units is one place, and a market wins
     * over the landmark of the same name.
     */
    const seen = [];
    const duplicate = (key, x, y) => seen.some((s) => s.key === key && Math.abs(s.x - x) < 120 && Math.abs(s.y - y) < 120);
    const remember = (key, x, y) => seen.push({ key, x, y });
    const features = [];
    for (let i = 0; i < pois.length; i++) {
      const feature = pois.feature(i);
      // the geometry vt-pbf wants ([[x, y]]) and the plain point for the distance test
      const [[x, y]] = toCoords(feature.loadGeometry(), 1);
      features.push({ p: feature.properties, pt: [[x, y]], x, y });
    }
    const marketNames = new Set();
    // pass 1 — affordable shopping, markets first
    for (const { p, pt, x, y } of features) {
      const shop = shoppingKind(p, shopping);
      if (!shop) continue;
      const name = cleanName(p.name);
      if (!name) continue;
      const key = `shopping:${shop.kind}:${name}`;
      if (shop.kind === "market" ? marketNames.has(name) : duplicate(key, x, y)) continue;
      if (shop.kind === "market") marketNames.add(name);
      add("shopping", 1, pt, shop.brand ? { kind: shop.kind, name, brand: shop.brand } : { kind: shop.kind, name });
      remember(key, x, y);
    }
    // pass 2 — landmarks (a landmark that is a market yields to the market pin)
    for (const { p, pt, x, y } of features) {
      const landmark = landmarkClass(p);
      if (!landmark) continue;
      const name = cleanName(p.name);
      if (!name || marketNames.has(name)) continue;
      const key = `landmark:${landmark}:${name}`;
      if (duplicate(key, x, y)) continue;
      add("landmarks", 1, pt, { class: landmark, name });
      remember(key, x, y);
    }
    // pass 3 — stops
    for (const { p, pt, x, y } of features) {
      const stop = stopKind(p);
      if (!stop) continue;
      const name = cleanName(p.name);
      const key = `stop:${stop}:${name}`;
      if (stop === "station" && (!name || duplicate(key, x, y))) continue;
      add("stops", 1, pt, name ? { kind: stop, name } : { kind: stop });
      if (name) remember(key, x, y);
    }
    // pass 4 — services (Round 4, named only) and facilities (nameless dots)
    for (const { p, pt, x, y } of features) {
      const service = servicesKind(p, services);
      if (!service) continue;
      const name = cleanName(p.name);
      if (!name) continue;
      const key = `service:${service}:${name}`;
      if (duplicate(key, x, y)) continue;
      add("services", 1, pt, { kind: service, name });
      remember(key, x, y);
    }
    for (const { p, pt } of features) {
      const facility = facilitiesKind(p, CONFIG.facilities);
      if (!facility) continue;
      const name = cleanName(p.name);
      add("facilities", 1, pt, name ? { kind: facility, name } : { kind: facility });
    }
  }
  return { layers };
}

/** Converts tile coordinates to [lng, lat]. */
export const tileToLngLat = (z, x, y, [px, py]) => {
  const n = 2 ** z;
  const unit = 1 / n;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + py / 4096) * unit))) * 180) / Math.PI;
  return [(x + px / 4096) * unit * 360 - 180, lat];
};

// ---- pinned places -------------------------------------------------------------
/** Pinned places (CONTRACTS-DETAIL §2.7): markets and chains OpenStreetMap does not carry as a point are injected into their zoom-15 tiles. */
export const pinnedPlaces = (z, x, y) => {
  if (!shopping.pinned || z !== 15) return [];
  return shopping.pinned
    .map((m) => ({ ...m, tile: tileOf(m.lng, m.lat, 15) }))
    .filter((m) => m.tile[0] === x && m.tile[1] === y);
};

/**
 * Pinned services (CONTRACTS-DETAIL §2.7, Round 4): the curated government
 * service sites (Centrelink, Services Australia, Medicare service centres).
 * Office POIs do not exist in the Protomaps build at all, so curation is the
 * only path; each entry carries the source of its coordinates.
 */
export const pinnedServices = (z, x, y) => {
  if (!services.pinned || z !== 15) return [];
  return services.pinned
    .map((m) => ({ ...m, tile: tileOf(m.lng, m.lat, 15) }))
    .filter((m) => m.tile[0] === x && m.tile[1] === y);
};
const near = (f, px, py, radius = 120) => { const [fx, fy] = f.geometry[0]; return Math.abs(fx - px) < radius && Math.abs(fy - py) < radius; };

// ---- main -----------------------------------------------------------------------
const metro = JSON.parse(readFileSync(metroFile, "utf8")).features[0].geometry;
const perimeter = metroPolygons(metro);
const requested = arg("--tiles", null);
const tiles = requested
  ? requested.split(",").map((t) => t.split("/").map(Number))
  : metroTiles(detail.bboxWgs84, metro, detail.tileZooms, detail.clipGrid);
log(`${requested ? "requested" : "metropolitan"} tiles: ${tiles.length}`);

const pmtiles = new PMTiles(new FetchSource(detail.protomapsUrl));
const results = new Map();
let done = 0;
const queue = [...tiles];
const workers = Array.from({ length: detail.concurrency }, async () => {
  while (queue.length) {
    const [z, x, y] = queue.shift();
    try {
      const tile = await pmtiles.getZxy(z, x, y);
      if (tile) results.set(`${z}/${x}/${y}`, new Uint8Array(tile.data));
    } catch (error) {
      log(`fetch failed ${z}/${x}/${y}: ${error.message}`);
    }
    if (++done % 500 === 0) log(`fetched ${done}/${tiles.length}`);
  }
});
await Promise.all(workers);

rmSync(outDir, { recursive: true, force: true });
let fileCount = 0;
let totalBytes = 0;
let largest = 0;
const counts = {};
const shoppingPlaces = new Map();
const servicePlaces = new Map();
const perZoom = {};
for (const [z, x, y] of tiles) {
  const raw = results.get(`${z}/${x}/${y}`);
  const mvt = raw ? new VectorTile(new Pbf(raw)) : null;
  const { layers } = mvt ? curateTile(mvt) : { layers: Object.fromEntries(DETAIL_LAYERS.map((n) => [n, []])) };
  // a pinned place joins the tile's shopping layer and replaces the features of the same name nearby
  for (const pin of pinnedPlaces(z, x, y)) {
    const [px, py] = [(lonToX(pin.lng, z) - x) * 4096, (latToY(pin.lat, z) - y) * 4096];
    layers.shopping = layers.shopping.filter((f) => !(f.tags.name === pin.name && near(f, px, py, 1300)));
    layers.landmarks = layers.landmarks.filter((f) => !(f.tags.name === pin.name && near(f, px, py, 1300)));
    layers.shopping.push({ type: 1, geometry: [[px, py]], tags: pin.kind === "discount_chain" ? { kind: pin.kind, name: pin.name, brand: pin.name, pinned: "true" } : { kind: pin.kind, name: pin.name, pinned: "true" } });
  }
  // a pinned service (Round 4) joins the tile's services layer the same way
  for (const pin of pinnedServices(z, x, y)) {
    const [px, py] = [(lonToX(pin.lng, z) - x) * 4096, (latToY(pin.lat, z) - y) * 4096];
    layers.services = layers.services.filter((f) => !(f.tags.name === pin.name && near(f, px, py, 1300)));
    layers.services.push({ type: 1, geometry: [[px, py]], tags: { kind: pin.kind, name: pin.name, pinned: "true" } });
  }
  // the shopping and services indexes list places inside the metropolis only
  // (CONTRACTS-DETAIL §4): a fringe tile reaches up to one tile width beyond
  // the perimeter
  layers.shopping = layers.shopping?.filter((f) => pointInPolygons(tileToLngLat(z, x, y, f.geometry[0]), perimeter));
  layers.services = layers.services?.filter((f) => pointInPolygons(tileToLngLat(z, x, y, f.geometry[0]), perimeter));
  // zoom-14 tiles carry only what draws at zoom 14 (CONTRACTS-DETAIL §2.1):
  // stops that are not stations and the shopping, services and facilities
  // layers draw from zoom-15 tiles only
  if (z === 14) {
    layers.stops = layers.stops.filter((f) => f.tags.kind === "station");
    delete layers.shopping;
    delete layers.services;
    delete layers.facilities;
  }
  const kept = Object.fromEntries(Object.entries(layers).filter(([, features]) => features.length > 0));
  // every count comes from the layers as written, so the zoom-14 filter, the
  // perimeter clip and the pinned-place injection are all reflected
  for (const [name, features] of Object.entries(kept)) {
    counts[name] = (counts[name] ?? 0) + features.length;
    perZoom[`${z}:${name}`] = (perZoom[`${z}:${name}`] ?? 0) + features.length;
    for (const f of features) {
      const key = `${name}.${f.tags.kind ?? f.tags.class}`;
      counts[key] = (counts[key] ?? 0) + 1;
      perZoom[`${z}:${key}`] = (perZoom[`${z}:${key}`] ?? 0) + 1;
    }
  }
  for (const f of layers.shopping ?? []) {
    const [lng, lat] = tileToLngLat(z, x, y, f.geometry[0]);
    const key = `${f.tags.kind}|${f.tags.name}|${lng.toFixed(4)}|${lat.toFixed(4)}`;
    if (!shoppingPlaces.has(key)) shoppingPlaces.set(key, { kind: f.tags.kind, name: f.tags.name, brand: f.tags.brand ?? null, lng: +lng.toFixed(5), lat: +lat.toFixed(5), pinned: Boolean(f.tags.pinned) });
  }
  // the services index (Round 4, CONTRACTS-DETAIL §4): every named service,
  // pinned or from the tiles
  for (const f of layers.services ?? []) {
    const [lng, lat] = tileToLngLat(z, x, y, f.geometry[0]);
    const key = `${f.tags.kind}|${f.tags.name}|${lng.toFixed(4)}|${lat.toFixed(4)}`;
    if (!servicePlaces.has(key)) servicePlaces.set(key, { kind: f.tags.kind, name: f.tags.name, lng: +lng.toFixed(5), lat: +lat.toFixed(5), pinned: Boolean(f.tags.pinned) });
  }
  if (Object.keys(kept).length === 0) continue;
  const pbf = vtPbf.fromGeojsonVt(Object.fromEntries(Object.entries(kept).map(([name, features]) => [name, { features }])), { version: 2 });
  const file = path.join(outDir, String(z), String(x), `${y}.pbf`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, pbf);
  fileCount++;
  totalBytes += pbf.length;
  largest = Math.max(largest, pbf.length);
}

const pinnedNames = new Set([...shoppingPlaces.values()].filter((p) => p.pinned).map((p) => p.name));
const uniquePlaces = [...shoppingPlaces.values()].filter(
  (p) => p.pinned || !pinnedNames.has(p.name) || ![...shoppingPlaces.values()].some((q) => q.pinned && q.name === p.name && Math.abs(q.lng - p.lng) < 0.0035 && Math.abs(q.lat - p.lat) < 0.003),
);
const shoppingIds = new Set();
const uniqueShoppingId = (p) => {
  const base = `shop-${p.kind}-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${p.lng.toFixed(3)}-${p.lat.toFixed(3)}`;
  let id = base;
  for (let n = 2; shoppingIds.has(id); n++) id = `${base}-${n}`;
  shoppingIds.add(id);
  return id;
};
const places = uniquePlaces.map((p) => ({
  id: uniqueShoppingId(p),
  ...p,
}));

// the services index deduplicates like the shopping index (Round 4, §4)
const pinnedServiceNames = new Set([...servicePlaces.values()].filter((p) => p.pinned).map((p) => p.name));
const uniqueServices = [...servicePlaces.values()].filter(
  (p) => p.pinned || !pinnedServiceNames.has(p.name) || ![...servicePlaces.values()].some((q) => q.pinned && q.name === p.name && Math.abs(q.lng - p.lng) < 0.0035 && Math.abs(q.lat - p.lat) < 0.003),
);
const serviceIds = new Set();
const uniqueServiceId = (p) => {
  const base = `svc-${p.kind}-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${p.lng.toFixed(3)}-${p.lat.toFixed(3)}`;
  let id = base;
  for (let n = 2; serviceIds.has(id); n++) id = `${base}-${n}`;
  serviceIds.add(id);
  return id;
};
const serviceEntries = uniqueServices.map((p) => ({
  id: uniqueServiceId(p),
  ...p,
}));
// a fixture run bounds the source to the tiles it wrote, so the browser never asks for tiles the fixture lacks
const requestedBounds = requested
  ? tiles.reduce((b, [z, x, y]) => { const [w, s, e, n] = tileBounds(z, x, y); return [Math.min(b[0], w), Math.min(b[1], s), Math.max(b[2], e), Math.max(b[3], n)]; }, [Infinity, Infinity, -Infinity, -Infinity])
  : detail.bboxWgs84;
const metadata = {
  bounds: requestedBounds.map((v) => Number(v.toFixed(5))),
  minzoom: Math.min(...detail.tileZooms),
  maxzoom: Math.max(...detail.tileZooms),
  layers: [...DETAIL_LAYERS],
  tiles: fileCount,
  bytes: totalBytes,
  largestTileBytes: largest,
  counts: Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))),
  perZoom,
  generated: new Date().toISOString(),
  source: { ...CONFIG.sources.detail },
  fixture: Boolean(requested),
};
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "..", "detail.json"), `${JSON.stringify(metadata, null, 2)}\n`);
if (requested && !argv.includes("--index")) {
  log(`fixture run: wrote ${fileCount} tiles, ${totalBytes} bytes; shopping and services indexes skipped (pass --index to write them)`);
} else {
  writeFileSync(path.join(outDir, "..", "shopping.json"), `${JSON.stringify({ generated: metadata.generated, source: { ...CONFIG.sources.detail }, places }, null, 0)}\n`);
  log(`shopping.json: ${places.length} places`);
  writeFileSync(path.join(outDir, "..", "services.json"), `${JSON.stringify({ generated: metadata.generated, source: { ...CONFIG.sources.detail }, places: serviceEntries }, null, 0)}\n`);
  log(`services.json: ${serviceEntries.length} places`);
}
log(`tiles written: ${fileCount} of ${tiles.length} requested; total ${totalBytes} bytes; largest ${largest} bytes`);
log(`counts: ${JSON.stringify(counts)}`);
