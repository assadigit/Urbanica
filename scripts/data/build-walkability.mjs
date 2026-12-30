/**
 * Build public/data/walkability.json — the Urbanica Walkability 2026
 * index by suburb.
 *
 * Urbanica's own transparent index, modelled on the components of
 * RMIT's Australian Urban Observatory walkability measures and Plan
 * Melbourne's 800 m daily-needs idea. It is NOT Walk Score and NOT
 * Australian Urban Observatory data (both proprietary / partner-only);
 * every input below is open and every weight is in this file.
 *
 * Method in one paragraph: the score is measured where people live,
 * not at a suburb centroid. Each ABS Statistical Area Level 1 (SA1,
 * 2021 Census usual-resident population) in the metropolitan region
 * (the 31 councils plus a buffer, which also covers Gisborne's
 * published boundary-discrepancy parts in Macedon Ranges) is a
 * sample point at its polygon centroid, snapped to the pedestrian
 * street network. From each sample point a Dijkstra search over
 * OpenStreetMap pedestrian ways (motorways and rail excluded,
 * footways and paths included; a missing footpath tag is never read
 * as a missing footpath, and tagged footpaths are not scored, so
 * mapping completeness cannot inflate a suburb) measures network
 * distances to daily destinations, intersections, public-transport
 * stops and parks. Five components (daily destinations 45, street
 * connectivity 20, public transport 15, residential density 10, park
 * access 10) sum to 0-100 per SA1; a suburb's score is the
 * population-weighted mean of its SA1s. Bands are absolute and frozen
 * (80+ Exceptionally walkable, 65+ Very walkable, 50+ Walkable, 35+
 * Limited walkability, below 35 Car-reliant); they are not quintiles
 * and no suburb is hand-tuned. Suburbs whose assigned 2021 population
 * is under NOT_RATED_POPULATION are "Not rated — few residents"
 * rather than given a score built on almost nobody.
 *
 * Inputs (all open):
 * - OpenStreetMap via the Protomaps daily build (ODbL), zoom-15
 *   extract over the metropolitan bounding box plus a buffer, so
 *   destinations just outside a council still count. Roads, paths
 *   and points of interest; park polygons from the landuse layer.
 * - Vicmap Features of Interest points (CC BY 4.0): schools, child
 *   care, libraries, community venues, hospitals and community
 *   health, playgrounds — the authoritative register, supplementing
 *   OSM where its coverage is thin (a Vicmap point within 60 m of an
 *   OSM point in the same category is not double-counted).
 * - Department of Transport and Planning GTFS Schedule (CC BY 4.0):
 *   train, tram and bus stops with weekday departures per hour
 *   (07:00-19:00 on a representative school-term Wednesday chosen
 *   from the feed, recorded in the output).
 * - ABS 2021 Census G01 by SA1 (CC BY 4.0): usual-resident
 *   population for weighting and residential density. Mesh Block
 *   dwelling counts would be finer, but the ABS mesh-block service
 *   (geo.abs.gov.au) is not reachable from the build environment, so
 *   SA1 population weighting is used and disclosed.
 *
 * Limitations, also stated in the product: footpath quality, safety,
 * lighting, slope and crossing delay are not measured; OSM
 * destination coverage varies; SA1 centroids approximate where
 * residents live inside an SA1; 2021 population predates newer
 * estates. The index measures access, not safety or pleasantness.
 *
 * Run: node scripts/data/build-walkability.mjs [--use-cache] [--report]
 * Downloads cache in node_modules/.cache/urbanica-walkability/
 * (override with URBANICA_WALKABILITY_CACHE). A plain run re-fetches
 * the small Vicmap/ABS tables; the pinned Protomaps extract and the
 * GTFS archive are reused while present (delete to refresh; bump
 * PROTOMAPS_BUILD to move the OSM snapshot). --report prints the
 * calibration distribution and spot checks without writing.
 */
import { execFileSync, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { PMTiles } from "pmtiles";
import { ROOT, fetchWithRetry, log, pointInPolygons, readJson, writeJson } from "./lib/shared.mjs";

const CACHE_DIR = process.env.URBANICA_WALKABILITY_CACHE
  ? path.resolve(process.env.URBANICA_WALKABILITY_CACHE)
  : path.join(ROOT, "node_modules", ".cache", "urbanica-walkability");
const USE_CACHE = process.argv.includes("--use-cache");
const REPORT_ONLY = process.argv.includes("--report");
mkdirSync(CACHE_DIR, { recursive: true });

/** Pinned OSM snapshot (Protomaps daily build date, YYYYMMDD). */
const PROTOMAPS_BUILD = "20261229";
const PROTOMAPS_URL = `https://build.protomaps.com/${PROTOMAPS_BUILD}.pmtiles`;
const PMTILES_CLI_URL =
  "https://github.com/protomaps/go-pmtiles/releases/download/v1.31.2/go-pmtiles_1.31.2_Linux_x86_64.tar.gz";
const GTFS_URL =
  "https://opendata.transport.vic.gov.au/dataset/3f4e292e-7f8a-4ffe-831f-1953be0fe448/resource/8af7737c-5c9e-4022-aa98-911aa04370a7/download/gtfs.zip";
const FOI_SERVICE =
  "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Features_of_Interest/FeatureServer/1";
const SA1_SERVICE =
  "https://services-ap1.arcgis.com/ypkPEy1AmwPKGNNv/ArcGIS/rest/services/ABS_2021_Census_G01_SA1/FeatureServer/0";

/** Component weights, of 100. Frozen for version 1 of the index. */
export const WEIGHTS = { destinations: 45, connectivity: 20, transport: 15, density: 10, park: 10 };

/** Absolute grade bands on the rounded 0-100 score. Frozen; not quintiles. */
export const BANDS = [
  { min: 80, grade: "Exceptionally walkable" },
  { min: 65, grade: "Very walkable" },
  { min: 50, grade: "Walkable" },
  { min: 35, grade: "Limited walkability" },
  { min: 0, grade: "Car-reliant" },
];
export const gradeForScore = (score) => BANDS.find((band) => score >= band.min).grade;
/** Stars track the score: nearest half of score/20, clamped 0.5-5. */
export const starsForScore = (score) =>
  Math.min(5, Math.max(0.5, Math.round((score / 20) * 2) / 2));

/** Below this assigned 2021 population a suburb is not rated. */
export const NOT_RATED_POPULATION = 100;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const round1 = (v) => Math.round(v * 10) / 10;

/**
 * Daily-destination categories and their weight inside the 45-point
 * destinations component (weights sum to 6.0). OSM kinds are the
 * Protomaps `pois.kind` values (OSM amenity/shop/leisure values).
 */
export const CATEGORIES = {
  food: {
    weight: 1.0,
    label: "Supermarket and food shops",
    osm: ["supermarket", "grocery", "convenience", "greengrocer", "marketplace", "market",
      "bakery", "butcher", "deli", "farm", "health_food", "food", "coffee", "confectionery"],
  },
  cafe: {
    weight: 0.8,
    label: "Cafes and restaurants",
    osm: ["cafe", "restaurant", "fast_food", "pub", "bar", "ice_cream", "food_court", "biergarten"],
  },
  health: {
    weight: 0.9,
    label: "Pharmacy and health",
    osm: ["pharmacy", "chemist", "doctors", "clinic", "dentist", "hospital", "optician",
      "physiotherapist", "psychotherapist"],
  },
  school: {
    weight: 0.9,
    label: "School and childcare",
    osm: ["school", "kindergarten", "college", "university"],
  },
  park: { weight: 0.8, label: "Park", osm: ["park", "playground", "garden", "nature_reserve"] },
  community: {
    weight: 0.7,
    label: "Library and community",
    osm: ["library", "community_centre", "townhall"],
  },
  retail: {
    weight: 0.9,
    label: "Shops and services",
    osm: ["clothes", "books", "hairdresser", "bank", "post_office", "variety_store",
      "department_store", "mall", "second_hand", "charity", "doityourself", "hardware",
      "houseware", "florist", "newsagent", "stationery", "beauty", "laundry", "dry_cleaning",
      "estate_agent", "travel_agency", "electronics", "mobile_phone", "sports", "toys", "gift",
      "jewelry", "shoes", "cosmetics", "alcohol", "retail", "bicycle", "furniture",
      "garden_centre", "pet", "copyshop", "shoe_repair", "tailor", "massage", "fitness_centre",
      "sports_centre", "cinema", "theatre"],
  },
};
const CATEGORY_OF_OSM = new Map();
for (const [category, def] of Object.entries(CATEGORIES))
  for (const kind of def.osm) CATEGORY_OF_OSM.set(kind, category);
const CATEGORY_NAMES = Object.keys(CATEGORIES);

/** Vicmap FOI (feature_type, feature_subtype) -> category. */
const FOI_CATEGORIES = new Map([
  ["education centre|primary school", "school"],
  ["education centre|secondary school", "school"],
  ["education centre|primary/secondary school", "school"],
  ["education centre|special school", "school"],
  ["care facility|child care", "school"],
  ["hospital|general hospital", "health"],
  ["hospital|day procedure centre", "health"],
  ["hospital|bush nursing hospital", "health"],
  ["health facility|community health centre", "health"],
  ["health facility|maternal/child health centre", "health"],
  ["cultural centre|library", "community"],
  ["community venue|community centre", "community"],
  ["community venue|hall", "community"],
  ["community venue|neighbourhood house", "community"],
  ["community venue|senior citizens", "community"],
  ["recreational resource|playground", "park"],
]);

/**
 * Pedestrian ways from the Protomaps roads layer, as edge classes:
 * 0 street, 1 path, 2 service (laneways and driveways: walkable, but
 * they do not make an intersection or a block). Motorways (kind
 * highway), rail and every *_link ramp are excluded; trunk and
 * primary arterials stay in because Melbourne arterials carry
 * footpaths. Tagged footpaths are network, never a score input.
 */
function roadClass(kind, detail) {
  if (!detail || detail.endsWith("_link")) return -1;
  if (kind === "major_road") return 0;
  if (kind === "minor_road") {
    if (detail === "service") return 2;
    if (detail === "parking_aisle") return -1;
    return 0;
  }
  if (kind === "path") return 1;
  if (kind === "other" && detail === "living_street") return 0;
  return -1;
}

// ---- geography helpers -------------------------------------------------------
// Local equirectangular metres about the metropolitan centre; the same
// projection the transit build uses. Distances are network lengths, so
// a consistent local scale is what matters.
const LAT0 = -37.95;
const KX = (Math.PI / 180) * 6371008.8 * Math.cos((LAT0 * Math.PI) / 180);
const KY = (Math.PI / 180) * 6371008.8;
const toM = (lng, lat) => [lng * KX, lat * KY];

/** Polygon area in m² (local projection; holes subtracted). */
export function polygonAreaM2(geometry) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let total = 0;
  for (const polygon of polygons) {
    polygon.forEach((ring, index) => {
      let sum = 0;
      for (let i = 0; i < ring.length - 1; i++) {
        const [x1, y1] = toM(ring[i][0], ring[i][1]);
        const [x2, y2] = toM(ring[i + 1][0], ring[i + 1][1]);
        sum += x1 * y2 - x2 * y1;
      }
      total += (index === 0 ? 1 : -1) * (Math.abs(sum) / 2);
    });
  }
  return total;
}

