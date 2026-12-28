// Phase-0 audit of the LEGACY coverage model (31 LGAs + Mitchell inside the GAIC
// growth corridors, a fixed query envelope and a blanket 50,000 m² drop)
// against the live Vicmap Admin source and the shipped suburbs.geojson.
//
// Run BEFORE rebuilding public/data/suburbs.geojson, or point --legacy at a copy
// of the legacy file:
//   node scripts/data/audit-legacy-coverage.mjs [--legacy=path] [--out=path] [--cache=dir]
// --cache reuses raw source responses previously saved in <dir> (development
// only; a production build never reads a cache). The legacy constants below are
// quoted from config/city.json at commit 51e9f7c and are kept here only so the
// audit stays reproducible after they leave the config.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG, log } from "./lib/shared.mjs";
import { mapshaperRun, planarAreaM2, projectToM, bboxOfGeometry } from "./lib/geo.mjs";

const LEGACY = Object.freeze({
  extraLgasInsideUrbanGrowthBoundary: ["MITCHELL"],
  bboxWgs84: [144.53, -38.35, 145.55, -37.3],
  dropBelowAreaM2: 50000,
  urbanGrowthAreaUrl: "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Planning/FeatureServer/1/query",
});

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const legacyPath = arg("legacy", "public/data/suburbs.geojson");
const outPath = arg("out", null);
const cacheDir = arg("cache", null);

const BASE = "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Admin/FeatureServer";

async function cached(name, url) {
  const file = cacheDir && path.join(cacheDir, `${name}.json`);
  if (file && existsSync(file)) return { retrievedAt: null, json: JSON.parse(readFileSync(file, "utf8")) };
  const retrievedAt = new Date().toISOString();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const json = await res.json();
  if (json.error) throw new Error(`ArcGIS error ${json.error.code}: ${JSON.stringify(json.error.details)}`);
  if (json.properties?.exceededTransferLimit) throw new Error(`${name}: response truncated at the transfer limit`);
  if (file) writeFileSync(file, JSON.stringify(json));
  return { retrievedAt, json };
}

const envelopeParam = (e) =>
  `&geometry=${encodeURIComponent(JSON.stringify({ xmin: e[0], ymin: e[1], xmax: e[2], ymax: e[3], spatialReference: { wkid: 4326 } }))}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects`;

// 1. the 31 LGAs and Mitchell, no envelope
const where = `lga_name IN (${[...CONFIG.metro.lgaNames, ...LEGACY.extraLgasInsideUrbanGrowthBoundary].map((n) => `'${n}'`).join(",")})`;
const lgaRes = await cached("audit-lgas", `${BASE}/9/query?where=${encodeURIComponent(where)}&outFields=*&outSR=4326&f=geojson&resultRecordCount=2000`);
const lgaFeatures = lgaRes.json.features;
const metroLgas = lgaFeatures.filter((f) => CONFIG.metro.lgaNames.includes(f.properties.lga_name));
const mitchell = lgaFeatures.filter((f) => f.properties.lga_name === "MITCHELL");
if (metroLgas.length !== 31 || mitchell.length !== 1) throw new Error(`expected 31 metro LGAs + Mitchell, got ${metroLgas.length} + ${mitchell.length}`);

// 2. the GAIC corridors the legacy builder clipped to Mitchell
const ugaRes = await cached("audit-uga", `${LEGACY.urbanGrowthAreaUrl}?where=${encodeURIComponent("zone_code='GAIC'")}&outFields=lga,zone_code&outSR=4326&f=geojson&resultRecordCount=2000${envelopeParam(LEGACY.bboxWgs84)}`);
const ugaMitchell = mapshaperRun(
  { uga: ugaRes.json, mitch: { type: "FeatureCollection", features: mitchell } },
  ["-clip", "mitch.geojson", "target=uga"],
);

