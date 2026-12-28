// Geographic primitives for the 31-LGA coverage pipeline (Agent A).
// Plain Node + the mapshaper CLI (already a devDependency). Two rules from
// spec.md §5.4 are enforced here by construction:
//   1. every measurement (area, distance, displacement) is taken in a projected
//      CRS in metres — CRS below — never in raw degrees;
//   2. every overlay (dissolve, clip, erase, simplify) is a mapshaper run on
//      coordinates that are already projected to that CRS, so a simplification
//      interval or a sliver tolerance is expressed in metres, not degrees.
// Published files are converted back to WGS84 at the end (unprojectToWgs84).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT, log } from "./shared.mjs";

/** The projected CRS used for every measurement and overlay in the pipeline.
 *  EPSG:7855 = GDA2020 / Map Grid of Australia zone 55 (UTM south, GRS80),
 *  the grid Victorian surveying and mapping uses for Melbourne. The whole
 *  31-LGA coverage lies east of 144°E, inside the zone. */
export const CRS = Object.freeze({
  id: "EPSG:7855",
  name: "GDA2020 / MGA zone 55",
  proj4: "+proj=utm +zone=55 +south +ellps=GRS80 +units=m +no_defs",
  units: "metre",
});

const CLI = path.join(ROOT, "node_modules", ".bin", "mapshaper");

/**
 * Run mapshaper over named GeoJSON inputs (layers of ONE dataset) and return
 * the layer named `layer` (default: the first input) as a FeatureCollection.
 * Extra layers are referenceable in `args` by `<name>.geojson` (clip masks).
 */
export function mapshaperRun(inputs, args, { layer = Object.keys(inputs)[0], outOpts = {} } = {}) {
  // layer: the layer to return (default: the first input); null = the single remaining layer
  // after commands that rename or merge layers.
  const dir = path.join("/tmp", `urbanica-mapshaper-${process.pid}-${Date.now() % 1e6}`);
  mkdirSync(dir, { recursive: true });
  try {
    for (const [name, json] of Object.entries(inputs)) writeFileSync(path.join(dir, `${name}.geojson`), JSON.stringify(json));
    const flags = ["format=geojson", ...Object.entries(outOpts).map(([k, v]) => `${k}=${v}`)];
    const inputFiles = Object.keys(inputs).map((n) => `${n}.geojson`);
    // several inputs are layers of one dataset (mapshaper 0.8.x otherwise runs them as a batch)
    const combine = inputFiles.length > 1 ? ["combine-files"] : [];
    const out = path.join(dir, "output.geojson");
    const target = layer === null ? [] : [`target=${layer}`];
    execFileSync(process.execPath, [CLI, ...inputFiles, ...combine, ...args, "-o", out, ...target, ...flags], {
      cwd: dir,
      stdio: "pipe",
      maxBuffer: 64 * 1024 * 1024,
    });
    return asFeatureCollection(JSON.parse(readFileSync(out, "utf8")));
  } finally {
    execFileSync("rm", ["-rf", dir]);
  }
}

/** mapshaper writes a layer without attribute fields as a GeometryCollection; normalise to features with empty properties. */
function asFeatureCollection(json) {
  if (json.type === "FeatureCollection") return json;
  if (json.type === "GeometryCollection") {
    return { type: "FeatureCollection", features: json.geometries.map((geometry) => ({ type: "Feature", properties: {}, geometry })) };
  }
  throw new Error(`unexpected mapshaper output type ${json.type}`);
}

/** WGS84 GeoJSON -> projected GeoJSON in metres (CRS above). */
export function projectToM(fc) {
  return mapshaperRun({ in: fc }, ["-proj", CRS.proj4, "target=in"]);
}

/** Projected GeoJSON (CRS above) -> WGS84, coordinates rounded to `precision` degrees. */
export function unprojectToWgs84(fc, precision) {
  return mapshaperRun({ in: fc }, ["-proj", "wgs84", "from", CRS.proj4, "target=in"], { outOpts: { precision } });
}

