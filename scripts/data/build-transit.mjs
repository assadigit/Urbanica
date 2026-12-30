// Build public/data/transit/{train,tram,bus}-lines.geojson and transit.json:
// the public-transport network view (orchestrator/CONTRACTS-DETAIL.md section 3).
// Source: Victoria's GTFS Schedule (Department of Transport and Planning,
// CC BY 4.0), downloaded once into the cache and reused. Repeatable; knobs in
// config/city.json under "transit".
//
// Per route, every shape the route's trips use is simplified (Douglas-Peucker
// in metres), clipped to the metropolitan bounding box (the bbox of the
// metro-boundary file — no point beyond the metropolis) and de-duplicated on a
// grid of `precision` decimals, so a route becomes one MultiLineString.
// Metropolitan train routes that share a long name ("Belgrave Line") merge
// into one line; V/Line routes stay one feature each and carry
// operator "V/Line" (drawn dashed); rail-replacement routes are dropped by
// name. Train colours come from the GTFS route_color field; tram and bus
// carry the contract section 7 tokens.
//
// Run: node scripts/data/build-transit.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG, ROOT, fetchWithRetry, log } from "./lib/shared.mjs";

const transit = CONFIG.transit;
const GTFS = CONFIG.sources.gtfs;
const [B_WEST, B_SOUTH, B_EAST, B_NORTH] = (() => {
  const metro = JSON.parse(readFileSync(path.join(ROOT, transit.metroBoundary), "utf8")).features[0].geometry;
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (coords) => {
    for (const c of coords) {
      if (typeof c[0] === "number") {
        if (c[0] < b[0]) b[0] = c[0];
        if (c[1] < b[1]) b[1] = c[1];
        if (c[0] > b[2]) b[2] = c[0];
        if (c[1] > b[3]) b[3] = c[1];
      } else walk(c);
    }
  };
  walk(metro.coordinates);
  return b;
})();