/**
 * Area share of an SA1 belonging to a sliver suburb wholly inside
 * it. The sampled area split (12x12 over the SA1 bbox) cannot see a
 * suburb of a hectare or two inside a rural SA1 of many km² — the
 * grid steps over it and assigns exactly nobody (Gisborne's
 * published polygon is 1.06 ha inside a 16.77 km² SA1 of 435
 * people, a true share of about 0.3 residents). The exact area
 * ratio is the same area-share method without the sampling error;
 * it never rates such a suburb, it just stops claiming a measured
 * zero where the source assigns a fraction of a person.
 */
export const SLIVER_SUBURB_MAX_M2 = 50_000;
export function sliverShare(suburbAreaM2, sa1AreaSqKm) {
  if (!(suburbAreaM2 > 0) || !(sa1AreaSqKm > 0)) return 0;
  return Math.min(1, suburbAreaM2 / (sa1AreaSqKm * 1e6));
}

const metro = readJson("public/data/metro-boundary.geojson");
const metroBbox = (() => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => {
    if (typeof c[0] === "number") {
      b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]);
      b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]);
    } else for (const x of c) walk(x);
  };
  walk(metro.features[0].geometry.coordinates);
  return b;
})();
/** Extract/query region: the metropolis plus ~3.5 km, so destinations
 *  and stops just outside a council still count for edge suburbs. */
const REGION = [metroBbox[0] - 0.04, metroBbox[1] - 0.035, metroBbox[2] + 0.04, metroBbox[3] + 0.035];

async function cachedJson(name, fetcher) {
  const file = path.join(CACHE_DIR, name);
  if (USE_CACHE && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const data = await fetcher();
  writeFileSync(file, JSON.stringify(data));
  return data;
}

/** Paginated ArcGIS query returning GeoJSON features. */
async function arcgisFeatures(service, params) {
  const features = [];
  let offset = 0;
  for (;;) {
    const query = new URLSearchParams({
      ...params,
      f: "geojson",
      resultOffset: String(offset),
      resultRecordCount: "2000",
      orderByFields: "OBJECTID",
    });
    const res = await fetchWithRetry(`${service}/query?${query}`, { tries: 4, waitMs: 8000 });
    if (!res.ok) throw new Error(`${service} query failed: HTTP ${res.status}`);
    const page = await res.json();
    if (page.error) throw new Error(`${service} query error: ${JSON.stringify(page.error)}`);
    features.push(...page.features);
    if (!page.properties?.exceededTransferLimit && page.features.length < 2000) break;
    offset += page.features.length;
    if (page.features.length === 0) break;
  }
  return features;
}

// ---- OpenStreetMap extract ---------------------------------------------------
async function ensureExtract() {
  const extract = path.join(CACHE_DIR, `metro-z15-${PROTOMAPS_BUILD}.pmtiles`);
  if (existsSync(extract)) return extract;
  let cli = process.env.URBANICA_PMTILES_CLI;
  if (!cli || !existsSync(cli)) {
    cli = path.join(CACHE_DIR, "pmtiles");
    if (!existsSync(cli)) {
      log(`downloading go-pmtiles from ${PMTILES_CLI_URL}`);
      const tar = path.join(CACHE_DIR, "go-pmtiles.tar.gz");
      const res = await fetchWithRetry(PMTILES_CLI_URL, { tries: 3, waitMs: 15000 });
      writeFileSync(tar, Buffer.from(await res.arrayBuffer()));
      execFileSync("tar", ["-xzf", tar, "-C", CACHE_DIR]);
    }
  }
  const regionFile = path.join(CACHE_DIR, "region.geojson");
  writeFileSync(regionFile, JSON.stringify({
    type: "FeatureCollection",
    features: [{
      type: "Feature", properties: {},
      geometry: { type: "Polygon", coordinates: [[
        [REGION[0], REGION[1]], [REGION[2], REGION[1]], [REGION[2], REGION[3]],
        [REGION[0], REGION[3]], [REGION[0], REGION[1]],
      ]] },
    }],
  }));
  log(`extracting ${PROTOMAPS_URL} (zoom 15, metropolitan bbox + buffer)`);
  execFileSync(cli, ["extract", PROTOMAPS_URL, extract, `--region=${regionFile}`,
    "--minzoom=15", "--maxzoom=15", "--download-threads=16"], { stdio: "inherit" });
  return extract;
}

const Z = 15;
const EXTENT = 4096;
const lonToTileX = (lon) => Math.floor(((lon + 180) / 360) * 2 ** Z);
const latToTileY = (lat) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z);
};
/** Global tile-grid coordinate -> [lng, lat]. */
function gridToLngLat(gx, gy) {
  const n = 2 ** Z * EXTENT;
  const lng = (gx / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * gy) / n))) * 180) / Math.PI;
  return [lng, lat];
}

/**
 * Scan every zoom-15 tile in the region once: pedestrian road segments
 * (as global tile-grid vertex pairs, so the same OSM node is the same
 * vertex in every tile), destination points and park access points.
 * Features repeat across tile buffers; segments and points are
 * de-duplicated downstream / by quantised coordinate.
 */