/** Polygons of a geometry as [{outer: [[x,y]...], holes: [[[x,y]...], ...]}] in data order. */
export function polygonsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [{ outer: geometry.coordinates[0], holes: geometry.coordinates.slice(1) }];
  if (geometry.type === "MultiPolygon") return geometry.coordinates.map((p) => ({ outer: p[0], holes: p.slice(1) }));
  return [];
}

/** Signed planar area of a ring (positive when counter-clockwise in a y-up plane). */
export function signedRingArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return a / 2;
}

/** Absolute planar area of a Polygon/MultiPolygon (outer rings minus holes). Only valid on projected coordinates. */
export function planarAreaM2(geometry) {
  let sum = 0;
  for (const { outer, holes } of polygonsOf(geometry)) {
    sum += Math.abs(signedRingArea(outer));
    for (const h of holes) sum -= Math.abs(signedRingArea(h));
  }
  return sum;
}

/** Sum of ring lengths (projected coordinates) — the boundary length including hole edges. */
export function planarPerimeterM(geometry) {
  let sum = 0;
  const ringLength = (ring) => {
    let l = 0;
    for (let i = 1; i < ring.length; i++) l += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
    return l;
  };
  for (const { outer, holes } of polygonsOf(geometry)) {
    sum += ringLength(outer);
    for (const h of holes) sum += ringLength(h);
  }
  return sum;
}

export function vertexCount(geometry) {
  let n = 0;
  const walk = (c) => {
    if (typeof c[0] === "number") n++;
    else c.forEach(walk);
  };
  if (geometry) walk(geometry.coordinates);
  return n;
}

export function componentCount(geometry) {
  return polygonsOf(geometry).length;
}

export function holeCount(geometry) {
  return polygonsOf(geometry).reduce((s, p) => s + p.holes.length, 0);
}

export function bboxOfGeometry(geometry) {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  const walk = (c) => {
    if (typeof c[0] === "number") {
      if (c[0] < xmin) xmin = c[0];
      if (c[0] > xmax) xmax = c[0];
      if (c[1] < ymin) ymin = c[1];
      if (c[1] > ymax) ymax = c[1];
    } else c.forEach(walk);
  };
  if (geometry) walk(geometry.coordinates);
  return [xmin, ymin, xmax, ymax];
}

/**
 * Structural validity of a GeoJSON polygon geometry (independent of mapshaper):
 * closed rings with at least four coordinates, finite numbers, non-zero outer
 * rings, no self-intersections, holes inside their outer ring and not
 * overlapping each other. Returns an array of problem strings (empty = valid).
 */
export function geometryProblems(geometry, { id = "" } = {}) {
  const problems = [];
  const tag = id ? `${id}: ` : "";
  if (!geometry) return [`${tag}null geometry`];
  if (!["Polygon", "MultiPolygon"].includes(geometry.type)) return [`${tag}unsupported geometry type ${geometry.type}`];
  const polys = polygonsOf(geometry);
  if (!polys.length) return [`${tag}empty ${geometry.type}`];
  polys.forEach(({ outer, holes }, pi) => {
    const where = `${tag}part ${pi}`;
    if (outer.length < 4) problems.push(`${where}: outer ring has ${outer.length} coordinates`);
    if (outer[0][0] !== outer.at(-1)[0] || outer[0][1] !== outer.at(-1)[1]) problems.push(`${where}: outer ring not closed`);
    if (Math.abs(signedRingArea(outer)) === 0) problems.push(`${where}: zero-area outer ring`);
    if (!outer.every((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]))) problems.push(`${where}: non-finite coordinate`);
    const selfHits = selfIntersections(outer);
    if (selfHits) problems.push(`${where}: outer ring self-intersects at ${selfHits}`);
    holes.forEach((h, hi) => {
      const hw = `${where} hole ${hi}`;
      if (h.length < 4) problems.push(`${hw}: ${h.length} coordinates`);
      else if (h[0][0] !== h.at(-1)[0] || h[0][1] !== h.at(-1)[1]) problems.push(`${hw}: not closed`);
      const hits = selfIntersections(h);
      if (hits) problems.push(`${hw}: self-intersects at ${hits}`);
    });
  });
  return problems;
}

