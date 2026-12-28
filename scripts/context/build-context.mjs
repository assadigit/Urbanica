// Build public/data/strategic-centres.geojson (CONTRACTS §4.2) and, when a verified
// source exists, public/data/central-city-context.geojson (§4.1).
// Plain Node (>= 24), no dependencies. Run: node scripts/context/build-context.mjs
//                              optional: --evidence docs/progress/evidence/D-CONTEXT-DATA
//
// Centre list = Plan for Victoria (written plan, "About the legend symbols",
// https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/Final-Plan-for-Victoria-For-Web.pdf):
// "The metropolitan activity centres are Box Hill (Suburban Rail Loop East Precinct),
//  Broadmeadows, Cloverton (future), Cobblebank (future), Dandenong, Epping, Footscray,
//  Fountain Gate-Narre Warren, Frankston, Ringwood and Sunshine." plus "Melbourne central city".
//
// Coordinate method (recorded per feature): point-on-surface (pole of inaccessibility on a
// grid, i.e. the interior point farthest from the boundary) of the adopted Activity Centre
// Zone polygons (Vicmap Planning PLAN_ZONE, zone_code ACZ1) of the planning scheme that
// contains the centre. Centres without an adopted activity-centre zone polygon in Vicmap
// Planning are NOT published (see docs/CONTEXT-SOURCES.md); no coordinate is guessed.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const OUT_DIR = path.join(ROOT, "public", "data");
const EVIDENCE_DIR = process.argv.includes("--evidence") ? process.argv[process.argv.indexOf("--evidence") + 1] : null;
const PLAN_ZONE_URL = "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Planning/FeatureServer/3/query";
const PLAN_ZONE_META_URL = "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Planning/FeatureServer/3";
const LOCALITY_URL = "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Admin/FeatureServer/11/query";
const PFV_SOURCE = "Plan for Victoria (Victorian Government, 2025) — written plan, legend table 'Metropolitan activity centre'";
const PFV_URL = "https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/Final-Plan-for-Victoria-For-Web.pdf";
const PFV_DATE = "2025-03";
const UA = "Urbanica-context-build/1.0 (+https://github.com/assadigit/Urbanica)";

// Published centres. `lga` is the Vicmap `lga` value of the ACZ polygons; `localityName`
// (optional) keeps only polygons whose bounding-box centre lies inside that bounded locality.
// Scheme versions as listed by the planning schemes API on 2026-12-28 UTC (amendment / gazettal).
// `zoneCode` is the Vicmap zone_code of the schedule that applies to the centre (the LGA's
// other ACZ schedule, if any, belongs to a different, non-MAC centre — e.g. Casey ACZ1 is
// Cranbourne, ACZ2 is Fountain Gate-Narre Warren). `localityName` is used only for the
// locality cross-check recorded in the evidence file, never to pick coordinates.
const CENTRES = [
  { centreId: "epping", name: "Epping", lga: "WHITTLESEA", zoneCode: "ACZ1", scheme: "Whittlesea", schemeVersion: "GC327, gazetted 21/12/2026", localityName: "EPPING" },
  { centreId: "footscray", name: "Footscray", lga: "MARIBYRNONG", zoneCode: "ACZ1", scheme: "Maribyrnong", schemeVersion: "GC327, gazetted 21/12/2026", localityName: "FOOTSCRAY" },
  { centreId: "frankston", name: "Frankston", lga: "FRANKSTON", zoneCode: "ACZ1", scheme: "Frankston", schemeVersion: "GC327, gazetted 21/12/2026", localityName: "FRANKSTON" },
  { centreId: "fountain-gate-narre-warren", name: "Fountain Gate-Narre Warren", lga: "CASEY", zoneCode: "ACZ2", scheme: "Casey", schemeVersion: "VC330, gazetted 15/12/2026", localityName: "NARRE WARREN" },
  { centreId: "ringwood", name: "Ringwood", lga: "MAROONDAH", zoneCode: "ACZ1", scheme: "Maroondah", schemeVersion: "GC327, gazetted 21/12/2026", localityName: "RINGWOOD" },
  { centreId: "sunshine", name: "Sunshine", lga: "BRIMBANK", zoneCode: "ACZ1", scheme: "Brimbank", schemeVersion: "VC330, gazetted 15/12/2026", localityName: "SUNSHINE" },
];
const CENTRAL_CITY = { centreId: "melbourne-central-city", name: "Melbourne central city", localityName: "MELBOURNE" };

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);
const round = (v) => Number(v.toFixed(5));
const R = 6378137;
const rad = Math.PI / 180;