/** Reads a GTFS CSV into objects (handles the byte-order mark and quoted commas). */
export function readGtfsCsv(file) {
  const text = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = ""; rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.filter((r) => r.length === header.length && r.some((v) => v !== "")).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

/** Local metres for Douglas-Peucker: equirectangular about the metro centre. */
const LAT0 = (B_SOUTH + B_NORTH) / 2;
const KX = (Math.PI / 180) * 6371008.8 * Math.cos((LAT0 * Math.PI) / 180);
const KY = (Math.PI / 180) * 6371008.8;
const toMetres = ([lng, lat]) => [lng * KX, lat * KY];

/** Douglas-Peucker on [lng, lat] points with a tolerance in metres. */
export function simplify(points, toleranceM) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const sq = toleranceM * toleranceM;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = toMetres(points[a]);
    const [bx, by] = toMetres(points[b]);
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let best = -1;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = toMetres(points[i]);
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = ax + t * dx - px;
      const ey = ay + t * dy - py;
      const d = ex * ex + ey * ey;
      if (d > best) { best = d; index = i; }
    }
    if (best > sq && index > 0) { keep[index] = 1; stack.push([a, index], [index, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

/** Keeps the parts of a line inside the bbox (points on the boundary stay). */
export function clipToBbox(points) {
  const inside = ([lng, lat]) => lng >= B_WEST && lng <= B_EAST && lat >= B_SOUTH && lat <= B_NORTH;
  const parts = [];
  let run = [];
  for (const p of points) {
    if (inside(p)) run.push(p);
    else if (run.length) { parts.push(run); run = []; }
  }
  if (run.length) parts.push(run);
  return parts;
}

/**
 * De-duplicates the segments of a route's shapes: a segment (rounded
 * endpoints, either direction) is drawn once. Kept segments that share an
 * endpoint are chained into lines.
 */
export function dedupeSegments(lines, precision) {
  const seen = new Set();
  const kept = [];
  const key = (a, b) => {
    const ka = `${a[0].toFixed(precision)},${a[1].toFixed(precision)}`;
    const kb = `${b[0].toFixed(precision)},${b[1].toFixed(precision)}`;
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const k = key(line[i], line[i + 1]);
      if (seen.has(k)) continue;
      seen.add(k);
      kept.push([line[i], line[i + 1]]);
    }
  }
  const out = [];
  for (const [a, b] of kept) {
    const last = out[out.length - 1];
    if (last && last[last.length - 1][0] === a[0] && last[last.length - 1][1] === a[1]) last.push(b);
    else out.push([a, b]);
  }
  return out;
}

/** Shapes of one route → simplified, clipped, de-duplicated lines; empty when nothing is inside the bbox. */
export function routeGeometry(shapeLines, toleranceM, precision) {
  const processed = shapeLines
    .map((points) => simplify(points, toleranceM))
    .flatMap(clipToBbox)
    .filter((line) => line.length >= 2);
  if (!processed.length) return [];
  return dedupeSegments(processed, precision).filter((line) => line.length >= 2);
}

const round = (v, precision) => Number(v.toFixed(precision));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Groups GTFS routes into lines: metropolitan trains merge by long name; everything else is one route per line. */
export function groupLines(routes, mode) {
  if (mode !== "train") return routes.map((r) => ({ name: r.route_short_name || r.route_long_name, routes: [r], vline: false }));
  const metro = new Map();
  const lines = [];
  for (const r of routes) {
    if (Number(r.route_type) !== 400) { lines.push({ name: r.route_long_name || r.route_short_name, routes: [r], vline: true }); continue; }
    const name = (r.route_long_name || r.route_short_name).trim();
    const existing = metro.get(name);
    if (existing) existing.routes.push(r);
    else { const line = { name, routes: [r], vline: false }; metro.set(name, line); lines.push(line); }
  }
  return lines;
}

/** Whether a GTFS route belongs to a mode's line file (contract section 3: rail replacement removed by name). */
export const RAIL_REPLACEMENT = new RegExp(transit.excludeRouteName, "i");
export function routeAllowed(route, mode) {
  if (RAIL_REPLACEMENT.test(`${route.route_long_name} ${route.route_short_name}`)) return false;
  return transit.routeTypes[mode].includes(Number(route.route_type));
}

// ---- download + extract once ---------------------------------------------------
const cache = path.resolve(ROOT, transit.cacheDir);
const zip = path.join(cache, "gtfs.zip");
if (!existsSync(zip)) {
  mkdirSync(cache, { recursive: true });
  log(`downloading GTFS Schedule from ${GTFS.url}`);
  const res = await fetchWithRetry(GTFS.url, { tries: 3, waitMs: 30000 });
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
}
const feedDir = path.join(cache, "feed");
const TABLES = ["routes.txt", "trips.txt", "shapes.txt", "stops.txt"];
const feedsUsed = [...new Set(Object.values(transit.feeds).flat().map(String))];
let extractNeeded = !existsSync(path.join(feedDir, feedsUsed[0], "routes.txt"));
if (!extractNeeded) extractNeeded = feedsUsed.some((f) => !existsSync(path.join(feedDir, f, "routes.txt")));
if (extractNeeded) {
  rmSync(feedDir, { recursive: true, force: true });
  mkdirSync(feedDir, { recursive: true });
  execFileSync("unzip", ["-q", "-o", zip, "-d", feedDir]);
  // only the tables the build reads are extracted from the inner feeds (the
  // bus feed's stop_times.txt alone is over 500 MB)
  for (const folder of feedsUsed) {
    const inner = path.join(feedDir, folder, "google_transit.zip");
    if (!existsSync(inner)) throw new Error(`feed ${folder} missing from the GTFS archive`);
    execFileSync("unzip", ["-q", "-o", inner, ...TABLES, "-d", path.join(feedDir, folder)]);
  }
}

// ---- build -----------------------------------------------------------------------
const outDir = path.join(ROOT, "public", "data", "transit");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const summary = { lines: {}, stops: {}, files: {} };
const usedIds = new Set();
for (const [mode, folders] of Object.entries(transit.feeds)) {
  const routes = [];
  const trips = [];
  const shapes = new Map(); // shape_id → [lng, lat][]
  const stopRows = [];
  for (const folder of folders) {
    const dir = path.join(feedDir, String(folder));
    const feedRoutes = readGtfsCsv(path.join(dir, "routes.txt")).map((r) => ({ ...r, route_long_name: r.route_long_name ?? "", route_short_name: r.route_short_name ?? "" }));
    const allowed = new Set(feedRoutes.filter((r) => routeAllowed(r, mode)).map((r) => r.route_id));
    routes.push(...feedRoutes.filter((r) => allowed.has(r.route_id)));
    for (const trip of readGtfsCsv(path.join(dir, "trips.txt"))) if (allowed.has(trip.route_id)) trips.push(trip);
    // the stop count of the mode: stations (location_type 1) for trains,
    // platforms (location_type 0 or empty) for trams and buses, inside the box
    const unit = transit.gtfsStopUnit[mode];
    stopRows.push(...readGtfsCsv(path.join(dir, "stops.txt")).filter((row) => {
      const type = row.location_type ?? "";
      if (unit === "station" ? type !== "1" : !(type === "" || type === "0")) return false;
      const lon = Number(row.stop_lon);
      const lat = Number(row.stop_lat);
      return lon >= B_WEST && lon <= B_EAST && lat >= B_SOUTH && lat <= B_NORTH;
    }));
    const feedShapes = new Set(trips.map((t) => t.shape_id));
    const byShape = new Map();
    for (const row of readGtfsCsv(path.join(dir, "shapes.txt"))) {
      if (!feedShapes.has(row.shape_id)) continue;
      let list = byShape.get(row.shape_id);
      if (!list) { list = []; byShape.set(row.shape_id, list); }
      list.push({ seq: Number(row.shape_pt_sequence), p: [Number(row.shape_pt_lon), Number(row.shape_pt_lat)] });
    }
    for (const [id, list] of byShape) shapes.set(id, list.sort((a, b) => a.seq - b.seq).map((o) => o.p));
  }
  const shapesOfRoute = new Map();
  for (const t of trips) {
    let set = shapesOfRoute.get(t.route_id);
    if (!set) { set = new Set(); shapesOfRoute.set(t.route_id, set); }
    set.add(t.shape_id);
  }
  const features = [];
  const tolerance = transit.simplifyM[mode];
  const precision = transit.precision[mode];
  const routeColour = (r) => (r.route_color && /^[0-9A-Fa-f]{6}$/.test(r.route_color) ? `#${r.route_color.toLowerCase()}` : transit.colours.trainFallback);
  for (const line of groupLines(routes, mode)) {
    const shapeLines = line.routes.flatMap((r) => [...(shapesOfRoute.get(r.route_id) ?? [])].map((id) => shapes.get(id)).filter(Boolean));
    const coordinates = routeGeometry(shapeLines, tolerance, precision).map((l) => l.map(([lng, lat]) => [round(lng, precision), round(lat, precision)]));
    if (!coordinates.length) continue;
    // ids are unique within a file: routes that share a name get a numbered suffix
    const base = `${mode}-${line.vline ? `vline-${slug(line.routes[0].route_short_name || line.name)}` : slug(line.name)}`;
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    usedIds.add(id);
    const properties =
      mode === "train"
        ? { id, name: line.name, colour: routeColour(line.routes[0]), operator: line.vline ? transit.operators.vline : transit.operators.metro }
        : { id, name: line.name, colour: transit.colours[mode] };
    features.push({ type: "Feature", properties, geometry: { type: "MultiLineString", coordinates } });
  }
  const collection = { type: "FeatureCollection", features };
  const text = `${JSON.stringify(collection)}\n`;
  writeFileSync(path.join(outDir, `${mode}-lines.geojson`), text);
  summary.lines[mode] = features.length;
  summary.stops[mode] = stopRows.length;
  summary.files[mode] = { path: `/data/transit/${mode}-lines.geojson`, bytes: Buffer.byteLength(text), features: features.length };
  log(`${mode}: ${features.length} lines, ${stopRows.length} GTFS stops in the box, ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`);
}

const transitJson = {
  generated: new Date().toISOString(),
  gtfsRelease: GTFS.dataDate,
  licence: GTFS.licence,
  counts: { train: summary.lines.train, tram: summary.lines.tram, bus: summary.lines.bus },
  stopCounts: { train: summary.stops.train, tram: summary.stops.tram, bus: summary.stops.bus },
  source: { publisher: GTFS.publisher, title: GTFS.title, url: GTFS.url, catalog: GTFS.catalog, licenceUrl: GTFS.licenceUrl },
  bounds: [B_WEST, B_SOUTH, B_EAST, B_NORTH].map((v) => Number(v.toFixed(5))),
  simplifyM: transit.simplifyM,
  precision: transit.precision,
  files: summary.files,
};
writeFileSync(path.join(outDir, "transit.json"), `${JSON.stringify(transitJson, null, 1)}\n`);

// ---- contract budgets (section 3 targets + section 6 largest-file budget) -------
const totalBytes = Object.values(summary.files).reduce((sum, f) => sum + f.bytes, 0);
if (totalBytes > transit.budgets.maxBytes) throw new Error(`transit files ${totalBytes} bytes exceed ${transit.budgets.maxBytes}`);
for (const [mode, file] of Object.entries(summary.files)) {
  if (file.bytes > transit.budgets[mode]) throw new Error(`${mode}-lines.geojson ${file.bytes} bytes exceed ${transit.budgets[mode]}`);
  if (file.bytes > transit.budgets.maxFileBytes) throw new Error(`${mode}-lines.geojson ${file.bytes} bytes exceed the largest-file budget ${transit.budgets.maxFileBytes}`);
}
for (const [mode, min] of Object.entries(transit.minLines)) {
  if (summary.lines[mode] < min) throw new Error(`${summary.lines[mode]} ${mode} lines is below the ${min} floor`);
}
log(`wrote ${outDir} (${totalBytes} bytes)`);
