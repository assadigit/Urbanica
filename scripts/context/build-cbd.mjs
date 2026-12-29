// Build public/data/central-city-context.geojson: the approximate Melbourne CBD —
// the Hoddle Grid plus the La Trobe–Victoria Street strip east of Elizabeth
// Street — derived from OpenStreetMap street centrelines.
// Plain Node, no dependencies. Run: node scripts/context/build-cbd.mjs [--evidence]
//
// Definition (docs/CONTEXT-SOURCES.md §4): Plan Melbourne 2017–2050 describes
// Melbourne's CBD as "the grid pattern of streets making up Melbourne's CBD
// bounded by the Yarra River, Spring Street, La Trobe Street and Spencer
// Street"; the Hoddle Grid itself is bounded by Flinders Street (the street
// along the river), Spring Street, La Trobe Street and Spencer Street. The
// Hoddle Grid article (S11, tertiary) adds that the area between La Trobe and
// Victoria Streets "is usually officially included in the CBD"; on the
// owner's direction (2026-12-30) the extent includes that strip east of
// Elizabeth Street, so the north edge follows Victoria Street from Elizabeth
// Street to Spring Street. The strip is a wedge that tapers to a point at
// its eastern end: on the ground La Trobe Street's and Victoria Street's
// centrelines converge at Spring Street (their crossings sit metres apart),
// so the Victoria and Spring edges meet where the two streets do. The
// Queen Victoria Market's sheds west of Elizabeth Street stay outside:
// Spencer Street never reaches Victoria Street (north of La Trobe Street it
// curves west and becomes Dynon Road), so that block has no derivable
// north-west corner. The polygon is the six-vertex ring between six street
// junctions. It is an indicative extent, not a statutory boundary: the
// Melbourne Planning Scheme Hoddle Grid Plan (clause 11.03-6L-09) is a figure
// with no machine-readable geometry (docs/CONTEXT-SOURCES.md §4), and
// spec.md §8.6-A allows a derived extent once the method and uncertainty
// are recorded — which this file does.
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { ROOT, fetchWithRetry, parseOsmXml, sleep, log, writeJson } from "../data/lib/shared.mjs";

const OSM_API = "https://api.openstreetmap.org/api/0.6/map";
const USER_AGENT = "UrbanicaData/1.0 (CBD boundary derivation; contact: urbanica@atomicmail.io)";
// Spencer St (W), Spring St (E), La Trobe St (N), Flinders St (S), and the
// strip's edges — Elizabeth St (W) and Victoria St (N) — all pass through this box.
const BBOX = { minLon: 144.946, minLat: -37.824, maxLon: 144.98, maxLat: -37.803 };
const GRID = { cols: 4, rows: 4 };
const BOUNDARY = {
  west: "Spencer Street",
  east: "Spring Street",
  north: "La Trobe Street",
  south: "Flinders Street",
  stripWest: "Elizabeth Street",
  stripNorth: "Victoria Street",
};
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
const ELT = junction(BOUNDARY.stripWest, BOUNDARY.north, streets[BOUNDARY.stripWest], streets[BOUNDARY.north], [-37.8145, -37.807]);
const ELV = junction(BOUNDARY.stripWest, BOUNDARY.stripNorth, streets[BOUNDARY.stripWest], streets[BOUNDARY.stripNorth], [-37.8085, -37.804]);
const SCV = junction(BOUNDARY.east, BOUNDARY.stripNorth, streets[BOUNDARY.east], streets[BOUNDARY.stripNorth], [-37.8085, -37.804]);
const SE = junction(BOUNDARY.east, BOUNDARY.south, streets[BOUNDARY.east], streets[BOUNDARY.south], [-37.818, -37.813]);
for (const [label, j] of [["SW", SW], ["NW", NW], ["ELT", ELT], ["ELV", ELV], ["SCV", SCV], ["SE", SE]]) {
  log(`${label}: ${j.point.join(", ")} | seedGap ${j.seedGapM.toFixed(0)} m, shift ${j.shiftM.toFixed(1)} m, ns ${j.nsNodes}/ew ${j.ewNodes} nodes, nsSpan ${j.nsSpanM.toFixed(0)} m, ewSpan ${j.ewSpanM.toFixed(0)} m`);
}
// SW → up Spencer → east along La Trobe → up Elizabeth → east along Victoria →
// down Spring → west along Flinders → back to SW (closed ring)
const ring = [SW.point, NW.point, ELT.point, ELV.point, SCV.point, SE.point, SW.point];
const corners = ring.length - 1;