async function scanTiles(extractPath) {
  const buf = readFileSync(extractPath);
  const source = {
    getKey: () => extractPath,
    getBytes: async (offset, length) => ({
      data: buf.buffer.slice(buf.byteOffset + offset, buf.byteOffset + offset + length),
    }),
  };
  const pm = new PMTiles(source);
  const nodeIds = new Map(); // "gx,gy" -> id
  const nodeXY = []; // metres, flat [x0,y0,x1,y1,...]
  const nodeId = (gx, gy) => {
    const key = `${gx},${gy}`;
    let id = nodeIds.get(key);
    if (id === undefined) {
      id = nodeIds.size;
      nodeIds.set(key, id);
      const [lng, lat] = gridToLngLat(gx, gy);
      const [x, y] = toM(lng, lat);
      nodeXY.push(x, y);
    }
    return id;
  };
  const segU = [];
  const segV = [];
  const segClass = [];
  const segGrade = []; // 1 = bridge or tunnel (never conflated across)
  const pois = []; // {category, x, y} metres
  const poiSeen = new Set();
  const parkPoints = []; // [x, y] metres, park boundary access points
  const parkSeen = new Set();
  const addPoi = (category, lng, lat) => {
    const key = `${category}|${Math.round(lng * 1e5)},${Math.round(lat * 1e5)}`;
    if (poiSeen.has(key)) return;
    poiSeen.add(key);
    const [x, y] = toM(lng, lat);
    pois.push({ category, x, y });
  };
  const addParkPoint = (x, y) => {
    // Access points every ~30 m along park boundaries are plenty.
    const key = `${Math.round(x / 30)},${Math.round(y / 30)}`;
    if (parkSeen.has(key)) return;
    parkSeen.add(key);
    parkPoints.push([x, y]);
  };

  const x0 = lonToTileX(REGION[0]);
  const x1 = lonToTileX(REGION[2]);
  const y0 = latToTileY(REGION[3]);
  const y1 = latToTileY(REGION[1]);
  let tiles = 0;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const tile = await pm.getZxy(Z, tx, ty);
      if (!tile) continue;
      tiles++;
      const vt = new VectorTile(new Pbf(tile.data));
      const roads = vt.layers.roads;
      if (roads) {
        for (let i = 0; i < roads.length; i++) {
          const feature = roads.feature(i);
          const cls = roadClass(feature.properties.kind, feature.properties.kind_detail);
          if (cls < 0 || feature.type !== 2) continue;
          const access = feature.properties.access;
          if (access === "private" || access === "no") continue;
          const grade = feature.properties.is_bridge || feature.properties.is_tunnel ? 1 : 0;
          for (const line of feature.loadGeometry()) {
            let prev = -1;
            for (const point of line) {
              const id = nodeId(tx * EXTENT + point.x, ty * EXTENT + point.y);
              if (prev >= 0 && prev !== id) {
                segU.push(prev); segV.push(id); segClass.push(cls); segGrade.push(grade);
              }
              prev = id;
            }
          }
        }
      }
      const poiLayer = vt.layers.pois;
      if (poiLayer) {
        for (let i = 0; i < poiLayer.length; i++) {
          const feature = poiLayer.feature(i);
          const category = CATEGORY_OF_OSM.get(feature.properties.kind);
          if (!category || feature.type !== 1) continue;
          const point = feature.loadGeometry()[0]?.[0];
          if (!point) continue;
          const [lng, lat] = gridToLngLat(tx * EXTENT + point.x, ty * EXTENT + point.y);
          addPoi(category, lng, lat);
        }
      }
      const landuse = vt.layers.landuse;
      if (landuse) {
        for (let i = 0; i < landuse.length; i++) {
          const feature = landuse.feature(i);
          const kind = feature.properties.kind;
          if (feature.type !== 3) continue;
          if (kind !== "park" && kind !== "garden" && kind !== "playground" && kind !== "nature_reserve") continue;
          for (const ring of feature.loadGeometry()) {
            let lastX = Infinity;
            let lastY = Infinity;
            for (const point of ring) {
              const [lng, lat] = gridToLngLat(tx * EXTENT + point.x, ty * EXTENT + point.y);
              const [x, y] = toM(lng, lat);
              if (Math.hypot(x - lastX, y - lastY) < 25) continue;
              lastX = x; lastY = y;
              addParkPoint(x, y);
            }
          }
        }
      }
    }
  }
  log(`tiles ${tiles}, raw segments ${segU.length}, nodes ${nodeIds.size}, ` +
    `OSM destinations ${pois.length}, park access points ${parkPoints.length}`);
  return { nodeXY: Float64Array.from(nodeXY), segU, segV, segClass, segGrade, pois, parkPoints };
}

/**
 * De-duplicate segments, repair tile topology, build CSR adjacency.
 *
 * The repair matters: vector-tile simplification drops a junction
 * vertex from a straight through-road (it is collinear), so a side
 * street's endpoint floats on the through-road's geometry without
 * sharing a vertex, and two straight streets crossing at grade may
 * share no vertex at all. Without repair the graph is mostly
 * disconnected stubs and every network distance is a detour. Two
 * conflation passes reconnect what the geometry already says:
 *  - a low-degree vertex lying within 6 m of another way's interior
 *    (a T-junction) gains connector edges to that way's endpoints,
 *    priced via the projection point;
 *  - two ways crossing interior-to-interior gain connector edges
 *    between their endpoints, priced via the crossing point.
 * Bridges and tunnels never conflate across (a footbridge over a road
 * is not a junction with it), and connectors are class 1 (path), so
 * they add no street length.
 */