// 3. new coverage (31-LGA dissolve) -> bbox -> every locality that could touch either model
const projected = projectToM({ type: "FeatureCollection", features: metroLgas });
const newCoverage = mapshaperRun({ l: projected }, ["-dissolve", "target=l"]);
const newBboxM = bboxOfGeometry(newCoverage.features[0].geometry);
// bbox in WGS84 from the source polygons (envelope is a fetch filter only)
const bboxWgs = [Infinity, Infinity, -Infinity, -Infinity];
for (const f of metroLgas) {
  const walk = (c) => {
    if (typeof c[0] === "number") {
      bboxWgs[0] = Math.min(bboxWgs[0], c[0]); bboxWgs[1] = Math.min(bboxWgs[1], c[1]);
      bboxWgs[2] = Math.max(bboxWgs[2], c[0]); bboxWgs[3] = Math.max(bboxWgs[3], c[1]);
    } else c.forEach(walk);
  };
  walk(f.geometry.coordinates);
}
const auditEnvelope = [bboxWgs[0] - 0.25, bboxWgs[1] - 0.25, bboxWgs[2] + 0.25, bboxWgs[3] + 0.25];
const locRes = await cached("audit-localities", `${BASE}/11/query?where=1%3D1&outFields=*&outSR=4326&f=geojson&resultRecordCount=2000${envelopeParam(auditEnvelope)}`);
const localities = locRes.json.features;
log(`audit envelope ${JSON.stringify(auditEnvelope.map((v) => +v.toFixed(3)))}: ${localities.length} localities`);

// 4. clip every locality to both coverage models (projected metres)
const locProjected = projectToM({ type: "FeatureCollection", features: localities });
const legacyCoverage = mapshaperRun(
  { l: projectToM({ type: "FeatureCollection", features: metroLgas }), u: projectToM(ugaMitchell) },
  ["-merge-layers", "force", "target=l,u", "-dissolve"],
  { layer: null },
);
const legacyCoverageGeom = legacyCoverage.features[0].geometry;
const toNew = mapshaperRun({ loc: locProjected, cov: newCoverage }, ["-clip", "cov.geojson", "target=loc"]);
const toLegacy = mapshaperRun({ loc: locProjected, cov: legacyCoverage }, ["-clip", "cov.geojson", "target=loc"]);
const areaByPfi = (fc) => {
  const m = new Map();
  for (const f of fc.features) m.set(f.properties.pfi, (m.get(f.properties.pfi) ?? 0) + planarAreaM2(f.geometry));
  return m;
};
const newArea = areaByPfi(toNew), legacyArea = areaByPfi(toLegacy);

// 5. the shipped file
const legacyFile = JSON.parse(readFileSync(legacyPath, "utf8"));
const shipped = new Map(legacyFile.features.map((f) => [f.properties.suburbId, f]));
const slug = (raw) => raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const shippedIds = new Set(shipped.keys());

const rows = [];
for (const f of localities) {
  const p = f.properties;
  const id = slug(p.locality_name || p.gazetted_locality_name || "");
  const full = planarAreaM2(locProjected.features.find((x) => x.properties.pfi === p.pfi).geometry);
  const aNew = newArea.get(p.pfi) ?? 0, aLegacy = legacyArea.get(p.pfi) ?? 0;
  const b = bboxOfGeometry(f.geometry);
  const inLegacyEnvelope = b[0] <= LEGACY.bboxWgs84[2] && b[2] >= LEGACY.bboxWgs84[0] && b[1] <= LEGACY.bboxWgs84[3] && b[3] >= LEGACY.bboxWgs84[1];
  let status;
  if (aNew > 0 && aLegacy <= 0) status = "NEW in 31-LGA coverage (absent from legacy coverage)";
  else if (aNew > 0 && shippedIds.has(id)) status = "kept (in both)";
  else if (aNew > 0 && !inLegacyEnvelope) status = "DROPPED by fixed bbox";
  else if (aNew > 0 && aLegacy > 0) status = "DROPPED by 50,000 m² rule";
  else if (aNew > 0) status = "unexplained absence";
  else if (aLegacy > 0 && shippedIds.has(id)) status = "REMOVED: Mitchell/GAIC only";
  else status = "outside both (regional)";
  rows.push({
    locality_name: p.locality_name, gazetted_locality_name: p.gazetted_locality_name, vicnames_id: p.vicnames_id, pfi: p.pfi,
    suburbId: id, shipped: shippedIds.has(id), status,
    fullAreaM2: Math.round(full), newClipAreaM2: Math.round(aNew), legacyClipAreaM2: Math.round(aLegacy),
    sharesWithLegacyCoveragePct: full > 0 ? +((aLegacy / full) * 100).toFixed(1) : null,
    intersectsLegacyEnvelope: inLegacyEnvelope,
  });
}

