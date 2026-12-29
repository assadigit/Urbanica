// Build public/data/transit/{train,tram,bus}-lines.geojson and transit.json:
// the public-transport network view (orchestrator/CONTRACTS-DETAIL.md §3).
// Source: Victoria's GTFS Schedule (Department of Transport and Planning,
// CC BY 4.0), downloaded once and cached. Repeatable; knobs in
// config/city.json under "transit".
//
// Per route, every shape the route's trips use is simplified (Douglas-Peucker
// in metres), clipped to the metropolitan bbox and de-duplicated on shared
// segments, so a route becomes one MultiLineString. Metropolitan train routes
// that share a long name ("Belgrave Line") are merged into one line; V/Line
// train routes are kept apart and flagged `operator: "vline"` (drawn dashed).
// SkyBus is a separate feed that is never read; a route whose name mentions a
// rail replacement is dropped. Geometry outside the bbox is clipped, never
// drawn beyond the metropolis.
//
// Run: node scripts/data/build-transit.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG, ROOT, fetchWithRetry, log } from "./lib/shared.mjs";

const transit = CONFIG.transit;
const [B_WEST, B_SOUTH, B_EAST, B_NORTH] = transit.bboxWgs84;
/** coordinate decimals per mode (5 ≈ 1 m; the bus network is a z14.5 overlay and fits its budget at 4 ≈ 11 m) */
const PRECISION = transit.precision;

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
export const toMetres = ([lng, lat]) => [lng * KX, lat * KY];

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
 * endpoint are chained into lines. Returns an array of [lng, lat][].
 */