function buildGraph({ nodeXY, segU, segV, segClass, segGrade }) {
  const nodeCount = nodeXY.length / 2;
  const order = segU.map((_, i) => i);
  const lo = (i) => Math.min(segU[i], segV[i]);
  const hi = (i) => Math.max(segU[i], segV[i]);
  order.sort((a, b) => lo(a) - lo(b) || hi(a) - hi(b) || segClass[a] - segClass[b]);
  const edgeU = [];
  const edgeV = [];
  const edgeClass = [];
  const edgeLen = [];
  const edgeGrade = [];
  let prevLo = -1;
  let prevHi = -1;
  for (const i of order) {
    if (lo(i) === prevLo && hi(i) === prevHi) continue; // same segment, other tile/class
    prevLo = lo(i); prevHi = hi(i);
    const u = segU[i];
    const v = segV[i];
    const len = Math.hypot(nodeXY[2 * u] - nodeXY[2 * v], nodeXY[2 * u + 1] - nodeXY[2 * v + 1]);
    if (len < 0.5) continue;
    edgeU.push(u); edgeV.push(v); edgeClass.push(segClass[i]); edgeLen.push(len);
    edgeGrade.push(segGrade[i]);
  }
  const baseEdges = edgeU.length;
  const degree0 = new Int32Array(nodeCount);
  for (let e = 0; e < baseEdges; e++) { degree0[edgeU[e]]++; degree0[edgeV[e]]++; }
  const nodeGrade = new Uint8Array(nodeCount);
  for (let e = 0; e < baseEdges; e++)
    if (edgeGrade[e]) { nodeGrade[edgeU[e]] = 1; nodeGrade[edgeV[e]] = 1; }

  // Edge index on a 50 m grid, sampled along each segment.
  const CELL = 50;
  const cells = new Map();
  const cellKey = (cx, cy) => cx * 100000 + cy;
  for (let e = 0; e < baseEdges; e++) {
    const u = edgeU[e];
    const v = edgeV[e];
    const x1 = nodeXY[2 * u];
    const y1 = nodeXY[2 * u + 1];
    const x2 = nodeXY[2 * v];
    const y2 = nodeXY[2 * v + 1];
    const steps = Math.max(1, Math.ceil(edgeLen[e] / 25));
    let lastKey = -1;
    for (let s = 0; s <= steps; s++) {
      const key = cellKey(
        Math.floor((x1 + ((x2 - x1) * s) / steps) / CELL),
        Math.floor((y1 + ((y2 - y1) * s) / steps) / CELL));
      if (key === lastKey) continue;
      lastKey = key;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(e);
    }
  }
  // Conflation inserts real junction nodes: the target way is split
  // at the projection/crossing point, so degrees and intersections
  // are the street network's own, not connector artefacts.
  const coords = Array.from(nodeXY);
  const splits = new Map(); // base edge -> [{t, node}]
  const connectors = []; // [u, v, len] T-junction stubs
  const addSplit = (e, t, x, y) => {
    const node = coords.length / 2;
    coords.push(x, y);
    if (!splits.has(e)) splits.set(e, []);
    splits.get(e).push({ t, node });
    return node;
  };

  // Pass 1: T-junctions — a vertex on another way's interior.
  let tJunctions = 0;
  const seenEdge = new Int32Array(baseEdges);
  let stamp = 0;
  for (let n = 0; n < nodeCount; n++) {
    if (degree0[n] === 0 || degree0[n] > 2 || nodeGrade[n]) continue;
    const x = nodeXY[2 * n];
    const y = nodeXY[2 * n + 1];
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    stamp++;
    let best = null;
    let bestDist = 6;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = cells.get(cellKey(cx + dx, cy + dy));
        if (!list) continue;
        for (const e of list) {
          if (seenEdge[e] === stamp || edgeGrade[e]) continue;
          seenEdge[e] = stamp;
          const u = edgeU[e];
          const v = edgeV[e];
          if (u === n || v === n) continue;
          const x1 = nodeXY[2 * u];
          const y1 = nodeXY[2 * u + 1];
          const x2 = nodeXY[2 * v];
          const y2 = nodeXY[2 * v + 1];
          const lenSq = (x2 - x1) ** 2 + (y2 - y1) ** 2;
          if (lenSq === 0) continue;
          const t = ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / lenSq;
          if (t < 0.02 || t > 0.98) continue;
          const dist = Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1)));
          if (dist < bestDist) { bestDist = dist; best = { e, t, x1, y1, x2, y2 }; }
        }
      }
    }
    if (best) {
      tJunctions++;
      const px = best.x1 + best.t * (best.x2 - best.x1);
      const py = best.y1 + best.t * (best.y2 - best.y1);
      const node = addSplit(best.e, best.t, px, py);
      connectors.push([n, node, Math.max(bestDist, 0.5)]);
    }
  }

  // Pass 2: at-grade crossings with no shared vertex.
  let crossings = 0;
  const pairStamp = new Int32Array(baseEdges);
  for (let e = 0; e < baseEdges; e++) {
    if (edgeGrade[e] || edgeClass[e] === 2 || edgeLen[e] < 8) continue;
    const u1 = edgeU[e];
    const v1 = edgeV[e];
    const x1 = nodeXY[2 * u1];
    const y1 = nodeXY[2 * u1 + 1];
    const x2 = nodeXY[2 * v1];
    const y2 = nodeXY[2 * v1 + 1];
    const steps = Math.max(1, Math.ceil(edgeLen[e] / 25));
    stamp++;
    for (let s = 0; s <= steps; s++) {
      const key = cellKey(
        Math.floor((x1 + ((x2 - x1) * s) / steps) / CELL),
        Math.floor((y1 + ((y2 - y1) * s) / steps) / CELL));
      const list = cells.get(key);
      if (!list) continue;
      for (const f of list) {
        if (f <= e || pairStamp[f] === stamp || edgeGrade[f] || edgeClass[f] === 2) continue;
        pairStamp[f] = stamp;
        const u2 = edgeU[f];
        const v2 = edgeV[f];
        if (u2 === u1 || u2 === v1 || v2 === u1 || v2 === v1) continue;
        const x3 = nodeXY[2 * u2];
        const y3 = nodeXY[2 * u2 + 1];
        const x4 = nodeXY[2 * v2];
        const y4 = nodeXY[2 * v2 + 1];
        const denom = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
        if (denom === 0) continue;
        const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / denom;
        const w = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / denom;
        if (t < 0.02 || t > 0.98 || w < 0.02 || w > 0.98) continue;
        crossings++;
        const px = x1 + t * (x2 - x1);
        const py = y1 + t * (y2 - y1);
        const node = addSplit(e, t, px, py);
        if (!splits.has(f)) splits.set(f, []);
        splits.get(f).push({ t: w, node });
      }
    }
  }
  log(`conflation: ${tJunctions} T-junctions, ${crossings} crossings reconnected`);

  // Rebuild the edge list with split ways and T-junction stubs.
  const finalU = [];
  const finalV = [];
  const finalClass = [];
  const finalLen = [];
  for (let e = 0; e < baseEdges; e++) {
    const points = [{ t: 0, node: edgeU[e] },
      ...(splits.get(e) ?? []).sort((a, b) => a.t - b.t),
      { t: 1, node: edgeV[e] }];
    for (let i = 0; i < points.length - 1; i++) {
      const len = (points[i + 1].t - points[i].t) * edgeLen[e];
      if (len < 0.1 || points[i].node === points[i + 1].node) continue;
      finalU.push(points[i].node);
      finalV.push(points[i + 1].node);
      finalClass.push(edgeClass[e]);
      finalLen.push(len);
    }
  }
  for (const [u, v, len] of connectors) {
    finalU.push(u); finalV.push(v); finalClass.push(1); finalLen.push(len);
  }
  const totalNodes = coords.length / 2;
  const edgeCount = finalU.length;
  const degree = new Int32Array(totalNodes);
  for (let e = 0; e < edgeCount; e++) { degree[finalU[e]]++; degree[finalV[e]]++; }
  const adjStart = new Int32Array(totalNodes + 1);
  for (let n = 0; n < totalNodes; n++) adjStart[n + 1] = adjStart[n] + degree[n];
  const adjEdge = new Int32Array(adjStart[totalNodes]);
  const cursor = Int32Array.from(adjStart.subarray(0, totalNodes));
  for (let e = 0; e < edgeCount; e++) {
    adjEdge[cursor[finalU[e]]++] = e;
    adjEdge[cursor[finalV[e]]++] = e;
  }
  // An intersection: 3+ streets meeting (a T-junction or crossroads
  // of streets). Driveways, laneways and footpath stubs meeting a
  // street do not count — they are everywhere in new estates and
  // would saturate the measure; paths still shorten every network
  // distance the index measures.
  const isIntersection = new Uint8Array(totalNodes);
  for (let n = 0; n < totalNodes; n++) {
    if (degree[n] < 3) continue;
    let streets = 0;
    for (let k = adjStart[n]; k < adjStart[n + 1]; k++)
      if (finalClass[adjEdge[k]] === 0) streets++;
    if (streets >= 3) isIntersection[n] = 1;
  }
  log(`graph: ${totalNodes} nodes, ${edgeCount} edges, ` +
    `${isIntersection.reduce((s, v) => s + v, 0)} intersections`);
  return {
    nodeXY: Float64Array.from(coords), nodeCount: totalNodes, edgeCount,
    edgeU: Int32Array.from(finalU), edgeV: Int32Array.from(finalV),
    edgeClass: Uint8Array.from(finalClass), edgeLen: Float64Array.from(finalLen),
    adjStart, adjEdge, isIntersection,
  };
}

/**
 * Snap points to the nearest network edge. Edges are indexed in a
 * 250 m grid (sampled along their length); a query expands ring by
 * ring. Returns {edge, du, dv} — distance from the point to each
 * endpoint via the snap point — or null beyond maxDist.
 */
function makeSnapper(graph) {
  const CELL = 250;
  const cells = new Map();
  const cellKey = (cx, cy) => `${cx},${cy}`;
  for (let e = 0; e < graph.edgeCount; e++) {
    const u = graph.edgeU[e];
    const v = graph.edgeV[e];
    const x1 = graph.nodeXY[2 * u];
    const y1 = graph.nodeXY[2 * u + 1];
    const x2 = graph.nodeXY[2 * v];
    const y2 = graph.nodeXY[2 * v + 1];
    const steps = Math.max(1, Math.ceil(graph.edgeLen[e] / 125));
    let lastKey = "";
    for (let s = 0; s <= steps; s++) {
      const x = x1 + ((x2 - x1) * s) / steps;
      const y = y1 + ((y2 - y1) * s) / steps;
      const key = cellKey(Math.floor(x / CELL), Math.floor(y / CELL));
      if (key === lastKey) continue;
      lastKey = key;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(e);
    }
  }
  return (x, y, maxDist) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    const maxRing = Math.ceil(maxDist / CELL) + 1;
    let best = null;
    let bestDist = maxDist;
    const seen = new Set();
    for (let ring = 0; ring <= maxRing; ring++) {
      if (best && ring * CELL > bestDist + CELL) break;
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const list = cells.get(cellKey(cx + dx, cy + dy));
          if (!list) continue;
          for (const e of list) {
            if (seen.has(e)) continue;
            seen.add(e);
            const u = graph.edgeU[e];
            const v = graph.edgeV[e];
            const x1 = graph.nodeXY[2 * u];
            const y1 = graph.nodeXY[2 * u + 1];
            const x2 = graph.nodeXY[2 * v];
            const y2 = graph.nodeXY[2 * v + 1];
            const lenSq = (x2 - x1) ** 2 + (y2 - y1) ** 2;
            const t = lenSq === 0 ? 0 : clamp01(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / lenSq);
            const px = x1 + t * (x2 - x1);
            const py = y1 + t * (y2 - y1);
            const dist = Math.hypot(x - px, y - py);
            if (dist < bestDist) {
              bestDist = dist;
              const along = t * graph.edgeLen[e];
              best = { edge: e, du: dist + along, dv: dist + (graph.edgeLen[e] - along) };
            }
          }
        }
      }
    }
    return best;
  };
}