const count = (pred) => rows.filter(pred).length;
const summary = {
  generatedAt: new Date().toISOString(),
  legacyFile: path.resolve(legacyPath),
  legacySha256: (await import("node:crypto")).createHash("sha256").update(readFileSync(legacyPath)).digest("hex"),
  legacyModel: "31 LGAs + Mitchell inside GAIC corridors; envelope query; clip; drop < 50,000 m²",
  shippedFeatures: legacyFile.features.length,
  shippedInner: legacyFile.features.filter((f) => f.properties.inner).length,
  shippedExtent: bboxOfGeometry({ type: "MultiPolygon", coordinates: legacyFile.features.map((f) => (f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates[0])) }),
  newCoverageBboxWgs84: bboxWgs.map((v) => +v.toFixed(5)),
  newCoverageAreaKm2: +(planarAreaM2(newCoverage.features[0].geometry) / 1e6).toFixed(3),
  legacyCoverageAreaKm2: +(planarAreaM2(legacyCoverageGeom) / 1e6).toFixed(3),
  mitchellGaicParts: ugaMitchell.features.length,
  mitchellGaicAreaKm2: +(ugaMitchell.features.reduce((s, f) => s + planarAreaM2(projectToM({ type: "FeatureCollection", features: [f] }).features[0].geometry), 0) / 1e6).toFixed(3),
  sourceLocalitiesInAuditEnvelope: localities.length,
  intersectingNewCoverage: count((r) => r.newClipAreaM2 > 0),
  intersectingLegacyCoverage: count((r) => r.legacyClipAreaM2 > 0),
  countsByStatus: Object.fromEntries([...new Set(rows.map((r) => r.status))].map((s) => [s, count((r) => r.status === s)])),
  droppedByBbox: rows.filter((r) => r.status === "DROPPED by fixed bbox").map((r) => r.locality_name),
  droppedByAreaRule: rows.filter((r) => r.status === "DROPPED by 50,000 m² rule").map((r) => `${r.locality_name} (${r.legacyClipAreaM2} m²)`),
  mitchellOnly: rows.filter((r) => r.status === "REMOVED: Mitchell/GAIC only").map((r) => `${r.locality_name} (${r.legacyClipAreaM2} m² of ${r.fullAreaM2} m²)`),
  unexplained: rows.filter((r) => r.status === "unexplained absence").map((r) => r.locality_name),
  smallestNewClips: rows.filter((r) => r.newClipAreaM2 > 0).sort((a, b) => a.newClipAreaM2 - b.newClipAreaM2).slice(0, 8).map((r) => `${r.locality_name} ${r.newClipAreaM2} m² (${r.sharesWithLegacyCoveragePct ?? ""}%)`),
  partialLocalitiesNew: rows.filter((r) => r.newClipAreaM2 > 0 && r.newClipAreaM2 < r.fullAreaM2 * 0.999).map((r) => `${r.locality_name} ${(r.newClipAreaM2 / r.fullAreaM2 * 100).toFixed(1)}% inside`),
};
console.log(JSON.stringify(summary, null, 2));
if (outPath) {
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify({ summary, localities: rows }, null, 1)}\n`);
  log("wrote", outPath);
}