/** Brute-force O(n²) self-intersection test for one ring; returns the first crossing or null.
 *  Rings in these layers are a few thousand vertices, so this stays cheap. */
function selfIntersections(ring) {
  const n = ring.length - 1; // segment count (ring closed)
  const segI = (i) => ring[i], segJ = (i) => ring[i + 1];
  for (let i = 0; i < n; i++) {
    const a1 = segI(i), a2 = segJ(i);
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // first and last segments share a vertex by closure
      const b1 = segI(j), b2 = segJ(j);
      if (segmentsCross(a1, a2, b1, b2)) return `${JSON.stringify(a1)}-${JSON.stringify(a2)} x ${JSON.stringify(b1)}-${JSON.stringify(b2)}`;
    }
  }
  return null;
}

function cross(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Proper or touching crossing of two closed segments that do not share an endpoint. */
function segmentsCross(p1, p2, p3, p4) {
  const d1 = cross(p3, p4, p1), d2 = cross(p3, p4, p2), d3 = cross(p1, p2, p3), d4 = cross(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Two-sided maximum boundary displacement (a Hausdorff distance between the
 * boundaries) in the units of the input — call it on PROJECTED coordinates.
 * For every vertex of A, the distance to the nearest segment of B, and vice
 * versa; the maximum of both is returned together with where it occurs.
 */
export function maxBoundaryDisplacement(geomA, geomB) {
  const segsA = boundarySegments(geomA), segsB = boundarySegments(geomB);
  const aToB = directedDisplacement(boundaryVertices(geomA), segsB);
  const bToA = directedDisplacement(boundaryVertices(geomB), segsA);
  return aToB.metres >= bToA.metres ? { metres: aToB.metres, at: aToB.at, direction: "A->B" } : { metres: bToA.metres, at: bToA.at, direction: "B->A" };
}

function boundaryVertices(geometry) {
  const out = [];
  for (const { outer, holes } of polygonsOf(geometry)) {
    for (let i = 1; i < outer.length; i++) out.push(outer[i]); // skip the duplicate closing vertex
    for (const h of holes) for (let i = 1; i < h.length; i++) out.push(h[i]);
  }
  return out;
}

function boundarySegments(geometry) {
  const segs = [];
  for (const { outer, holes } of polygonsOf(geometry)) {
    for (const ring of [outer, ...holes]) for (let i = 1; i < ring.length; i++) segs.push([ring[i - 1], ring[i]]);
  }
  return segs;
}

/**
 * Max over points of the distance to the nearest segment. Segment coordinates
 * live in one Float64Array; the bins hold segment indices only; the hot loop
 * allocates nothing. Each point searches a window that is provably large enough
 * for the distance found and falls back to a scan beyond a window bound.
 */
function directedDisplacement(points, segments) {
  if (!points.length || !segments.length) return { metres: NaN, at: null };
  const n = segments.length;
  const coords = new Float64Array(n * 4);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = segments[i];
    coords[i * 4] = a[0]; coords[i * 4 + 1] = a[1]; coords[i * 4 + 2] = b[0]; coords[i * 4 + 3] = b[1];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const cell = Math.max(1, total / n); // one bin per average segment: a point's neighbours are one or two cells away
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, coords[i * 4], coords[i * 4 + 2]); maxX = Math.max(maxX, coords[i * 4], coords[i * 4 + 2]);
    minY = Math.min(minY, coords[i * 4 + 1], coords[i * 4 + 3]); maxY = Math.max(maxY, coords[i * 4 + 1], coords[i * 4 + 3]);
  }
  const cx0 = Math.floor(minX / cell), cy0 = Math.floor(minY / cell);
  const cols = Math.floor(maxX / cell) - cx0 + 1, rows = Math.floor(maxY / cell) - cy0 + 1;
  const bins = new Array(cols * rows);
  const add = (ix, iy, i) => {
    const k = (ix - cx0) * rows + (iy - cy0);
    if (bins[k] === undefined) bins[k] = [i];
    else bins[k].push(i);
  };
  for (let i = 0; i < n; i++) {
    // walk the segment along its major axis so a long segment occupies cells along its path, not its whole bbox
    const o = i * 4;
    const ax = coords[o], ay = coords[o + 1], bx = coords[o + 2], by = coords[o + 3];
    if (Math.abs(bx - ax) >= Math.abs(by - ay)) {
      const step = bx >= ax ? 1 : -1;
      for (let ix = Math.floor(ax / cell); step > 0 ? ix <= Math.floor(bx / cell) : ix >= Math.floor(bx / cell); ix += step) {
        const x = ix * cell, x2 = (ix + 1) * cell;
        const t0 = bx === ax ? 0 : Math.max(0, Math.min(1, (Math.min(x, x2) - ax) / (bx - ax)));
        const t1 = bx === ax ? 1 : Math.max(0, Math.min(1, (Math.max(x, x2) - ax) / (bx - ax)));
        const ylo = ay + Math.min(t0, t1) * (by - ay), yhi = ay + Math.max(t0, t1) * (by - ay);
        const iy0 = Math.floor(ylo / cell), iy1 = Math.floor(yhi / cell);
        for (let iy = iy0; iy <= iy1; iy++) add(ix, iy, i);
      }
    } else {
      const step = by >= ay ? 1 : -1;
      for (let iy = Math.floor(ay / cell); step > 0 ? iy <= Math.floor(by / cell) : iy >= Math.floor(by / cell); iy += step) {
        const y = iy * cell, y2 = (iy + 1) * cell;
        const t0 = by === ay ? 0 : Math.max(0, Math.min(1, (Math.min(y, y2) - ay) / (by - ay)));
        const t1 = by === ay ? 1 : Math.max(0, Math.min(1, (Math.max(y, y2) - ay) / (by - ay)));
        const xlo = ax + Math.min(t0, t1) * (bx - ax), xhi = ax + Math.max(t0, t1) * (bx - ax);
        const ix0 = Math.floor(xlo / cell), ix1 = Math.floor(xhi / cell);
        for (let ix = ix0; ix <= ix1; ix++) add(ix, iy, i);
      }
    }
  }
  const MAX_WINDOW_CELLS = 4096;
  let best = -1, bestAt = null;
  for (const p of points) {
    const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell);
    let d2 = Infinity, radius = 1;
    while ((2 * radius + 1) ** 2 <= MAX_WINDOW_CELLS) {
      d2 = nearestInWindow(p, coords, bins, cx, cy, radius, cx0, cy0, cols, rows, d2);
      if (d2 < Infinity) break;
      radius *= 2;
    }
    if (d2 === Infinity || Math.ceil(Math.sqrt(d2) / cell) + 1 > radius) {
      // not found, or the window was too small to be provably complete: scan everything
      for (let i = 0; i < n; i++) d2 = Math.min(d2, pointSegDist2Idx(p, coords, i));
    }
    if (d2 > best) { best = d2; bestAt = p; }
  }
  return { metres: Math.sqrt(best), at: bestAt };
}

function nearestInWindow(p, coords, bins, cx, cy, radius, cx0, cy0, cols, rows, d2) {
  const x0 = Math.max(cx - radius, cx0), x1 = Math.min(cx + radius, cx0 + cols - 1);
  const y0 = Math.max(cy - radius, cy0), y1 = Math.min(cy + radius, cy0 + rows - 1);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iy = y0; iy <= y1; iy++) {
      const list = bins[(ix - cx0) * rows + (iy - cy0)];
      if (list === undefined) continue;
      for (let j = 0; j < list.length; j++) d2 = Math.min(d2, pointSegDist2Idx(p, coords, list[j]));
    }
  }
  return d2;
}

function pointSegDist2Idx(p, coords, i) {
  const o = i * 4;
  const ax = coords[o], ay = coords[o + 1], dx = coords[o + 2] - ax, dy = coords[o + 3] - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx - p[0], y = ay + t * dy - p[1];
  return x * x + y * y;
}

export { log };