// ---- Vicmap Features of Interest ---------------------------------------------
async function fetchFoi() {
  const types = [...new Set([...FOI_CATEGORIES.keys()].map((k) => k.split("|")[0]))];
  const features = await arcgisFeatures(FOI_SERVICE, {
    where: `feature_type IN (${types.map((t) => `'${t}'`).join(",")})`,
    geometry: REGION.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "feature_type,feature_subtype,name",
    outSR: "4326",
    geometryPrecision: "6",
  });
  const points = [];
  for (const feature of features) {
    const category = FOI_CATEGORIES.get(
      `${feature.properties.feature_type}|${feature.properties.feature_subtype}`);
    if (!category || feature.geometry?.type !== "Point") continue;
    const [x, y] = toM(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
    points.push({ category, x, y });
  }
  log(`Vicmap FOI destinations: ${points.length} of ${features.length} fetched`);
  return { points, retrieved: new Date().toISOString() };
}

// ---- ABS SA1 population --------------------------------------------------------
function polygonCentroid(geometry) {
  // Area-weighted centroid of the largest outer ring.
  const rings = geometry.type === "Polygon"
    ? [geometry.coordinates[0]]
    : geometry.coordinates.map((p) => p[0]);
  let best = null;
  let bestArea = -1;
  for (const ring of rings) {
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x, y] = ring[i];
      const [x2, y2] = ring[i + 1];
      const f = x * y2 - x2 * y;
      a += f; cx += (x + x2) * f; cy += (y + y2) * f;
    }
    if (Math.abs(a) > bestArea) {
      bestArea = Math.abs(a);
      best = a === 0 ? ring[0] : [cx / (3 * a), cy / (3 * a)];
    }
  }
  return best;
}

async function fetchSa1() {
  const features = await arcgisFeatures(SA1_SERVICE, {
    where: "1=1",
    geometry: REGION.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "sa1_code_2021,tot_p_p,area_albers_sqkm",
    outSR: "4326",
    geometryPrecision: "5",
    maxAllowableOffset: "0.0002",
  });
  const sa1s = [];
  for (const feature of features) {
    if (!feature.geometry) continue;
    const centroid = polygonCentroid(feature.geometry);
    if (!centroid) continue;
    sa1s.push({
      code: feature.properties.sa1_code_2021,
      population: feature.properties.tot_p_p ?? 0,
      areaSqKm: feature.properties.area_albers_sqkm ?? 0,
      lng: centroid[0],
      lat: centroid[1],
      geometry: feature.geometry,
    });
  }
  log(`SA1 sample points: ${sa1s.length}`);
  return { sa1s, retrieved: new Date().toISOString() };
}

// ---- GTFS stops and frequency --------------------------------------------------
/** Minimal CSV row split (GTFS quotes fields; no embedded newlines in the tables read). */
function csvRows(text) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l !== "");
  const header = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    return Object.fromEntries(header.map((h, i) => [h, values[i] ?? ""]));
  });
}
function splitCsvLine(line) {
  const out = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(field); field = ""; }
    else field += ch;
  }
  out.push(field);
  return out;
}

const GTFS_FEEDS = [
  { folder: "1", mode: "train", routeTypes: [2, 400] },
  { folder: "2", mode: "train", routeTypes: [2, 400] },
  { folder: "3", mode: "tram", routeTypes: [0] },
  { folder: "4", mode: "bus", routeTypes: [3] },
];

async function ensureGtfs() {
  const zip = path.join(CACHE_DIR, "gtfs.zip");
  if (!existsSync(zip)) {
    log(`downloading GTFS Schedule from ${GTFS_URL}`);
    const res = await fetchWithRetry(GTFS_URL, { tries: 3, waitMs: 30000 });
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  }
  const feedDir = path.join(CACHE_DIR, "gtfs-feed");
  const tables = ["routes.txt", "trips.txt", "stops.txt", "calendar.txt", "calendar_dates.txt"];
  const ready = GTFS_FEEDS.every((f) => existsSync(path.join(feedDir, f.folder, "stops.txt")));
  if (!ready) {
    mkdirSync(feedDir, { recursive: true });
    execFileSync("unzip", ["-q", "-o", zip, "-d", feedDir]);
    for (const feed of GTFS_FEEDS) {
      const inner = path.join(feedDir, feed.folder, "google_transit.zip");
      if (!existsSync(inner)) throw new Error(`GTFS feed ${feed.folder} missing from the archive`);
      execFileSync("unzip", ["-q", "-o", inner, ...tables, "-d", path.join(feedDir, feed.folder)]);
    }
  }
  return { zip, feedDir, downloaded: statSync(zip).mtime.toISOString() };
}

/** Service ids active on a YYYYMMDD date, from calendar + calendar_dates. */
function activeServices(calendar, calendarDates, yyyymmdd) {
  const date = new Date(Date.UTC(
    Number(yyyymmdd.slice(0, 4)), Number(yyyymmdd.slice(4, 6)) - 1, Number(yyyymmdd.slice(6, 8))));
  const dayField = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][date.getUTCDay()];
  const active = new Set();
  for (const row of calendar) {
    if (row[dayField] === "1" && row.start_date <= yyyymmdd && yyyymmdd <= row.end_date)
      active.add(row.service_id);
  }
  for (const row of calendarDates) {
    if (row.date !== yyyymmdd) continue;
    if (row.exception_type === "1") active.add(row.service_id);
    else if (row.exception_type === "2") active.delete(row.service_id);
  }
  return active;
}

/**
 * Stops with weekday departures per hour (07:00-19:00). The
 * representative day is the school-term Wednesday (February-March)
 * with the most active trips across the four feeds, so a summer
 * holiday timetable never understates frequency; the chosen date is
 * recorded in the output. Rail-replacement and coach routes are out.
 */
async function gtfsStops() {
  const { feedDir, downloaded } = await ensureGtfs();
  const feeds = GTFS_FEEDS.map((feed) => {
    const dir = path.join(feedDir, feed.folder);
    const read = (name) => csvRows(readFileSync(path.join(dir, name), "utf8"));
    return { ...feed, dir, routes: read("routes.txt"), trips: read("trips.txt"),
      stops: read("stops.txt"), calendar: read("calendar.txt"),
      calendarDates: read("calendar_dates.txt") };
  });
  // Pick the representative Wednesday.
  let bestDay = null;
  let bestTrips = -1;
  const now = new Date();
  for (let year = now.getUTCFullYear() - 1; year <= now.getUTCFullYear() + 1; year++) {
    for (let month = 1; month <= 2; month++) { // February, March (0-based)
      for (let day = 1; day <= 31; day++) {
        const date = new Date(Date.UTC(year, month, day));
        if (date.getUTCMonth() !== month || date.getUTCDay() !== 3) continue;
        const yyyymmdd = `${year}${String(month + 1).padStart(2, "0")}${String(day).padStart(2, "0")}`;
        let trips = 0;
        for (const feed of feeds) {
          const active = activeServices(feed.calendar, feed.calendarDates, yyyymmdd);
          for (const trip of feed.trips) if (active.has(trip.service_id)) trips++;
        }
        if (trips > bestTrips) { bestTrips = trips; bestDay = yyyymmdd; }
      }
    }
  }
  if (!bestDay || bestTrips === 0) throw new Error("no active Wednesday services in the GTFS feed");
  log(`GTFS representative Wednesday ${bestDay} (${bestTrips} active trips)`);

  const stops = [];
  for (const feed of feeds) {
    const routeOk = new Map();
    for (const route of feed.routes) {
      const name = `${route.route_short_name ?? ""} ${route.route_long_name ?? ""}`;
      routeOk.set(route.route_id,
        feed.routeTypes.includes(Number(route.route_type)) &&
        !/replacement|replace|rail bus|coach/i.test(name));
    }
    const active = activeServices(feed.calendar, feed.calendarDates, bestDay);
    const tripOk = new Set();
    for (const trip of feed.trips)
      if (active.has(trip.service_id) && routeOk.get(trip.route_id)) tripOk.add(trip.trip_id);
    const departures = new Map();
    // stop_times is the big table (hundreds of MB uncompressed): stream it.
    const inner = path.join(feed.dir, "google_transit.zip");
    const child = spawn("unzip", ["-p", inner, "stop_times.txt"]);
    const lines = createInterface({ input: child.stdout });
    let header = null;
    let tripIdx = 0;
    let stopIdx = 0;
    let depIdx = 0;
    let pickupIdx = -1;
    for await (const line of lines) {
      if (!header) {
        header = splitCsvLine(line.replace(/^﻿/, ""));
        tripIdx = header.indexOf("trip_id");
        stopIdx = header.indexOf("stop_id");
        depIdx = header.indexOf("departure_time");
        pickupIdx = header.indexOf("pickup_type");
        continue;
      }
      const values = splitCsvLine(line);
      if (!tripOk.has(values[tripIdx])) continue;
      if (pickupIdx >= 0 && values[pickupIdx] === "1") continue;
      const hour = Number(values[depIdx]?.slice(0, 2));
      if (!(hour >= 7 && hour < 19)) continue;
      departures.set(values[stopIdx], (departures.get(values[stopIdx]) ?? 0) + 1);
    }
    await new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`unzip stop_times exited ${code}`))));
    });
    let kept = 0;
    for (const stop of feed.stops) {
      const count = departures.get(stop.stop_id) ?? 0;
      if (count === 0) continue;
      const lng = Number(stop.stop_lon);
      const lat = Number(stop.stop_lat);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      if (lng < REGION[0] || lng > REGION[2] || lat < REGION[1] || lat > REGION[3]) continue;
      const [x, y] = toM(lng, lat);
      stops.push({ mode: feed.mode, x, y, perHour: count / 12 });
      kept++;
    }
    log(`GTFS ${feed.mode} feed ${feed.folder}: ${kept} stops with weekday departures`);
  }
  return { stops, representativeDay: bestDay, downloaded };
}