// metrics (local metres)
const widthM = distM(SW.point, SE.point); // Flinders Street edge, Spencer–Spring
const latrobeWestM = distM(NW.point, ELT.point); // La Trobe Street edge, Spencer–Elizabeth
const elizabethM = distM(ELT.point, ELV.point); // Elizabeth Street edge, La Trobe–Victoria
const victoriaM = distM(ELV.point, SCV.point); // Victoria Street edge, Elizabeth–Spring
const springM = distM(SE.point, SCV.point); // Spring Street edge, Flinders–Victoria
const spencerM = distM(SW.point, NW.point); // Spencer Street edge, Flinders–La Trobe
let twiceArea = 0;
for (let i = 0; i < corners; i++) twiceArea += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
const areaKm2 = (Math.abs(twiceArea / 2) * M_PER_DEG_LAT * M_PER_DEG_LON) / 1e6;
/** Area centroid of the polygon — the ring centroid the callout anchors to (src/layers/central-city). */
let cx = 0;
let cy = 0;
let wsum = 0;
for (let i = 0; i < corners; i++) {
  const w = ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  wsum += w;
  cx += (ring[i][0] + ring[i + 1][0]) * w;
  cy += (ring[i][1] + ring[i + 1][1]) * w;
}
const centre = [cx / (3 * wsum), cy / (3 * wsum)];
/** Point-in-polygon (ray casting). */
const inside = (pt) => {
  let hit = false;
  for (let i = 0, j = corners - 1; i < corners; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

/**
 * Independent landmarks (Nominatim, retrieved 2026-12-29/30). Each must fall on
 * the side of a boundary street it occupies in reality, so a corner or an
 * edge placed on the wrong street fails the build. The Old Melbourne Gaol and
 * the City Baths prove the La Trobe–Victoria strip east of Elizabeth is inside;
 * the Royal Exhibition Building proves the new north edge stops at Victoria.
 */
const MUST_CONTAIN = {
  "Rialto Towers (Collins Street between King and William)": [144.95753, -37.81868],
  "Melbourne Town Hall (Swanston Street)": [144.96685, -37.81492],
  "Hotel Windsor (west side of Spring Street)": [144.97294, -37.812],
  "Old Melbourne Gaol (Russell Street, between La Trobe and Victoria)": [144.96527, -37.80782],
  "Melbourne City Baths (Swanston Street, between La Trobe and Victoria)": [144.9633, -37.80711],
};
const MUST_EXCLUDE = {
  "Queen Victoria Market (the sheds west of Elizabeth Street)": [144.95739, -37.80739],
  "Royal Exhibition Building (north of Victoria Street, Carlton)": [144.97147, -37.80467],
  "Federation Square (south of Flinders Street)": [144.96916, -37.81774],
  "Marvel Stadium (west of Spencer Street, Docklands)": [144.94752, -37.81653],
  "Parliament House (east side of Spring Street)": [144.97387, -37.8111],
  "Old Treasury Building (east side of Spring Street)": [144.97438, -37.81318],
};
for (const [name, pt] of Object.entries(MUST_CONTAIN)) if (!inside(pt)) throw new Error(`${name} (${pt}) must lie inside the CBD extent`);
for (const [name, pt] of Object.entries(MUST_EXCLUDE)) if (inside(pt)) throw new Error(`${name} (${pt}) must lie outside the CBD extent`);

// plausibility: the Hoddle Grid is about 1.8 km east–west and 0.9 km north–south;
// the added strip is a wedge about 1.1 km long, ~0.5 km tall at Elizabeth Street,
// tapering to nothing where La Trobe and Victoria Streets converge at Spring Street
const within = (value, lo, hi, label) => {
  if (value < lo || value > hi) throw new Error(`implausible ${label}: ${Math.round(value)} m (expected ${lo}–${hi})`);
};
within(widthM, 1600, 2000, "Flinders Street edge");
within(latrobeWestM, 600, 950, "La Trobe Street edge (Spencer–Elizabeth)");
within(elizabethM, 350, 650, "Elizabeth Street edge");
within(victoriaM, 1000, 1300, "Victoria Street edge (Elizabeth–Spring)");
within(springM, 850, 1100, "Spring Street edge (Flinders–Victoria)");
within(spencerM, 750, 1050, "Spencer Street edge");
within(areaKm2 * 1e6, 1.9e6, 2.5e6, "area");
for (const [lon, lat] of ring) if (lon < 144.948 || lon > 144.978 || lat < -37.824 || lat > -37.803) throw new Error(`corner outside the expected grid: ${lon}, ${lat}`);
for (const [label, j] of [["SW", SW], ["NW", NW], ["ELT", ELT], ["ELV", ELV], ["SCV", SCV], ["SE", SE]]) {
  if (j.seedGapM > 60) throw new Error(`${label}: the two streets' nearest nodes are ${j.seedGapM.toFixed(0)} m apart — not a junction`);
  if (j.nsSpanM < 80 || j.ewSpanM < 80) throw new Error(`${label}: local fit spans only ${j.nsSpanM.toFixed(0)} m × ${j.ewSpanM.toFixed(0)} m`);
}

const f = (n) => Number(n.toFixed(5));
const feature = {
  type: "Feature",
  properties: {
    contextId: "cbd-hoddle-grid",
    name: "CBD",
    sourceName: "Indicative CBD extent — the Hoddle Grid with the La Trobe–Victoria Street strip east of Elizabeth Street (Spencer, Flinders, Spring, Victoria and Elizabeth Streets)",
    publisher: "Urbanica (derived); boundary streets per Plan Melbourne (Victorian Government) and OpenStreetMap contributors (geometry)",
    sourceUrl: "https://www.planning.vic.gov.au/__data/assets/pdf_file/0025/654550/Plan_Melbourne_2017-2050_Strategy_.pdf",
    schemeClause: "Melbourne Planning Scheme clause 11.03-6L-09 (Hoddle Grid Plan) — figure not machine-readable; this extent is not that plan's Local Area Boundary",
    mapVersion: `OpenStreetMap main API /map extract retrieved ${RETRIEVED_ON}`,
    retrievedOn: RETRIEVED_ON,
    geometryStatus: "indicative_derived",
    derivationMethod: `Approximate six-vertex polygon between six street junctions in OpenStreetMap: Spencer Street × Flinders Street (SW), Spencer Street × La Trobe Street (NW), Elizabeth Street × La Trobe Street, Elizabeth Street × Victoria Street, Spring Street × Victoria Street and Spring Street × Flinders Street (SE). Plan Melbourne 2017–2050 defines the grid of streets making up Melbourne's CBD as bounded by the Yarra River, Spring Street, La Trobe Street and Spencer Street; Flinders Street is the street along the river and is used as the southern edge. On the owner's direction (2026-12-30) the extent also includes the La Trobe–Victoria Street strip east of Elizabeth Street — the area the Hoddle Grid article (a tertiary source citing the Victorian Heritage Database) says is "usually officially included in the CBD" — so the north edge follows Victoria Street from Elizabeth Street to Spring Street. The strip is a wedge that tapers to a point at its eastern end, where the La Trobe and Victoria Street centrelines converge at Spring Street; the Queen Victoria Market's sheds west of Elizabeth Street stay outside (Spencer Street never reaches Victoria Street, so that block has no derivable north-west corner). Each corner is the intersection of least-squares centrelines fitted to every OpenStreetMap node of the two streets within 120 m of their junction (both carriageways averaged). Measured ${Math.round(widthM)} m along Flinders Street, ${Math.round(latrobeWestM)} m along La Trobe Street (Spencer–Elizabeth), ${Math.round(elizabethM)} m along Elizabeth Street, ${Math.round(victoriaM)} m along Victoria Street (Elizabeth–Spring) and ${Math.round(springM)} m along Spring Street (Flinders–Victoria); ${areaKm2.toFixed(2)} km². Checked to contain the Rialto Towers, Melbourne Town Hall, the Hotel Windsor, the Old Melbourne Gaol and the Melbourne City Baths, and to exclude the Queen Victoria Market, the Royal Exhibition Building, Federation Square, Marvel Stadium, Parliament House and the Old Treasury Building. Approximate to about ±25 m; not a statutory, planning-scheme or gazetted boundary.`,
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
    junctions: Object.fromEntries([["SW", SW], ["NW", NW], ["ELT", ELT], ["ELV", ELV], ["SCV", SCV], ["SE", SE]].map(([k, j]) => [k, { point: j.point, seedGapM: Number(j.seedGapM.toFixed(1)), refinementShiftM: Number(j.shiftM.toFixed(1)), nodes: j.nsNodes + j.ewNodes }])),
  };
  writeFileSync(path.join(evidence, `osm-cbd-strip-streets-${RETRIEVED_ON}.json`), `${JSON.stringify(extract)}\n`);
}
log(
  `CBD extent: ${areaKm2.toFixed(2)} km²; Flinders edge ${Math.round(widthM)} m, La Trobe edge (Spencer–Elizabeth) ${Math.round(latrobeWestM)} m, Elizabeth edge ${Math.round(elizabethM)} m, Victoria edge ${Math.round(victoriaM)} m, Spring edge ${Math.round(springM)} m, Spencer edge ${Math.round(spencerM)} m; ` +
    `SW ${SW.point.join(", ")} (seed gap ${SW.seedGapM.toFixed(0)} m), NW ${NW.point.join(", ")} (${NW.seedGapM.toFixed(0)} m), ELT ${ELT.point.join(", ")} (${ELT.seedGapM.toFixed(0)} m), ELV ${ELV.point.join(", ")} (${ELV.seedGapM.toFixed(0)} m), SCV ${SCV.point.join(", ")} (${SCV.seedGapM.toFixed(0)} m), SE ${SE.point.join(", ")} (${SE.seedGapM.toFixed(0)} m); ` +
    `centroid ${centre.map((v) => v.toFixed(5)).join(", ")}`,
);