async function getJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function query(baseUrl, params) {
  const q = new URLSearchParams({ ...params, f: "geojson", outSR: "4326", resultRecordCount: "2000" });
  const url = `${baseUrl}?${q}`;
  const page = await getJson(url);
  const features = page.features ?? [];
  if (features.length >= 2000) throw new Error(`page full (>=2000) — pagination needed for ${url}`);
  return { url, features };
}

// ---- geometry helpers (WGS84; distances in metres via local equirectangular scale) ----
function ringsOf(geometry) {
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  throw new Error(`unsupported geometry ${geometry.type}`);
}
function inRing(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function insideGeom(geometry, x, y) {
  const rings = ringsOf(geometry);
  if (!inRing(rings[0], x, y)) return false;
  for (let i = 1; i < rings.length; i++) if (inRing(rings[i], x, y)) return false;
  return true;
}
function bboxOf(geometries) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const g of geometries)
    for (const ring of ringsOf(g))
      for (const [x, y] of ring) {
        if (x < b[0]) b[0] = x;
        if (y < b[1]) b[1] = y;
        if (x > b[2]) b[2] = x;
        if (y > b[3]) b[3] = y;
      }
  return b;
}
function segDistM(px, py, ax, ay, bx, by, kx, ky) {
  // project lon/lat to local metres (equirectangular about the dataset mean latitude)
  const X0 = ax * kx, Y0 = ay * ky, X1 = bx * kx, Y1 = by * ky, X = px * kx, Y = py * ky;
  const dx = X1 - X0, dy = Y1 - Y0;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((X - X0) * dx + (Y - Y0) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  const ex = X - (X0 + t * dx), ey = Y - (Y0 + t * dy);
  return Math.sqrt(ex * ex + ey * ey);
}
/** Pole of inaccessibility of a set of polygons: the grid interior point farthest from any edge. */
export function pointOnSurface(geometries) {
  const b = bboxOf(geometries);
  const kx = R * rad * Math.cos(((b[1] + b[3]) / 2) * rad);
  const ky = R * rad;
  const segs = [];
  for (const g of geometries) for (const ring of ringsOf(g)) for (let i = 0; i < ring.length - 1; i++) segs.push([ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]]);
  const clearance = (x, y) => {
    if (!geometries.some((g) => insideGeom(g, x, y))) return -1;
    let m = Infinity;
    for (const s of segs) {
      const d = segDistM(x, y, s[0], s[1], s[2], s[3], kx, ky);
      if (d < m) m = d;
    }
    return m;
  };
  let best = null;
  let box = b;
  for (const [n, shrink] of [
    [160, 1],
    [120, 0.08],
    [80, 0.008],
  ]) {
    const [x0, y0, x1, y1] = box;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * j) / n;
        const c = clearance(x, y);
        if (c > 0 && (!best || c > best.c)) best = { x, y, c };
      }
    if (!best) throw new Error("no interior point found");
    const w = ((b[2] - b[0]) * shrink) / 2, h = ((b[3] - b[1]) * shrink) / 2;
    box = [best.x - w, best.y - h, best.x + w, best.y + h];
  }
  return { point: [round(best.x), round(best.y)], clearanceM: Math.round(best.c) };
}

const retrievedOn = new Date().toISOString().slice(0, 10);