// ---- component scoring (pure; unit-tested) -------------------------------------
/**
 * One destination category, 0-1: mostly the network distance to the
 * nearest (full marks within 300 m, easing to 0.45 at the 800 m
 * daily-needs line, then a short tail to zero at 1,100 m so the line
 * is not a cliff), plus a diminishing-returns count within 800 m so a
 * centre with choice beats a single shop.
 */
export function categoryScore(nearestM, count800) {
  let decay;
  if (!Number.isFinite(nearestM) || nearestM > 1100) decay = 0;
  else if (nearestM <= 300) decay = 1;
  else if (nearestM <= 800) decay = 1 - 0.55 * ((nearestM - 300) / 500);
  else decay = 0.45 * ((1100 - nearestM) / 300);
  const count = 1 - Math.exp(-count800 / 2.5);
  return 0.72 * decay + 0.28 * count;
}

/** Destinations component, 0-100, from per-category nearest/count. */
export function destinationsScore(nearestByCategory, countByCategory) {
  let weighted = 0;
  let totalWeight = 0;
  for (const category of CATEGORY_NAMES) {
    const weight = CATEGORIES[category].weight;
    weighted += weight * categoryScore(nearestByCategory[category], countByCategory[category]);
    totalWeight += weight;
  }
  return (100 * weighted) / totalWeight;
}

/**
 * Connectivity, 0-100: intersection density within an 800 m network
 * walk (log scale; ~9/km² scores 0, ~109/km² full — a fine inner grid)
 * blended with average block length (reachable street length per
 * intersection; 180 m or less full, 600 m or more zero). Severance
 * shows up through the network itself: a freeway or river with few
 * crossings shrinks what is reachable within 800 m.
 */
export function connectivityScore(intersections800, streetLength800) {
  if (intersections800 === 0) return 0;
  const density = intersections800 / (Math.PI * 0.8 ** 2);
  const densityScore = clamp01(
    (Math.log10(density + 1) - Math.log10(10)) / (Math.log10(110) - Math.log10(10)));
  const blockLength = streetLength800 / intersections800;
  const blockScore = clamp01((600 - blockLength) / (600 - 180));
  return 100 * (0.65 * densityScore + 0.35 * blockScore);
}

/**
 * One stop's transport value, 0-100: mode (train 1, tram 0.92, bus
 * 0.68 — capacity and speed), weekday frequency (log scale, 16+/hour
 * full; even an hourly service keeps a base value) and network
 * distance (full within 400 m for train/tram, easing to near-zero at
 * 1,600 m; buses fade by 1,000 m). The component is the best stop.
 */
export function transportStopScore(mode, perHour, distanceM) {
  const modeWeight = mode === "train" ? 1 : mode === "tram" ? 0.92 : 0.68;
  const frequency = clamp01(Math.log10(1 + perHour) / Math.log10(17));
  const base = 0.35 + 0.65 * frequency;
  let decay;
  if (mode === "bus") {
    if (distanceM <= 300) decay = 1;
    else if (distanceM >= 1000) decay = 0;
    else decay = 1 - 0.9 * ((distanceM - 300) / 700);
  } else {
    if (distanceM <= 400) decay = 1;
    else if (distanceM >= 1600) decay = 0;
    else decay = 1 - 0.85 * ((distanceM - 400) / 1200);
  }
  return 100 * modeWeight * base * decay;
}

/**
 * Residential density, 0-100: SA1 usual residents per hectare, log
 * scale (5/ha scores 0, 150/ha full; a typical outer-suburban SA1 at
 * 20-35/ha scores roughly 40-55, an inner apartment SA1 near full).
 * Density supports daily
 * destinations and frequent transport; it is people, not dwellings,
 * because the ABS service carries population by SA1.
 */
export function densityScore(personsPerHa) {
  return 100 * clamp01(
    (Math.log10(personsPerHa + 0.5) - Math.log10(5)) / (Math.log10(150) - Math.log10(5)));
}

/** Park access, 0-100: network distance to the nearest park edge. */
export function parkScore(nearestM) {
  if (!Number.isFinite(nearestM) || nearestM > 1400) return 0;
  if (nearestM <= 200) return 100;
  if (nearestM <= 400) return 100 - 30 * ((nearestM - 200) / 200);
  if (nearestM <= 800) return 70 - 30 * ((nearestM - 400) / 400);
  return 40 * ((1400 - nearestM) / 600);
}

export function totalScore(components) {
  return (
    (WEIGHTS.destinations * components.destinations +
      WEIGHTS.connectivity * components.connectivity +
      WEIGHTS.transport * components.transport +
      WEIGHTS.density * components.density +
      WEIGHTS.park * components.park) / 100
  );
}

// ---- network measurement ---------------------------------------------------------
const SEARCH_RADIUS_M = 1700;

/**
 * Attach snapped points to both endpoints of their edge, so a Dijkstra
 * search can price them from whichever endpoint it reaches first.
 * Returns per-node lists of [pointIndex, offsetM].
 */
function attachPoints(graph, snap, points, maxSnapM) {
  const byNode = new Map();
  let dropped = 0;
  points.forEach((point, index) => {
    const snapped = snap(point.x, point.y, maxSnapM);
    if (!snapped) { dropped++; return; }
    const u = graph.edgeU[snapped.edge];
    const v = graph.edgeV[snapped.edge];
    if (!byNode.has(u)) byNode.set(u, []);
    if (!byNode.has(v)) byNode.set(v, []);
    byNode.get(u).push([index, snapped.du]);
    byNode.get(v).push([index, snapped.dv]);
  });
  return { byNode, dropped };
}