export function dedupeSegments(lines, precision = PRECISION.bus) {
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
export function routeGeometry(shapeLines, toleranceM, precision = PRECISION.bus) {
  const processed = shapeLines
    .map((points) => simplify(points, toleranceM))
    .flatMap(clipToBbox)
    .filter((line) => line.length >= 2);
  if (!processed.length) return [];
  return dedupeSegments(processed, precision).filter((line) => line.length >= 2);
}

const round = (v, precision) => Number(v.toFixed(precision));
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Groups GTFS routes into lines: metropolitan trains merge by long name; everything else is one route per line. */
export function groupLines(routes, mode) {
  // CONTRACTS-DETAIL §3.2: trams and buses are named by route_short_name ("96", "200")
  if (mode !== "train") return routes.map((r) => ({ name: r.route_short_name || r.route_long_name, routes: [r], operator: "ptv" }));
  const metro = new Map();
  const lines = [];
  for (const r of routes) {
    if (r.route_type === "2") { lines.push({ name: r.route_long_name, routes: [r], operator: "vline" }); continue; }
    const name = (r.route_long_name || r.route_short_name).trim();
    const existing = metro.get(name);
    if (existing) existing.routes.push(r);
    else { const line = { name, routes: [r], operator: "metro" }; metro.set(name, line); lines.push(line); }
  }
  return lines;
}

/** Whether a GTFS route belongs to a mode's line file (CONTRACTS-DETAIL §3.1). */
export const RAIL_REPLACEMENT = /replacement|replace|rail bus|coach/i;
export function routeAllowed(route, mode) {
  if (RAIL_REPLACEMENT.test(`${route.route_long_name} ${route.route_short_name}`)) return false;
  const type = Number(route.route_type);
  if (mode === "train") return type === 400 || type === 401 || type === 402 || type === 1 || type === 2 || type === 109;
  if (mode === "tram") return type === 0 || type === 900;
  return type === 3 || type === 700 || type === 701 || type === 702;
}

export const slugOf = (line) => (line.operator === "vline" ? `vline-${slug(line.routes[0].route_short_name || line.name)}` : slug(line.name));

// ---- build ------------------------------------------------------------------------
const cache = path.join(ROOT, "node_modules", ".cache", "urbanica-gtfs");
const zip = path.join(cache, "gtfs.zip");
if (!existsSync(zip)) {
  mkdirSync(cache, { recursive: true });
  log(`downloading GTFS Schedule from ${CONFIG.sources.gtfs.url}`);
  const res = await fetchWithRetry(CONFIG.sources.gtfs.url, { tries: 3, waitMs: 30000 });
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
}
const feedDir = path.join(cache, "feed");
if (!existsSync(path.join(feedDir, "1", "routes.txt"))) {
  rmSync(feedDir, { recursive: true, force: true });
  mkdirSync(feedDir, { recursive: true });
  execFileSync("unzip", ["-q", "-o", zip, "-d", feedDir]);
  // only the feeds the modes read are extracted, and only the four tables the
  // build reads are kept (the bus feed's calendar_dates.txt alone is over 1 GB)
  for (const folder of new Set(Object.values(transit.feeds).flat().map(String))) {
    const inner = path.join(feedDir, folder, "google_transit.zip");
    if (!existsSync(inner)) continue;
    execFileSync("unzip", ["-q", "-o", inner, "routes.txt", "trips.txt", "shapes.txt", "stops.txt", "-d", path.join(feedDir, folder)]);
  }
}

const outDir = path.join(ROOT, "public", "data", "transit");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const summary = { lines: {}, stops: {}, files: {} };
for (const [mode, folders] of Object.entries(transit.feeds)) {
  const routes = [];
  const trips = [];
  const shapes = new Map(); // shape_id → [lng, lat][]
  const stopIds = new Set();
  for (const folder of folders) {
    const dir = path.join(feedDir, String(folder));
    const feedRoutes = readGtfsCsv(path.join(dir, "routes.txt")).map((r) => ({ ...r, route_long_name: r.route_long_name ?? "", route_short_name: r.route_short_name ?? "" }));
    const allowed = new Set(feedRoutes.filter((r) => routeAllowed(r, mode)).map((r) => r.route_id));
    routes.push(...feedRoutes.filter((r) => allowed.has(r.route_id)));
    for (const trip of readGtfsCsv(path.join(dir, "trips.txt"))) if (allowed.has(trip.route_id)) trips.push(trip);
    for (const row of readGtfsCsv(path.join(dir, "stops.txt"))) if (row.location_type === "" || row.location_type === "0") stopIds.add(row.parent_station || row.stop_id);
    const feedShapes = new Set(trips.map((t) => t.shape_id));
    const byShape = new Map();
    for (const row of readGtfsCsv(path.join(dir, "shapes.txt"))) {
      if (!feedShapes.has(row.shape_id)) continue;
      let list = byShape.get(row.shape_id);
      if (!list) {
        list = [];
        byShape.set(row.shape_id, list);
      }
      list.push({ seq: Number(row.shape_pt_sequence), p: [Number(row.shape_pt_lon), Number(row.shape_pt_lat)] });
    }
    for (const [id, list] of byShape) shapes.set(id, list.sort((a, b) => a.seq - b.seq).map((o) => o.p));
  }
  const shapesOfRoute = new Map();
  for (const t of trips) {
    let set = shapesOfRoute.get(t.route_id);
    if (!set) {
      set = new Set();
      shapesOfRoute.set(t.route_id, set);
    }
    set.add(t.shape_id);
  }
  const features = [];
  const tolerance = transit.simplifyM[mode];
  for (const line of groupLines(routes, mode)) {
    const shapeLines = line.routes.flatMap((r) => [...(shapesOfRoute.get(r.route_id) ?? [])].map((id) => shapes.get(id)).filter(Boolean));
    const precision = PRECISION[mode];
    const coordinates = routeGeometry(shapeLines, tolerance, precision).map((l) => l.map(([lng, lat]) => [round(lng, precision), round(lat, precision)]));
    if (!coordinates.length) continue;
    // ids are unique within a file: routes that share a name (a route and its
    // variant) get a numbered suffix
    const base = `${mode}-${slugOf(line)}`;
    if (!summary.ids) summary.ids = new Set();
    const used = summary.ids;
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    features.push({
      type: "Feature",
      properties: { id, name: line.name, mode, operator: line.operator, routes: line.routes.map((r) => r.route_id) },
      geometry: { type: "MultiLineString", coordinates },
    });
  }
  const collection = { type: "FeatureCollection", features };
  const text = `${JSON.stringify(collection)}\n`;
  writeFileSync(path.join(outDir, `${mode}-lines.geojson`), text);
  summary.lines[mode] = features.length;
  summary.stops[mode] = stopIds.size;
  summary.files[mode] = { path: `/data/transit/${mode}-lines.geojson`, bytes: Buffer.byteLength(text), features: features.length };
  log(`${mode}: ${features.length} lines, ${stopIds.size} stops, ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`);
}

delete summary.ids; // the running set that keeps ids unique is not metadata
const transitJson = {
  generated: new Date().toISOString(),
  source: { ...CONFIG.sources.gtfs },
  feedDate: CONFIG.sources.gtfs.title.match(/feed of ([^)]+)\)/)?.[1] ?? null,
  bounds: transit.bboxWgs84,
  simplifyM: transit.simplifyM,
  ...summary,
};
writeFileSync(path.join(outDir, "transit.json"), `${JSON.stringify(transitJson, null, 2)}\n`);
log(`wrote ${outDir}`);