// ---- 1. sources ----
log("fetching Vicmap Planning PLAN_ZONE metadata");
const zoneMeta = await getJson(`${PLAN_ZONE_META_URL}?f=json`);
const zoneLastEdit = zoneMeta.editingInfo?.lastEditDate ? new Date(zoneMeta.editingInfo.lastEditDate).toISOString() : null;
log("fetching Activity Centre Zone polygons");
const acz = await query(PLAN_ZONE_URL, { where: "zone_code LIKE 'ACZ%'", outFields: "*" });
log(`ACZ features: ${acz.features.length}`);
log("fetching Vicmap Admin locality polygons (MELBOURNE and centre localities)");
const localityNames = [...new Set([...CENTRES.map((c) => c.localityName), CENTRAL_CITY.localityName])];
const loc = await query(LOCALITY_URL, { where: localityNames.map((n) => `locality_name='${n}'`).join(" OR "), outFields: "*" });
log(`locality features: ${loc.features.length}`);
const localities = (name) => loc.features.filter((f) => f.properties.locality_name === name);

const bboxCentre = (g) => {
  const b = bboxOf([g]);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
};
const diagM = (b) => {
  const kx = R * rad * Math.cos(((b[1] + b[3]) / 2) * rad), ky = R * rad;
  return Math.hypot((b[2] - b[0]) * kx, (b[3] - b[1]) * ky);
};

// ---- 2. centre points ----
const features = [];
const evidence = { generatedAt: new Date().toISOString(), sources: { planZone: { url: acz.url, featureCount: acz.features.length, lastEditDate: zoneLastEdit }, locality: { url: loc.url, featureCount: loc.features.length } }, centres: [] };
for (const c of CENTRES) {
  const polys = acz.features.filter((f) => f.properties.lga === c.lga && f.properties.zone_code === c.zoneCode);
  const total = polys.length;
  if (!polys.length) {
    evidence.centres.push({ centreId: c.centreId, status: "omitted", reason: `no ${c.zoneCode} polygon` });
    log(`OMIT ${c.name}: no Activity Centre Zone polygon`);
    continue;
  }
  // locality cross-check (evidence only): which gazetted localities contain the polygon centres
  const cb = bboxOf(polys.map((p) => p.geometry));
  const xurl = `${LOCALITY_URL}?${new URLSearchParams({ geometry: JSON.stringify({ xmin: cb[0] - 0.02, ymin: cb[1] - 0.02, xmax: cb[2] + 0.02, ymax: cb[3] + 0.02, spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", where: "1=1", outFields: "locality_name,pfi", f: "geojson", outSR: "4326" })}`;
  const xlocs = (await getJson(xurl)).features ?? [];
  const tally = {};
  for (const p of polys) {
    const [x, y] = bboxCentre(p.geometry);
    const k = xlocs.filter((l) => insideGeom(l.geometry, x, y)).map((l) => l.properties.locality_name).join("+") || "(none)";
    tally[k] = (tally[k] ?? 0) + 1;
  }
  const pos = pointOnSurface(polys.map((p) => p.geometry));
  const b = bboxOf(polys.map((p) => p.geometry));
  const uncertainty = Math.ceil(diagM(b) / 2 / 50) * 50;
  const method = `Point-on-surface (interior point farthest from the boundary) of all ${polys.length} Activity Centre Zone Schedule ${c.zoneCode.slice(3)} (Clause 37.08, Vicmap Planning PLAN_ZONE zone_code ${c.zoneCode}) polygons of the ${c.scheme} Planning Scheme (the ${c.lga} LGA's ${c.zoneCode} schedule; polygon centres fall in the localities ${Object.entries(tally).map(([k, v]) => `${k} (${v})`).join(", ")}). Strategic place marker, not a centre boundary`;
  features.push({
    type: "Feature",
    properties: {
      centreId: c.centreId,
      name: c.name,
      placeType: "metropolitan_activity_centre",
      status: "existing",
      source: PFV_SOURCE,
      sourceUrl: PFV_URL,
      sourceDate: PFV_DATE,
      retrievedOn,
      coordinateMethod: method,
      positionalUncertaintyM: uncertainty,
      lgaName: c.lga,
      basisFeatures: `Vicmap Planning PLAN_ZONE pfi ${polys.map((p) => p.properties.pfi).join(", ")}; ${c.scheme} Planning Scheme ${c.schemeVersion}; Vicmap Planning service lastEditDate ${zoneLastEdit}`,
    },
    geometry: { type: "Point", coordinates: pos.point },
  });
  evidence.centres.push({ centreId: c.centreId, status: "published", method: `acz-point-on-surface (${c.zoneCode})`, polygonPfis: polys.map((p) => p.properties.pfi), polygonCount: total, localityTally: tally, bbox: b.map(round), point: pos.point, clearanceM: pos.clearanceM, positionalUncertaintyM: uncertainty, crossCheckUrl: xurl });
  log(`${c.name}: ${polys.length} ${c.zoneCode} polygons ${JSON.stringify(tally)} -> ${pos.point} (clearance ${pos.clearanceM} m, uncertainty ${uncertainty} m)`);
}