function makeMeasurer(graph, destinations, stops, parkAccess) {
  const dist = new Float64Array(graph.nodeCount).fill(Infinity);
  const settledStamp = new Int32Array(graph.nodeCount);
  const poiStamp = new Int32Array(destinations.points.length);
  const edgeStamp = new Int32Array(graph.edgeCount);
  let run = 0;
  const heapNode = [];
  const heapDist = [];
  const heapPush = (node, d) => {
    heapNode.push(node);
    heapDist.push(d);
    let i = heapNode.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heapDist[parent] <= heapDist[i]) break;
      [heapNode[parent], heapNode[i]] = [heapNode[i], heapNode[parent]];
      [heapDist[parent], heapDist[i]] = [heapDist[i], heapDist[parent]];
      i = parent;
    }
  };
  const heapPop = () => {
    const topNode = heapNode[0];
    const topDist = heapDist[0];
    const lastNode = heapNode.pop();
    const lastDist = heapDist.pop();
    if (heapNode.length > 0) {
      heapNode[0] = lastNode;
      heapDist[0] = lastDist;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heapNode.length && heapDist[left] < heapDist[smallest]) smallest = left;
        if (right < heapNode.length && heapDist[right] < heapDist[smallest]) smallest = right;
        if (smallest === i) break;
        [heapNode[smallest], heapNode[i]] = [heapNode[i], heapNode[smallest]];
        [heapDist[smallest], heapDist[i]] = [heapDist[i], heapDist[smallest]];
        i = smallest;
      }
    }
    return [topNode, topDist];
  };

  /**
   * Measure one sample point: Dijkstra to SEARCH_RADIUS_M from the
   * snapped edge's endpoints, collecting destination nearest/counts,
   * best transport stop, nearest park edge, intersections and street
   * length within 800 m.
   */
  return (snapped) => {
    run++;
    const touched = [];
    heapNode.length = 0;
    heapDist.length = 0;
    const seed = (node, d) => {
      if (d < dist[node]) {
        if (dist[node] === Infinity) touched.push(node);
        dist[node] = d;
        heapPush(node, d);
      }
    };
    seed(graph.edgeU[snapped.edge], snapped.du);
    seed(graph.edgeV[snapped.edge], snapped.dv);
    const nearest = Object.fromEntries(CATEGORY_NAMES.map((c) => [c, Infinity]));
    const count800 = Object.fromEntries(CATEGORY_NAMES.map((c) => [c, 0]));
    let parkNearest = Infinity;
    let transport = 0;
    let intersections800 = 0;
    let streetLength800 = 0;
    while (heapNode.length > 0) {
      const [node, d] = heapPop();
      if (d > dist[node] || settledStamp[node] === run) continue;
      settledStamp[node] = run;
      if (d > SEARCH_RADIUS_M) continue;
      const attached = destinations.byNode.get(node);
      if (attached) {
        for (const [index, offset] of attached) {
          const point = destinations.points[index];
          const total = d + offset;
          if (total < nearest[point.category]) nearest[point.category] = total;
          if (total <= 800 && poiStamp[index] !== run) {
            poiStamp[index] = run;
            count800[point.category]++;
          }
        }
      }
      const attachedStops = stops.byNode.get(node);
      if (attachedStops) {
        for (const [index, offset] of attachedStops) {
          const stop = stops.points[index];
          const score = transportStopScore(stop.mode, stop.perHour, d + offset);
          if (score > transport) transport = score;
        }
      }
      const attachedPark = parkAccess.byNode.get(node);
      if (attachedPark) {
        for (const [, offset] of attachedPark) {
          if (d + offset < parkNearest) parkNearest = d + offset;
        }
      }
      if (d <= 800) {
        if (graph.isIntersection[node]) intersections800++;
        for (let k = graph.adjStart[node]; k < graph.adjStart[node + 1]; k++) {
          const e = graph.adjEdge[k];
          if (graph.edgeClass[e] !== 0 || edgeStamp[e] === run) continue;
          edgeStamp[e] = run;
          streetLength800 += graph.edgeLen[e];
        }
      }
      for (let k = graph.adjStart[node]; k < graph.adjStart[node + 1]; k++) {
        const e = graph.adjEdge[k];
        const other = graph.edgeU[e] === node ? graph.edgeV[e] : graph.edgeU[e];
        const next = d + graph.edgeLen[e];
        if (next <= SEARCH_RADIUS_M && next < dist[other]) seed(other, next);
      }
    }
    for (const node of touched) dist[node] = Infinity;
    return { nearest, count800, parkNearest, transport, intersections800, streetLength800 };
  };
}

