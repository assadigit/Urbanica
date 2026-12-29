// Build public/data/central-city-context.geojson: the approximate Melbourne CBD —
// the Hoddle Grid — derived from OpenStreetMap street centrelines.
// Plain Node, no dependencies. Run: node scripts/context/build-cbd.mjs [--evidence]
//
// Definition (docs/CONTEXT-SOURCES.md §4): Plan Melbourne 2017–2050 describes
// Melbourne's CBD as "the grid pattern of streets making up Melbourne's CBD
// bounded by the Yarra River, Spring Street, La Trobe Street and Spencer
// Street"; the Hoddle Grid itself is bounded by Flinders Street (the street
// along the river), Spring Street, La Trobe Street and Spencer Street. The
// polygon is the quadrilateral between those four streets' junctions. It is an
// indicative extent, not a statutory boundary: the Melbourne Planning Scheme
// Hoddle Grid Plan (clause 11.03-6L-09) is a figure with no machine-readable
// geometry (docs/CONTEXT-SOURCES.md §4), and spec.md §8.6-A allows a derived
// extent once the method and uncertainty are recorded — which this file does.
//
// The strip between La Trobe and Victoria Streets (the Queen Victoria Market),
// which some definitions add to the CBD, is NOT included: Spencer Street never
// reaches Victoria Street (it becomes Dynon Road), so that larger area has no
// north-west corner to derive.
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { ROOT, fetchWithRetry, parseOsmXml, sleep, log, writeJson } from "../data/lib/shared.mjs";

const OSM_API = "https://api.openstreetmap.org/api/0.6/map";
const USER_AGENT = "UrbanicaData/1.0 (CBD boundary derivation; contact: urbanica@atomicmail.io)";
// Spencer St (W), Spring St (E), La Trobe St (N) and Flinders St (S) all pass through this box.
const BBOX = { minLon: 144.946, minLat: -37.824, maxLon: 144.98, maxLat: -37.806 };
const GRID = { cols: 4, rows: 3 };
const BOUNDARY = { west: "Spencer Street", east: "Spring Street", north: "La Trobe Street", south: "Flinders Street" };
const RETRIEVED_ON = new Date().toISOString().slice(0, 10);
const evidence = process.argv.includes("--evidence") ? path.join(ROOT, "docs/progress/evidence/D-CONTEXT-DATA") : null;

const M_PER_DEG_LAT = 111320;
const M_PER_DEG_LON = 111320 * Math.cos(-37.812 * Math.PI / 180);
const distM = (p, q) => Math.hypot((p[0] - q[0]) * M_PER_DEG_LON, (p[1] - q[1]) * M_PER_DEG_LAT);

/** Fetch the box through the OSM /map API in a grid (each cell well under the 50k-node limit). */
async function fetchBox() {
  const nodes = new Map();
  const ways = [];
  const dLon = (BBOX.maxLon - BBOX.minLon) / GRID.cols;
  const dLat = (BBOX.maxLat - BBOX.minLat) / GRID.rows;
  for (let r = 0; r < GRID.rows; r++) {
    for (let c = 0; c < GRID.cols; c++) {
      const bbox = [BBOX.minLon + c * dLon, BBOX.minLat + r * dLat, BBOX.minLon + (c + 1) * dLon, BBOX.minLat + (r + 1) * dLat]
        .map((v) => v.toFixed(5))
        .join(",");
      const res = await fetchWithRetry(`${OSM_API}?bbox=${bbox}`, { headers: { "User-Agent": USER_AGENT } });
      const xml = await res.text();
      const parsed = parseOsmXml(xml);
      for (const [id, ll] of parsed.nodes) nodes.set(id, ll);
      ways.push(...parsed.ways);
      log(`cell r${r}c${c}: ${parsed.nodes.size} nodes, ${parsed.ways.length} ways`);
      await sleep(1200);
    }
  }
  // resolve coordinates for ways whose nodes arrived in a later cell
  for (const w of ways) w.nodeCoords = w.nds.map((id) => nodes.get(id)).filter(Boolean);
  return ways;
}

/** Every node of the ways carrying one exact street name (both carriageways, all splits). */
function streetPoints(ways, name) {
  const pts = [];
  for (const w of ways) if (w.tags.name === name) for (const ll of w.nodeCoords) pts.push(ll);
  if (pts.length < 20) throw new Error(`street "${name}" has only ${pts.length} nodes in the OSM extract`);
  return pts;
}