// ---- 3. Melbourne central city: interior point of the gazetted bounded locality MELBOURNE ----
{
  const mel = localities(CENTRAL_CITY.localityName);
  if (mel.length !== 1) throw new Error(`expected 1 MELBOURNE locality, got ${mel.length}`);
  const pos = pointOnSurface([mel[0].geometry]);
  const b = bboxOf([mel[0].geometry]);
  const uncertainty = Math.ceil(diagM(b) / 2 / 50) * 50;
  features.push({
    type: "Feature",
    properties: {
      centreId: CENTRAL_CITY.centreId,
      name: CENTRAL_CITY.name,
      placeType: "central_city",
      status: "existing",
      source: PFV_SOURCE,
      sourceUrl: PFV_URL,
      sourceDate: PFV_DATE,
      retrievedOn,
      coordinateMethod: `Point-on-surface (interior point farthest from the boundary) of the bounded locality polygon MELBOURNE (Vicmap Admin LOCALITY_POLYGON, aligned to Property; pfi ${mel[0].properties.pfi}, vicnames_id ${mel[0].properties.vicnames_id}). The locality is an administrative geography, not an adopted central-city or Hoddle Grid boundary; the point is a label anchor only`,
      positionalUncertaintyM: uncertainty,
      lgaName: "MELBOURNE",
      basisFeatures: `Vicmap Admin LOCALITY_POLYGON pfi ${mel[0].properties.pfi}; locality_name MELBOURNE`,
    },
    geometry: { type: "Point", coordinates: pos.point },
  });
  evidence.centres.push({ centreId: CENTRAL_CITY.centreId, status: "published", method: "locality-point-on-surface", polygonPfis: [mel[0].properties.pfi], bbox: b.map(round), point: pos.point, clearanceM: pos.clearanceM, positionalUncertaintyM: uncertainty });
  log(`Melbourne central city: locality interior point ${pos.point} (uncertainty ${uncertainty} m)`);
}

// ---- 4. write (atomic: temp dir -> rename). central-city-context.geojson is NOT written:
// no machine-readable Hoddle Grid Plan polygon exists and the plan image could not be
// retrieved for digitisation (docs/CONTEXT-SOURCES.md). ----
features.sort((a, b) => a.properties.centreId.localeCompare(b.properties.centreId));
const out = { type: "FeatureCollection", features };
const tmp = path.join(OUT_DIR, `.central-${process.pid}.json`);
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(tmp, `${JSON.stringify(out)}\n`);
const { renameSync } = await import("node:fs");
renameSync(tmp, path.join(OUT_DIR, "strategic-centres.geojson"));
log(`wrote public/data/strategic-centres.geojson (${features.length} features)`);
if (EVIDENCE_DIR) {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  writeFileSync(path.join(EVIDENCE_DIR, "centre-selection.json"), `${JSON.stringify(evidence, null, 2)}\n`);
  log(`wrote evidence to ${EVIDENCE_DIR}`);
}