// ---- main ------------------------------------------------------------------------
async function main() {
  const extractPath = await ensureExtract();
  const scanned = await scanTiles(extractPath);
  const graph = buildGraph(scanned);
  const snap = makeSnapper(graph);

  const foi = await cachedJson("foi.json", fetchFoi);
  const sa1Data = await cachedJson("sa1.json", fetchSa1);
  const gtfs = await gtfsStops();

  // Destinations: OSM points plus Vicmap FOI points that are not the
  // same place already mapped in OSM (same category within 60 m).
  const osmByCell = new Map();
  for (const poi of scanned.pois) {
    const key = `${poi.category}|${Math.floor(poi.x / 60)},${Math.floor(poi.y / 60)}`;
    if (!osmByCell.has(key)) osmByCell.set(key, []);
    osmByCell.get(key).push(poi);
  }
  let foiDuplicates = 0;
  const foiKept = [];
  for (const point of foi.points) {
    let duplicate = false;
    for (let dx = -1; dx <= 1 && !duplicate; dx++) {
      for (let dy = -1; dy <= 1 && !duplicate; dy++) {
        const key = `${point.category}|${Math.floor(point.x / 60) + dx},${Math.floor(point.y / 60) + dy}`;
        for (const other of osmByCell.get(key) ?? []) {
          if (Math.hypot(other.x - point.x, other.y - point.y) <= 60) { duplicate = true; break; }
        }
      }
    }
    if (duplicate) foiDuplicates++;
    else foiKept.push(point);
  }
  log(`destinations: ${scanned.pois.length} OSM + ${foiKept.length} Vicmap FOI ` +
    `(${foiDuplicates} FOI duplicates of OSM dropped)`);
  const destinationPoints = [...scanned.pois, ...foiKept];
  const destinations = { points: destinationPoints, ...attachPoints(graph, snap, destinationPoints, 300) };
  const stops = { points: gtfs.stops, ...attachPoints(graph, snap, gtfs.stops, 400) };
  const parkAccessPoints = [
    ...scanned.parkPoints.map(([x, y]) => ({ x, y })),
    ...foiKept.filter((p) => p.category === "park"),
  ];
  const parkAccess = { points: parkAccessPoints, ...attachPoints(graph, snap, parkAccessPoints, 250) };
  log(`attached: destinations ${destinationPoints.length - destinations.dropped}/${destinationPoints.length}, ` +
    `stops ${gtfs.stops.length - stops.dropped}/${gtfs.stops.length}, ` +
    `park access ${parkAccessPoints.length - parkAccess.dropped}/${parkAccessPoints.length}`);
  const measure = makeMeasurer(graph, destinations, stops, parkAccess);

  // Assign SA1 sample points to suburbs by centroid.
  const suburbsFc = readJson("public/data/suburbs.geojson");
  const suburbList = suburbsFc.features.map((feature) => {
    let bbox = [Infinity, Infinity, -Infinity, -Infinity];
    const walk = (c) => {
      if (typeof c[0] === "number") {
        bbox = [Math.min(bbox[0], c[0]), Math.min(bbox[1], c[1]),
          Math.max(bbox[2], c[0]), Math.max(bbox[3], c[1])];
      } else for (const x of c) walk(x);
    };
    walk(feature.geometry.coordinates);
    return { id: feature.properties.suburbId, name: feature.properties.name,
      geometry: feature.geometry, bbox, areaM2: polygonAreaM2(feature.geometry) };
  });
  const bySuburb = new Map(suburbList.map((s) => [s.id, {
    ...s, population: 0, sa1Count: 0,
    weighted: { destinations: 0, connectivity: 0, transport: 0, density: 0, park: 0 },
  }]));
  /**
   * Which suburbs an SA1's population belongs to, as area shares.
   * SA1 and suburb boundaries do not align, and a centroid-only join
   * gives whole SA1s to the wrong suburb (and leaves sliver suburbs
   * at the metropolitan edge with nobody). An SA1 wholly inside one
   * suburb (every ring vertex and the centroid) counts fully there;
   * a boundary-crossing SA1 is split by sampled area share. The
   * remainder is outside the 31 councils.
   */
  const suburbShares = (sa1) => {
    const rings = sa1.geometry.type === "Polygon"
      ? [sa1.geometry.coordinates[0]]
      : sa1.geometry.coordinates.map((p) => p[0]);
    const bbox = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ring of rings) for (const [lng, lat] of ring) {
      bbox[0] = Math.min(bbox[0], lng); bbox[1] = Math.min(bbox[1], lat);
      bbox[2] = Math.max(bbox[2], lng); bbox[3] = Math.max(bbox[3], lat);
    }
    const candidates = suburbList.filter((s) =>
      s.bbox[0] <= bbox[2] && s.bbox[2] >= bbox[0] && s.bbox[1] <= bbox[3] && s.bbox[3] >= bbox[1]);
    if (candidates.length === 0) return new Map();
    const containing = (lng, lat) => candidates.find((s) =>
      lng >= s.bbox[0] && lng <= s.bbox[2] && lat >= s.bbox[1] && lat <= s.bbox[3] &&
      pointInPolygons([lng, lat], [s.geometry]));
    const home = containing(sa1.lng, sa1.lat);
    if (home && rings.every((ring) => ring.every(([lng, lat]) => containing(lng, lat) === home)))
      return new Map([[home.id, 1]]);
    // Sampled area split: ~144 points over the SA1 bbox.
    const counts = new Map();
    let inside = 0;
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < steps; j++) {
        const lng = bbox[0] + ((i + 0.5) / steps) * (bbox[2] - bbox[0]);
        const lat = bbox[1] + ((j + 0.5) / steps) * (bbox[3] - bbox[1]);
        if (!pointInPolygons([lng, lat], [sa1.geometry])) continue;
        inside++;
        const suburb = containing(lng, lat);
        if (suburb) counts.set(suburb.id, (counts.get(suburb.id) ?? 0) + 1);
      }
    }
    if (inside === 0) return home ? new Map([[home.id, 1]]) : new Map();
    const shares = new Map([...counts].map(([id, count]) => [id, count / inside]));
    // Sliver suburbs the sampling grid stepped over: a suburb under
    // SLIVER_SUBURB_MAX_M2 lying wholly inside this SA1 (every ring
    // vertex in it) gets its exact area share instead of a sampled
    // zero. Only where the grid assigned it nothing, so no suburb
    // the grid did see changes.
    for (const suburb of candidates) {
      if (shares.has(suburb.id) || suburb.areaM2 >= SLIVER_SUBURB_MAX_M2) continue;
      const suburbRings = suburb.geometry.type === "Polygon"
        ? suburb.geometry.coordinates
        : suburb.geometry.coordinates.flat();
      const whollyInside = suburbRings.every((ring) =>
        ring.every(([lng, lat]) => pointInPolygons([lng, lat], [sa1.geometry])));
      if (!whollyInside) continue;
      const share = sliverShare(suburb.areaM2, sa1.areaSqKm);
      if (share > 0) shares.set(suburb.id, share);
    }
    return shares;
  };

  let unassignedPopulation = 0;
  let unsnapped = 0;
  let scored = 0;
  for (const sa1 of sa1Data.sa1s) {
    const shares = suburbShares(sa1);
    const assignedShare = [...shares.values()].reduce((s, v) => s + v, 0);
    unassignedPopulation += sa1.population * (1 - assignedShare);
    if (shares.size === 0) continue;
    for (const [id, share] of shares) {
      const entry = bySuburb.get(id);
      entry.population += sa1.population * share;
      entry.sa1Count++;
    }
    if (sa1.population <= 0) continue;
    const [x, y] = toM(sa1.lng, sa1.lat);
    const snapped = snap(x, y, 1500);
    const personsPerHa = sa1.areaSqKm > 0 ? sa1.population / (sa1.areaSqKm * 100) : 0;
    let components;
    if (!snapped) {
      unsnapped++;
      components = { destinations: 0, connectivity: 0, transport: 0,
        density: densityScore(personsPerHa), park: 0 };
    } else {
      const m = measure(snapped);
      m.nearest.park = Math.min(m.nearest.park, m.parkNearest);
      components = {
        destinations: destinationsScore(m.nearest, m.count800),
        connectivity: connectivityScore(m.intersections800, m.streetLength800),
        transport: m.transport,
        density: densityScore(personsPerHa),
        park: parkScore(m.parkNearest),
      };
    }
    scored++;
    for (const [id, share] of shares) {
      const entry = bySuburb.get(id);
      for (const key of Object.keys(entry.weighted))
        entry.weighted[key] += components[key] * sa1.population * share;
    }
  }
  log(`SA1s scored ${scored}, population outside the 31 councils ${Math.round(unassignedPopulation)}, ` +
    `no network within 1.5 km ${unsnapped}`);

  const suburbs = {};
  const notRated = [];
  for (const entry of bySuburb.values()) {
    if (entry.population < NOT_RATED_POPULATION) {
      notRated.push(entry.id);
      suburbs[entry.id] = { notRated: true, population: Math.round(entry.population) };
      continue;
    }
    const components = Object.fromEntries(Object.entries(entry.weighted)
      .map(([key, value]) => [key, Math.round(value / entry.population)]));
    const exact = Object.fromEntries(Object.entries(entry.weighted)
      .map(([key, value]) => [key, value / entry.population]));
    const score = round1(totalScore(exact));
    const rounded = Math.round(score);
    suburbs[entry.id] = {
      score,
      grade: gradeForScore(rounded),
      stars: starsForScore(rounded),
      components,
      population: Math.round(entry.population),
    };
  }
  const rated = Object.entries(suburbs).filter(([, v]) => !v.notRated);
  log(`rated ${rated.length}/${suburbList.length}, not rated ${notRated.length}: ${notRated.join(", ")}`);

  // Calibration report: distribution, extremes and named spot checks.
  const scores = rated.map(([, v]) => v.score).sort((a, b) => a - b);
  const percentile = (p) => scores[Math.min(scores.length - 1, Math.floor((p / 100) * scores.length))];
  const bandCounts = Object.fromEntries(BANDS.map((b) => [b.grade, 0]));
  for (const [, v] of rated) bandCounts[v.grade]++;
  log(`distribution: min ${scores[0]}, p10 ${percentile(10)}, p25 ${percentile(25)}, ` +
    `median ${percentile(50)}, p75 ${percentile(75)}, p90 ${percentile(90)}, max ${scores[scores.length - 1]}`);
  log(`bands: ${JSON.stringify(bandCounts)}`);
  const nameOf = (id) => bySuburb.get(id).name;
  const ranked = [...rated].sort((a, b) => b[1].score - a[1].score);
  const line = ([id, v]) => `${nameOf(id)} ${v.score} (${v.grade}, ${v.stars} stars; ` +
    `dest ${v.components.destinations}, conn ${v.components.connectivity}, ` +
    `trans ${v.components.transport}, dens ${v.components.density}, park ${v.components.park}; ` +
    `pop ${v.population})`;
  log(`top 15:\n  ${ranked.slice(0, 15).map(line).join("\n  ")}`);
  log(`bottom 15:\n  ${ranked.slice(-15).reverse().map(line).join("\n  ")}`);
  const spotChecks = ["melbourne", "carlton", "fitzroy", "richmond", "south-yarra", "st-kilda",
    "footscray", "brunswick", "toorak", "dandenong", "sunshine", "point-cook",
    "beenak", "toorongo", "cambarville", "mount-cottrell", "koo-wee-rup-north"];
  log(`spot checks:\n  ${spotChecks.map((id) => {
    const v = suburbs[id];
    return v ? (v.notRated ? `${nameOf(id)} not rated (pop ${v.population})` : line([id, v])) : `${id} MISSING`;
  }).join("\n  ")}`);
  const lowPop = [...bySuburb.values()].sort((a, b) => a.population - b.population).slice(0, 25);
  log(`lowest-population suburbs: ${lowPop.map((s) => `${s.name} ${s.population}`).join(", ")}`);

  if (REPORT_ONLY) {
    log("report only; walkability.json not written");
    return;
  }
  const generated = new Date().toISOString();
  const output = {
    measure: "Urbanica Walkability 2026",
    version: 1,
    generated,
    method:
      "Population-weighted mean of SA1 sample-point scores. Each ABS SA1 (2021 Census population) " +
      "centroid is snapped to the OpenStreetMap pedestrian network (motorways and rail excluded, " +
      "footways and paths included; tagged footpaths are never scored). Network distances to daily " +
      "destinations within 800 m, intersection density and block length, best public-transport stop " +
      "by mode, weekday frequency and distance, residential density and park access combine as " +
      "destinations 45, connectivity 20, transport 15, density 10, park 10. Absolute bands: " +
      "80+ Exceptionally walkable, 65+ Very walkable, 50+ Walkable, 35+ Limited walkability, " +
      "below 35 Car-reliant. Stars are the nearest half of score/20 (0.5-5). Suburbs with under " +
      `${NOT_RATED_POPULATION} assigned 2021 residents are not rated. Footpath quality, safety, ` +
      "lighting and slope are not measured: this is access, not safety. Modelled on RMIT Australian " +
      "Urban Observatory components and Plan Melbourne's 800 m daily needs; not Walk Score or " +
      "Australian Urban Observatory data.",
    weights: WEIGHTS,
    bands: BANDS,
    categories: Object.fromEntries(CATEGORY_NAMES.map((c) => [c, CATEGORIES[c].label])),
    inputs: {
      openStreetMap: {
        source: PROTOMAPS_URL,
        build: `${PROTOMAPS_BUILD.slice(0, 4)}-${PROTOMAPS_BUILD.slice(4, 6)}-${PROTOMAPS_BUILD.slice(6, 8)}`,
        licence: "ODbL 1.0 (© OpenStreetMap contributors), via the Protomaps daily build",
      },
      vicmapFeaturesOfInterest: {
        source: "https://discover.data.vic.gov.au/dataset/vicmap-features-of-interest-rest-api",
        retrieved: foi.retrieved,
        licence: "CC BY 4.0 (© The State of Victoria, Department of Transport and Planning)",
      },
      gtfs: {
        source: "https://discover.data.vic.gov.au/dataset/gtfs-schedule",
        downloaded: gtfs.downloaded,
        representativeWednesday: gtfs.representativeDay,
        licence: "CC BY 4.0 (Department of Transport and Planning, Victoria)",
      },
      absSa1: {
        source: "https://www.abs.gov.au/census/find-census-data/datapacks",
        geography: "Statistical Areas Level 1 (SA1), ASGS Edition 3, 2021 Census G01 usual-resident population",
        retrieved: sa1Data.retrieved,
        licence: "CC BY 4.0 (© Australian Bureau of Statistics)",
      },
    },
    coverage: { rated: rated.length, total: suburbList.length },
    notRated,
    suburbs,
  };
  const out = writeJson("public/data/walkability.json", output);
  log(`wrote ${out} (${statSync(out).size} bytes)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