/**
 * A junction centre. Stage 1 seeds it with the closest pair of nodes between the
 * north–south street (inside a latitude window that holds this junction only)
 * and the east–west street. Stage 2 refines it: a least-squares centreline of
 * each street through every node within 120 m of the seed — both carriageways
 * together, so divided streets average to their middle — and intersects the two
 * lines. The refinement is sanity-bounded against the seed so a stray connector
 * way can never move a corner far.
 */
function junction(nsName, ewName, ns, ew, latWindow) {
  const [lo, hi] = latWindow;
  const seedCandidates = ns.filter((p) => p[1] >= lo && p[1] <= hi);
  if (seedCandidates.length < 2) throw new Error(`${nsName}: no nodes in latitude window ${latWindow}`);
  let seed = null;
  for (const a of seedCandidates) {
    for (const b of ew) {
      const d = distM(a, b);
      if (!seed || d < seed.gapM) seed = { gapM: d, point: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
    }
  }
  if (!seed) throw new Error(`${nsName} × ${ewName}: no node pair`);
  const LOCAL = 120;
  const localNs = ns.filter((p) => Math.abs(p[1] - seed.point[1]) * M_PER_DEG_LAT <= LOCAL);
  const localEw = ew.filter((p) => Math.abs(p[0] - seed.point[0]) * M_PER_DEG_LON <= LOCAL);
  const nsLine = fitLonOnLat(localNs);
  const ewLine = fitLatOnLon(localEw);
  // lon = ns.a + ns.b·lat and lat = ew.a + ew.b·lon
  const lon = (nsLine.a + nsLine.b * ewLine.a) / (1 - nsLine.b * ewLine.b);
  const lat = ewLine.a + ewLine.b * lon;
  const point = [Number(lon.toFixed(5)), Number(lat.toFixed(5))];
  const shiftM = distM(point, seed.point);
  // the seed pair can sit at a corner of a large junction (mapped connector ways
  // carry the middle), so the refined centre is bounded against the mapped nodes
  // of each street rather than against the seed
  const nearest = (pts) => Math.min(...pts.map((p) => distM(p, point)));
  const nsNearestM = nearest(localNs);
  const ewNearestM = nearest(localEw);
  if (nsNearestM > 50 || ewNearestM > 50) throw new Error(`${nsName} × ${ewName}: refined corner ${point} is ${nsNearestM.toFixed(0)} m / ${ewNearestM.toFixed(0)} m from the nearest mapped nodes of the two streets`);
  return { point, seedGapM: seed.gapM, shiftM, nsNodes: localNs.length, ewNodes: localEw.length, nsSpanM: (Math.max(...localNs.map((p) => p[1])) - Math.min(...localNs.map((p) => p[1]))) * M_PER_DEG_LAT, ewSpanM: (Math.max(...localEw.map((p) => p[0])) - Math.min(...localEw.map((p) => p[0]))) * M_PER_DEG_LON };
}

/** Least squares lon = a + b·lat with one 2.5σ outlier pass (turn pockets, bus bays). */
function fitLonOnLat(points) {
  return leastSquares(points, (p) => p[1], (p) => p[0]);
}
/** Least squares lat = a + b·lon with one 2.5σ outlier pass. */
function fitLatOnLon(points) {
  return leastSquares(points, (p) => p[0], (p) => p[1]);
}
function leastSquares(initial, along, across) {
  if (initial.length < 6) throw new Error(`local fit needs ≥ 6 nodes, has ${initial.length}`);
  let pts = initial;
  let a = 0;
  let b = 0;
  let rms = 0;
  for (let pass = 0; pass < 2; pass++) {
    const n = pts.length;
    const sx = pts.reduce((s, p) => s + along(p), 0);
    const sy = pts.reduce((s, p) => s + across(p), 0);
    const sxx = pts.reduce((s, p) => s + along(p) ** 2, 0);
    const sxy = pts.reduce((s, p) => s + along(p) * across(p), 0);
    b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    a = (sy - b * sx) / n;
    const resid = pts.map((p) => across(p) - (a + b * along(p)));
    rms = Math.sqrt(resid.reduce((s, r) => s + r * r, 0) / n);
    if (pass === 0) pts = pts.filter((_, i) => Math.abs(resid[i]) <= 2.5 * rms);
  }
  return { a, b, rms, used: pts.length };
}

const ways = await fetchBox();
const streets = Object.fromEntries(Object.values(BOUNDARY).map((name) => [name, streetPoints(ways, name)]));
// Latitude windows pick exactly one junction on each north–south street.
const SW = junction(BOUNDARY.west, BOUNDARY.south, streets[BOUNDARY.west], streets[BOUNDARY.south], [-37.824, -37.819]);
const NW = junction(BOUNDARY.west, BOUNDARY.north, streets[BOUNDARY.west], streets[BOUNDARY.north], [-37.815, -37.811]);
const SE = junction(BOUNDARY.east, BOUNDARY.south, streets[BOUNDARY.east], streets[BOUNDARY.south], [-37.818, -37.813]);
const NE = junction(BOUNDARY.east, BOUNDARY.north, streets[BOUNDARY.east], streets[BOUNDARY.north], [-37.811, -37.807]);
const ring = [SW.point, NW.point, NE.point, SE.point, SW.point];

// metrics (local metres)
const widthM = distM(SW.point, SE.point); // Flinders Street edge, Spencer–Spring
const northM = distM(NW.point, NE.point); // La Trobe Street edge
const westM = distM(SW.point, NW.point); // Spencer Street edge
const eastM = distM(SE.point, NE.point); // Spring Street edge
let twiceArea = 0;
for (let i = 0; i < 4; i++) twiceArea += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
const areaKm2 = (Math.abs(twiceArea / 2) * M_PER_DEG_LAT * M_PER_DEG_LON) / 1e6;
/** Area centroid of the quadrilateral — the ring centroid the callout anchors to (src/layers/central-city). */
let cx = 0;
let cy = 0;
let wsum = 0;
for (let i = 0; i < 4; i++) {
  const w = ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  wsum += w;
  cx += (ring[i][0] + ring[i + 1][0]) * w;
  cy += (ring[i][1] + ring[i + 1][1]) * w;
}
const centre = [cx / (3 * wsum), cy / (3 * wsum)];
/** Point-in-polygon (ray casting). */
const inside = (pt) => {
  let hit = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

/**
 * Independent landmarks (Nominatim, retrieved 2026-12-29). Each must fall on
 * the side of a boundary street it occupies in reality, so a corner or an
 * edge placed on the wrong street fails the build.
 */
const MUST_CONTAIN = {
  "Rialto Towers (Collins Street between King and William)": [144.95753, -37.81868],
  "Melbourne Town Hall (Swanston Street)": [144.96685, -37.81492],
  "Hotel Windsor (west side of Spring Street)": [144.97294, -37.812],
};
const MUST_EXCLUDE = {
  "Queen Victoria Market (north of La Trobe Street)": [144.95739, -37.80739],
  "Federation Square (south of Flinders Street)": [144.96916, -37.81774],
  "Marvel Stadium (west of Spencer Street, Docklands)": [144.94752, -37.81653],
  "Parliament House (east side of Spring Street)": [144.97387, -37.8111],
  "Old Treasury Building (east side of Spring Street)": [144.97438, -37.81318],
};
for (const [name, pt] of Object.entries(MUST_CONTAIN)) if (!inside(pt)) throw new Error(`${name} (${pt}) must lie inside the CBD quadrilateral`);
for (const [name, pt] of Object.entries(MUST_EXCLUDE)) if (inside(pt)) throw new Error(`${name} (${pt}) must lie outside the CBD quadrilateral`);

// plausibility: the Hoddle Grid is about 1.8 km east–west and 0.9 km north–south
const within = (value, lo, hi, label) => {
  if (value < lo || value > hi) throw new Error(`implausible ${label}: ${Math.round(value)} m (expected ${lo}–${hi})`);
};
within(widthM, 1600, 2000, "Flinders Street edge");
within(northM, 1600, 2000, "La Trobe Street edge");
within(westM, 750, 1050, "Spencer Street edge");
within(eastM, 750, 1050, "Spring Street edge");
within(areaKm2 * 1e6, 1.2e6, 2.0e6, "area");
for (const [lon, lat] of ring) if (lon < 144.948 || lon > 144.978 || lat < -37.824 || lat > -37.806) throw new Error(`corner outside the expected grid: ${lon}, ${lat}`);
for (const [label, j] of [["SW", SW], ["NW", NW], ["SE", SE], ["NE", NE]]) {
  if (j.seedGapM > 60) throw new Error(`${label}: the two streets' nearest nodes are ${j.seedGapM.toFixed(0)} m apart — not a junction`);
  if (j.nsSpanM < 80 || j.ewSpanM < 80) throw new Error(`${label}: local fit spans only ${j.nsSpanM.toFixed(0)} m × ${j.ewSpanM.toFixed(0)} m`);
}

const f = (n) => Number(n.toFixed(5));
const feature = {
  type: "Feature",
  properties: {
    contextId: "cbd-hoddle-grid",
    name: "CBD",
    sourceName: "Indicative CBD extent — the Hoddle Grid (Spencer, Flinders, Spring and La Trobe Streets)",
    publisher: "Urbanica (derived); boundary streets per Plan Melbourne (Victorian Government) and OpenStreetMap contributors (geometry)",
    sourceUrl: "https://www.planning.vic.gov.au/__data/assets/pdf_file/0025/654550/Plan_Melbourne_2017-2050_Strategy_.pdf",
    schemeClause: "Melbourne Planning Scheme clause 11.03-6L-09 (Hoddle Grid Plan) — figure not machine-readable; this extent is not that plan's Local Area Boundary",
    mapVersion: `OpenStreetMap main API /map extract retrieved ${RETRIEVED_ON}`,
    retrievedOn: RETRIEVED_ON,
    geometryStatus: "indicative_derived",
    derivationMethod: `Approximate quadrilateral between four street junctions in OpenStreetMap: Spencer Street × Flinders Street (SW), Spencer Street × La Trobe Street (NW), Spring Street × La Trobe Street (NE) and Spring Street × Flinders Street (SE). Plan Melbourne 2017–2050 defines the grid of streets making up Melbourne's CBD as bounded by the Yarra River, Spring Street, La Trobe Street and Spencer Street; Flinders Street is the street along the river and is used as the southern edge. Each corner is the intersection of least-squares centrelines fitted to every OpenStreetMap node of the two streets within 120 m of their junction (both carriageways averaged). Measured ${Math.round(widthM)} m along Flinders Street, ${Math.round(northM)} m along La Trobe Street, ${Math.round(westM)} m along Spencer Street and ${Math.round(eastM)} m along Spring Street; ${areaKm2.toFixed(2)} km². Checked to contain the Rialto Towers, Melbourne Town Hall and the Hotel Windsor and to exclude the Queen Victoria Market, Federation Square, Marvel Stadium, Parliament House and the Old Treasury Building. The strip between La Trobe and Victoria Streets (Queen Victoria Market), which some definitions add to the CBD, lies outside this extent. Approximate to about ±25 m; not a statutory, planning-scheme or gazetted boundary.`,
    positionalUncertaintyM: 25,
  },
  geometry: { type: "Polygon", coordinates: [ring.map(([lon, lat]) => [f(lon), f(lat)])] },
};

writeJson("public/data/central-city-context.geojson", { type: "FeatureCollection", features: [feature] });
if (evidence) {
  mkdirSync(evidence, { recursive: true });
  const extract = {
    retrievedOn: RETRIEVED_ON,
    bbox: BBOX,
    streets: Object.fromEntries(
      Object.values(BOUNDARY).map((name) => [
        name,
        ways.filter((w) => w.tags.name === name).map((w) => ({ id: w.id, name, coords: w.nodeCoords.map(([lon, lat]) => [f(lon), f(lat)]) })),
      ]),
    ),
    junctions: Object.fromEntries([["SW", SW], ["NW", NW], ["SE", SE], ["NE", NE]].map(([k, j]) => [k, { point: j.point, seedGapM: Number(j.seedGapM.toFixed(1)), refinementShiftM: Number(j.shiftM.toFixed(1)), nodes: j.nsNodes + j.ewNodes }])),
  };
  writeFileSync(path.join(evidence, `osm-cbd-boundary-streets-${RETRIEVED_ON}.json`), `${JSON.stringify(extract)}\n`);
}
log(
  `CBD quadrilateral: ${areaKm2.toFixed(2)} km²; Flinders edge ${Math.round(widthM)} m, La Trobe edge ${Math.round(northM)} m, Spencer edge ${Math.round(westM)} m, Spring edge ${Math.round(eastM)} m; ` +
    `SW ${SW.point.join(", ")} (seed gap ${SW.seedGapM.toFixed(0)} m), NW ${NW.point.join(", ")} (${NW.seedGapM.toFixed(0)} m), NE ${NE.point.join(", ")} (${NE.seedGapM.toFixed(0)} m), SE ${SE.point.join(", ")} (${SE.seedGapM.toFixed(0)} m); ` +
    `centroid ${centre.map((v) => v.toFixed(5)).join(", ")}`,
);
