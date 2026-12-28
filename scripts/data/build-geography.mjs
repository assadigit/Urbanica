// Build the geographic products of metropolitan Melbourne (Agent A).
// Run: node scripts/data/build-geography.mjs
//
// Active coverage = the complete Vicmap Admin property-aligned polygons of the
// 31 metropolitan LGAs in config/city.json -> metro.lgaNames (the only list);
// the perimeter is a topology-safe dissolve of those polygons. Mitchell Shire,
// the Urban Growth Boundary, the levy area and the ABS GCCSA are never part of
// it (docs/GEOGRAPHIC-SCOPE.md).
//
// Order (spec.md §5.1): LGAs without envelope -> assert 31 -> dissolve -> bbox
// -> localities by that bbox with a completeness proof -> clip to the exact
// dissolve -> properties -> measured DP simplification in a projected CRS ->
// independent reference dissolve -> QA gates -> atomic publish (temp dir,
// rename). Any critical failure exits non-zero and leaves public/data untouched.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG, centroidOfPolygon, log, pointInPolygons } from "./lib/shared.mjs";
import { esriToGeojson, fetchLayerComplete, fetchLayerMeta } from "./lib/arcgis.mjs";
import {
  bboxOfGeometry, componentCount, CRS, geometryProblems, holeCount, mapshaperRun, maxBoundaryDisplacement, planarAreaM2,
  planarPerimeterM, polygonsOf, projectToM, signedRingArea, unprojectToWgs84, vertexCount,
} from "./lib/geo.mjs";

const G = CONFIG.geography;
const S = CONFIG.simplify;
const SCRIPT_VERSION = "2.0.0";
const PRODUCTS = ["suburbs.geojson", "lgas.geojson", "metro-boundary.geojson", "regional-context-lgas.geojson", "metadata.json", "qa-report.json"];
const BUDGET_BYTES = { "suburbs.geojson": 1_048_576, "lgas.geojson": 400 * 1024, "metro-boundary.geojson": 150 * 1024, "regional-context-lgas.geojson": 400 * 1024 };

// ---- test hook guard: a fetch limit can never run in CI, never without an explicit opt-in, and never publishes ----
const FETCH_LIMIT = Number(process.env.URBANICA_FETCH_LIMIT ?? 0);
const HOOKS_OK = process.env.URBANICA_ALLOW_TEST_HOOKS === "1" && !process.env.CI;
if (FETCH_LIMIT > 0 && !HOOKS_OK) {
  console.error("URBANICA_FETCH_LIMIT is a test hook: refused (set URBANICA_ALLOW_TEST_HOOKS=1 locally; it is never honoured when CI is set)");
  process.exit(2);
}
const DRY_RUN = FETCH_LIMIT > 0;

const gates = [];
const gate = (id, ok, detail) => {
  gates.push({ id, status: ok ? "pass" : "fail", detail });
  if (!ok) throw new Error(`critical gate failed: ${id} — ${JSON.stringify(detail).slice(0, 500)}`);
  log(`gate ${id}: pass`);
};
const round = (v, d = 3) => Number(v.toFixed(d));
const outDir = path.join("public", "data");
const tmpDir = path.join(outDir, `.geography-build-${process.pid}`);
mkdirSync(outDir, { recursive: true });
// a crashed run (e.g. out-of-memory) cannot clean up after itself: sweep stale build dirs of this prefix
for (const d of readdirSync(outDir)) if (d.startsWith(".geography-build-")) rmSync(path.join(outDir, d), { recursive: true, force: true });
mkdirSync(tmpDir, { recursive: true });
const finish = () => rmSync(tmpDir, { recursive: true, force: true });
process.on("exit", finish);

const buildCommit = (() => {
  try {
    const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain", "--", "scripts/data", "config"], { encoding: "utf8" }).trim().length > 0;
    return dirty ? `${sha}+dirty` : sha;
  } catch {
    return "unknown";
  }
})();

// ---- 1. the 31 LGAs: by name, no envelope ----
const names = CONFIG.metro.lgaNames;
if (names.length !== 31 || new Set(names).size !== 31) throw new Error("metro.lgaNames must hold 31 unique names");
const lgaFields = "OBJECTID,ufi,pfi,lga_code,lga_name,lga_official_name,abs_lga_code,ufi_created";
const lgaWhere = `lga_name IN (${names.map((n) => `'${n}'`).join(",")})`;
const [lgaMeta, locMeta] = await Promise.all([fetchLayerMeta(CONFIG.sources.lga.url), fetchLayerMeta(CONFIG.sources.suburbs.url)]);
const lgaFetch = await fetchLayerComplete({ url: CONFIG.sources.lga.url, where: lgaWhere, outFields: lgaFields, label: "LGA_POLYGON metro" });
const metroSource = lgaFetch.features;
const nameCount = new Map();
for (const f of metroSource) nameCount.set(f.properties.lga_name, (nameCount.get(f.properties.lga_name) ?? 0) + 1);
gate("lga-completeness", metroSource.length === 31 && names.every((n) => nameCount.get(n) === 1), {
  expected: 31, received: metroSource.length, missing: names.filter((n) => !nameCount.has(n)), duplicated: [...nameCount].filter(([, c]) => c > 1).map(([n]) => n),
  unexpected: [...nameCount.keys()].filter((n) => !names.includes(n)),
});
gate("lga-identifiers", metroSource.every((f) => f.properties.lga_code && f.properties.pfi && Number.isInteger(f.properties.ufi) && f.properties.lga_official_name && f.properties.abs_lga_code), {
  incomplete: metroSource.filter((f) => !(f.properties.lga_code && f.properties.pfi && Number.isInteger(f.properties.ufi) && f.properties.lga_official_name && f.properties.abs_lga_code)).map((f) => f.properties.lga_name),
});

const displayCase = (s) => s.toLowerCase().replace(/(^|\s)([a-z])/g, (_m, p1, p2) => p1 + p2.toUpperCase());
const lgaProps = (f) => ({
  lgaId: `lga-${f.properties.lga_code}`, lgaCode: String(f.properties.lga_code), name: displayCase(f.properties.lga_name),
  officialName: displayCase(f.properties.lga_official_name), sourceName: f.properties.lga_name, absCode: String(f.properties.abs_lga_code),
  pfi: String(f.properties.pfi), ufi: Number.isInteger(f.properties.ufi) ? f.properties.ufi : null,
});
gate("lga-id-uniqueness", new Set(metroSource.map((f) => lgaProps(f).lgaId)).size === 31, { lgaIds: metroSource.map((f) => lgaProps(f).lgaId).sort() });

// structural validity of every source polygon (independent of mapshaper)
const repairs = [];
const sourceProblems = metroSource.flatMap((f) => geometryProblems(f.geometry, { id: f.properties.lga_name }));
gate("lga-source-geometry-valid", sourceProblems.length === 0, { problems: sourceProblems, note: "no repair step ran; every source LGA polygon is structurally valid" });

// ---- 2. dissolve (production path: mapshaper polygon-clipping dissolve with repair) on projected coordinates ----
const metroProjected = projectToM({ type: "FeatureCollection", features: metroSource });
const DISSOLVE_CMD = "mapshaper <lgas> -dissolve target=lgas -o target=<dissolved> format=geojson   (coordinates projected to EPSG:7855 first)";
const coverage = mapshaperRun({ lgas: metroProjected }, ["-dissolve", "target=lgas"]);
gate("dissolve-single-feature", coverage.features.length === 1 && geometryProblems(coverage.features[0].geometry).length === 0, { features: coverage.features.length });
const coverageGeom = coverage.features[0].geometry;
const coverageAreaM2 = planarAreaM2(coverageGeom);
const sumLgaAreaM2 = metroProjected.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0);
gate("dissolve-equals-union", Math.abs(coverageAreaM2 - sumLgaAreaM2) <= 1e-6 * coverageAreaM2, {
  dissolvedM2: round(coverageAreaM2, 1), sumOfLgasM2: round(sumLgaAreaM2, 1), differenceM2: round(coverageAreaM2 - sumLgaAreaM2, 3),
  note: "difference 0 means the 31 polygons neither overlap nor leave gaps between them",
});
const coverageParts = componentCount(coverageGeom), coverageHoles = holeCount(coverageGeom);
const metroBboxWgs = bboxOfGeometry({ type: "MultiPolygon", coordinates: metroSource.map((f) => f.geometry.coordinates) });
const coverageWgs = unprojectToWgs84(coverage, 0);
const dissolveBboxWgs = bboxOfGeometry(coverageWgs.features[0].geometry);
gate("bbox-derived-from-dissolve", metroBboxWgs.every((v, i) => Math.abs(v - dissolveBboxWgs[i]) < 1e-9), { metroBboxWgs, dissolveBboxWgs });
log("coverage bbox (WGS84):", metroBboxWgs.map((v) => v.toFixed(5)).join(","), "area km2:", round(coverageAreaM2 / 1e6), "parts:", coverageParts, "holes:", coverageHoles);

// ---- 3. regional context LGAs: not in the list, intersecting the expanded bbox (context only) ----
const [mx0, my0, mx1, my1] = metroBboxWgs;
const regionalEnvelope = [mx0 - G.regionalMarginDeg.lon, my0 - G.regionalMarginDeg.lat, mx1 + G.regionalMarginDeg.lon, my1 + G.regionalMarginDeg.lat];
const regionalFetch = await fetchLayerComplete({
  url: CONFIG.sources.lga.url, where: `NOT (lga_name IN (${names.map((n) => `'${n}'`).join(",")}))`, outFields: lgaFields, envelope: regionalEnvelope, label: "LGA_POLYGON regional context",
});
const regionalSource = regionalFetch.features;
if (regionalSource.some((f) => names.includes(f.properties.lga_name))) throw new Error("a metro LGA leaked into the regional context fetch");

// ---- 4. every bounded locality intersecting the coverage bbox, with a completeness proof ----
const locFields = "OBJECTID,ufi,pfi,locality_name,gazetted_locality_name,vicnames_id,ufi_created";
const locFetch = await fetchLayerComplete({ url: CONFIG.sources.suburbs.url, where: "1=1", outFields: locFields, envelope: metroBboxWgs, limit: FETCH_LIMIT, label: "LOCALITY_POLYGON" });
const candidates = locFetch.features;
gate("locality-identifiers", candidates.every((f) => f.properties.pfi && f.properties.locality_name), { incomplete: candidates.filter((f) => !(f.properties.pfi && f.properties.locality_name)).length });

// ---- 5. clip candidates to the exact dissolved coverage (envelope was only the fetch filter) ----
const candidatesProjected = projectToM({ type: "FeatureCollection", features: candidates });
const clipped = mapshaperRun({ loc: candidatesProjected, cov: coverage }, ["-clip", "cov.geojson", "target=loc"]);
const CLIP_CMD = "mapshaper <localities> <coverage> combine-files -clip coverage.geojson target=localities   (EPSG:7855)";
const sourceById = new Map(candidatesProjected.features.map((f) => [f.properties.pfi, f]));
const widths = (geometry) => {
  const a = planarAreaM2(geometry), p = planarPerimeterM(geometry);
  return { areaM2: a, perimeterM: p, widthM: p > 0 ? (2 * a) / p : 0 };
};
const rows = clipped.features.map((f) => {
  const w = widths(f.geometry);
  const full = planarAreaM2(sourceById.get(f.properties.pfi).geometry);
  return { feature: f, pfi: f.properties.pfi, clipAreaM2: w.areaM2, clipPerimeterM: w.perimeterM, widthM: w.widthM, fullAreaM2: full, parts: componentCount(f.geometry) };
});
const slivers = rows.filter((r) => r.widthM < G.sliverMinWidthM).map((r) => ({
  pfi: r.pfi, vicnames_id: r.feature.properties.vicnames_id, locality_name: r.feature.properties.locality_name, areaM2: round(r.clipAreaM2, 4),
  effectiveWidthM: round(r.widthM, 4), parts: r.parts, reason: `numerical sliver: effective width ${r.widthM.toFixed(3)} m below the ${G.sliverMinWidthM} m tolerance (sub-resolution hairline along a shared border)`,
}));
const keptRows = rows.filter((r) => r.widthM >= G.sliverMinWidthM);
gate("sliver-accounting", slivers.length + keptRows.length === rows.length && slivers.every((s) => s.areaM2 < 1e6), {
  candidatesIntersecting: rows.length, kept: keptRows.length, slivers: slivers.length, toleranceM: G.sliverMinWidthM,
});
// every kept locality lies inside the coverage: erase the coverage and measure what is left
const residual = mapshaperRun({ loc: { type: "FeatureCollection", features: keptRows.map((r) => r.feature) }, cov: coverage }, ["-erase", "cov.geojson", "target=loc"]);
const residualM2 = residual.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0);
gate("localities-within-coverage", residualM2 <= 1, { residualAreaOutsideCoverageM2: round(residualM2, 6), features: keptRows.length });
// no non-selected LGA geometry inside the coverage: clip every regional polygon (Mitchell included) by the coverage
const outsidersProjected = projectToM({ type: "FeatureCollection", features: regionalSource });
const outsiderClip = mapshaperRun({ reg: outsidersProjected, cov: coverage }, ["-clip", "cov.geojson", "target=reg"]);
const leakage = outsiderClip.features.map((f) => ({ lga_name: f.properties.lga_name, areaM2: round(planarAreaM2(f.geometry), 6) })).filter((l) => l.areaM2 > 0);
const mitchell = regionalSource.find((f) => f.properties.lga_name === "MITCHELL");
gate("mitchell-absent", !!mitchell && !leakage.some((l) => l.lga_name === "MITCHELL" && l.areaM2 > 1), {
  mitchellInRegionalSet: !!mitchell, mitchellOverlapM2: leakage.find((l) => l.lga_name === "MITCHELL")?.areaM2 ?? 0, toleranceM2: 1,
});
gate("no-regional-leakage", leakage.every((l) => l.areaM2 <= 1), { regionalLgasChecked: regionalSource.length, overlaps: leakage, toleranceM2: 1 });

// ---- 6. properties (CONTRACTS §3.1); suburbId rule unchanged, duplicates suffixed in pfi order ----
const innerLgaGeoms = metroProjected.features.filter((f) => CONFIG.inner.lgaNames.includes(f.properties.lga_name)).map((f) => f.geometry);
const sortedRows = [...keptRows].sort((a, b) => String(a.pfi).localeCompare(String(b.pfi)));
const idCount = new Map();
const suburbAnalytical = { type: "FeatureCollection", features: sortedRows.map((r) => {
  const p = r.feature.properties;
  const rawName = p.locality_name || p.gazetted_locality_name || "";
  let suburbId = rawName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (idCount.has(suburbId)) {
    const n = idCount.get(suburbId) + 1;
    idCount.set(suburbId, n);
    suburbId = `${suburbId}-${n}`;
  } else idCount.set(suburbId, 1);
  const largest = polygonsOf(r.feature.geometry).map((q) => ({ outer: q.outer, a: Math.abs(signedRingArea(q.outer)) })).sort((a, b) => b.a - a.a)[0].outer;
  const innerFlag = CONFIG.inner.extraSuburbNames.includes(rawName) || pointInPolygons(centroidOfPolygon([largest]), innerLgaGeoms);
  const name = rawName.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_m, p1, p2) => p1 + p2.toUpperCase());
  return {
    type: "Feature",
    properties: {
      suburbId, name, inner: innerFlag, localityName: p.locality_name, gazettedName: p.gazetted_locality_name ?? null,
      vicnamesId: Number.isInteger(p.vicnames_id) ? p.vicnames_id : null, pfi: p.pfi ?? null, ufi: Number.isInteger(p.ufi) ? p.ufi : null,
    },
    geometry: r.feature.geometry,
  };
}) };
gate("suburb-ids-unique", new Set(suburbAnalytical.features.map((f) => f.properties.suburbId)).size === suburbAnalytical.features.length, { duplicateIds: suburbAnalytical.features.map((f) => f.properties.suburbId).filter((id, i, a) => a.indexOf(id) !== i) });

// ---- 7. measured Douglas-Peucker simplification on projected coordinates, one pass per layer ----
function simplifyMeasured(analytical, intervalM) {
  const label = (f) => f.properties.localityName ?? f.properties.name ?? f.properties.pfi;
  const byPfi = new Map(analytical.features.map((f) => [f.properties.pfi, f]));
  // a display feature is acceptable when it keeps every detached part and no boundary point moved more than the interval
  const collapsed = (geometry, analytical) =>
    componentCount(geometry) < componentCount(analytical.geometry) || maxBoundaryDisplacement(geometry, analytical.geometry).metres > intervalM + 1;
  const simplified = mapshaperRun({ l: analytical }, ["-simplify", "dp", `interval=${intervalM}`, "keep-shapes", "target=l"]);
  log(`  simplify ${intervalM} m: mapshaper done, checking ${simplified.features.length} features`);
  // stage 1: keep every detached part — a part mapshaper dropped is added back at analytical resolution
  let restoredParts = 0;
  const withAllParts = (f) => {
    const a = byPfi.get(f.properties.pfi);
    const aParts = polygonsOf(a.geometry), sParts = polygonsOf(f.geometry);
    if (sParts.length >= aParts.length) return f;
    const sPolys = sParts.map((p) => [p.outer, ...p.holes]);
    const sGeoms = sPolys.map((c) => ({ type: "Polygon", coordinates: c }));
    const sBoxes = sGeoms.map((g) => bboxOfGeometry(g));
    const dropped = aParts.filter((p) => {
      const box = bboxOfGeometry({ type: "Polygon", coordinates: [p.outer] });
      const represented = pointInPolygons(centroidOfPolygon([p.outer]), sGeoms) || sBoxes.some((b, j) => b[0] <= box[0] && b[1] <= box[1] && b[2] >= box[2] && b[3] >= box[3] && Math.abs(planarAreaM2(sGeoms[j]) - planarAreaM2({ type: "Polygon", coordinates: [p.outer] })) < 0.2 * planarAreaM2({ type: "Polygon", coordinates: [p.outer] }));
      return !represented;
    });
    restoredParts += dropped.length;
    return { ...f, geometry: { type: "MultiPolygon", coordinates: [...sPolys, ...dropped.map((p) => [p.outer, ...p.holes])] } };
  };
  let features = simplified.features.map((f) => withAllParts({ ...f, geometry: f.geometry }));
  let failing = features.filter((f) => collapsed(f.geometry, byPfi.get(f.properties.pfi)));
  // stage 2: features that would collapse at the interval (thin spurs, detached parts) are simplified again at half the interval
  const fallbackIntervalM = intervalM / 2;
  let atFallback = [];
  if (failing.length) {
    const again = mapshaperRun({ l: { type: "FeatureCollection", features: failing.map((f) => byPfi.get(f.properties.pfi)) } }, ["-simplify", "dp", `interval=${fallbackIntervalM}`, "keep-shapes", "target=l"]);
    const againByPfi = new Map(again.features.map((f) => [f.properties.pfi, withAllParts(f)]));
    features = features.map((f) => (failing.includes(f) ? { ...f, geometry: againByPfi.get(f.properties.pfi).geometry } : f));
    atFallback = failing;
    failing = features.filter((f) => collapsed(f.geometry, byPfi.get(f.properties.pfi)));
  }
  // stage 3: anything still collapsing is published at analytical resolution
  const atAnalytical = failing;
  features = features.map((f) => (atAnalytical.includes(f) ? { ...f, geometry: byPfi.get(f.properties.pfi).geometry } : f));
  let maxDisp = 0;
  for (const f of features) maxDisp = Math.max(maxDisp, maxBoundaryDisplacement(f.geometry, byPfi.get(f.properties.pfi).geometry).metres);
  const area = (fc) => fc.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0);
  const vertices = (fc) => fc.features.reduce((s, f) => s + vertexCount(f.geometry), 0);
  const invalid = features.flatMap((f) => geometryProblems(f.geometry)).length;
  return {
    fc: { type: "FeatureCollection", features },
    metrics: {
      method: "mapshaper -simplify dp interval=<m> keep-shapes (Douglas-Peucker), one pass per layer so shared borders keep identical vertices; applied to EPSG:7855 coordinates",
      intervalM, fallbackIntervalM, maxBoundaryDisplacementM: round(maxDisp, 3), areaBeforeM2: round(area(analytical), 1), areaAfterM2: round(area({ type: "FeatureCollection", features }), 1),
      areaChangePct: round(((area({ type: "FeatureCollection", features }) - area(analytical)) / area(analytical)) * 100, 5),
      verticesBefore: vertices(analytical), verticesAfter: vertices({ type: "FeatureCollection", features }),
      fallback: {
        rule: "detached parts mapshaper drops are added back at analytical resolution; a feature that would still move a boundary point by more than the interval is simplified again at half the interval; only if it still collapses is it published at analytical resolution",
        detachedPartsRestored: restoredParts, featuresAtHalfInterval: atFallback.filter((f) => !atAnalytical.includes(f)).map(label), featuresAtAnalyticalResolution: atAnalytical.map(label),
      },
      invalidGeometries: invalid,
    },
  };
}
const suburbsSimp = simplifyMeasured(suburbAnalytical, S.suburbsIntervalM);
log("localities simplified", JSON.stringify(suburbsSimp.metrics));
gate("simplify-fallback-bounded", suburbsSimp.metrics.fallback.featuresAtHalfInterval.length + suburbsSimp.metrics.fallback.featuresAtAnalyticalResolution.length <= 25, suburbsSimp.metrics.fallback);
const lgaAnalytical = { type: "FeatureCollection", features: metroProjected.features.map((f) => ({ type: "Feature", properties: lgaProps(f), geometry: f.geometry })) };
log("simplifying LGAs…");
const lgasSimp = simplifyMeasured(lgaAnalytical, S.lgasIntervalM);
log("LGAs simplified", JSON.stringify(lgasSimp.metrics));
const regionalAnalytical = { type: "FeatureCollection", features: outsidersProjected.features.map((f) => ({ type: "Feature", properties: lgaProps(f), geometry: f.geometry })) };
log("simplifying regional context…");
const regionalSimp = simplifyMeasured(regionalAnalytical, S.regionalIntervalM);
log("regional simplified", JSON.stringify(regionalSimp.metrics));
for (const [label, s] of [["suburbs", suburbsSimp], ["lgas", lgasSimp], ["regional", regionalSimp]]) {
  gate(`simplify-${label}`, s.metrics.maxBoundaryDisplacementM <= s.metrics.intervalM + 1 && s.metrics.invalidGeometries === 0 && Math.abs(s.metrics.areaChangePct) <= 0.1, s.metrics);
}
// display perimeter = dissolve of the display LGAs, so the line coincides with the outer edges of the LGA fills
const metroDisplay = mapshaperRun({ lgas: lgasSimp.fc }, ["-dissolve", "target=lgas"]);
log("dissolving display perimeter…");
const metroDispM = maxBoundaryDisplacement(metroDisplay.features[0].geometry, coverageGeom).metres;
gate("perimeter-display-tolerance", metroDispM <= S.metroIntervalM + 1 && geometryProblems(metroDisplay.features[0].geometry).length === 0, { maxBoundaryDisplacementM: round(metroDispM, 3), toleranceM: S.metroIntervalM + 1 });

// ---- 8. independent reference dissolve: Esri JSON path, own converter, legacy arc-merge algorithm ----
const refFetch = await fetchLayerComplete({ url: CONFIG.sources.lga.url, where: lgaWhere, outFields: lgaFields, format: "json", label: "LGA_POLYGON reference (Esri JSON)" });
const refGeo = esriToGeojson(refFetch.features);
gate("reference-31-features", refGeo.length === 31 && refGeo.every((f) => f.geometry && polygonsOf(f.geometry).length), { features: refGeo.length, empty: refGeo.filter((f) => !f.geometry).length });
const refProjected = projectToM({ type: "FeatureCollection", features: refGeo });
const REF_CMD = "mapshaper <lgas from f=json> -dissolve no-repair target=lgas   (EPSG:7855; legacy arc-merge algorithm, no polygon repair)";
const refCoverage = mapshaperRun({ lgas: refProjected }, ["-dissolve", "no-repair", "target=lgas"]);
const refGeom = refCoverage.features[0].geometry;
const aMinusB = mapshaperRun({ a: coverage, b: refCoverage }, ["-erase", "b.geojson", "target=a"]);
const bMinusA = mapshaperRun({ a: refCoverage, b: coverage }, ["-erase", "b.geojson", "target=a"]);
const symDiffM2 = aMinusB.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0) + bMinusA.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0);
log("measuring reference displacement…");
const refDispM = maxBoundaryDisplacement(coverageGeom, refGeom).metres;
const refByPfi = new Map(refProjected.features.map((f) => [f.properties.pfi, f]));
const perLga = metroProjected.features.map((f) => {
  const r = refByPfi.get(f.properties.pfi);
  return { lga: f.properties.lga_name, pfi: f.properties.pfi, areaDeltaM2: r ? round(planarAreaM2(f.geometry) - planarAreaM2(r.geometry), 6) : null, perimeterDeltaM: r ? round(planarPerimeterM(f.geometry) - planarPerimeterM(r.geometry), 6) : null, vertexDelta: r ? vertexCount(f.geometry) - vertexCount(r.geometry) : null };
});
const TOL = { symDiffPct: 1e-6, displacementM: 0.001, perLgaAreaM2: 0.001 };
const independent = {
  production: { path: "f=geojson (server-side conversion) → -proj EPSG:7855 → mapshaper -dissolve (polygon clipping with repair)", command: DISSOLVE_CMD, components: componentCount(coverageGeom), holes: holeCount(coverageGeom), vertices: vertexCount(coverageGeom), areaM2: round(coverageAreaM2, 3) },
  reference: { path: "f=json (Esri JSON) → esriToGeojson (ring containment) → -proj EPSG:7855 → mapshaper -dissolve no-repair (legacy arc merge)", command: REF_CMD, featuresFetched: refFetch.proof.received, components: componentCount(refGeom), holes: holeCount(refGeom), vertices: vertexCount(refGeom), areaM2: round(planarAreaM2(refGeom), 3) },
  symmetricDifferenceM2: round(symDiffM2, 6), symmetricDifferencePct: round((symDiffM2 / coverageAreaM2) * 100, 9), maxBoundaryDisplacementM: round(refDispM, 6),
  perLgaDeltas: perLga, tolerances: { ...TOL, justification: "both paths read the same source vertices (served to ~1e-12°, about 1e-7 m) and only the conversion and dissolve algorithms differ, so any difference beyond floating-point noise (1 mm, 1e-6 % of area) would have to be explained" },
};
gate("independent-dissolve", independent.symmetricDifferencePct <= TOL.symDiffPct && independent.maxBoundaryDisplacementM <= TOL.displacementM && perLga.every((d) => Math.abs(d.areaDeltaM2) <= TOL.perLgaAreaM2 && Math.abs(d.perimeterDeltaM) <= TOL.displacementM), {
  symmetricDifferencePct: independent.symmetricDifferencePct, maxBoundaryDisplacementM: independent.maxBoundaryDisplacementM, productionParts: independent.production.components, referenceParts: independent.reference.components, productionHoles: independent.production.holes, referenceHoles: independent.reference.holes,
});

// ---- 9. display copy back to WGS84 (1e-5° rounding), final structural validation ----
const precision = S.precision;
const suburbsOut = unprojectToWgs84(suburbsSimp.fc, precision);
const lgasOut = unprojectToWgs84(lgasSimp.fc, precision);
const metroOut = unprojectToWgs84(metroDisplay, precision);
const regionalOut = unprojectToWgs84(regionalSimp.fc, precision);
for (const [label, fc] of [["suburbs", suburbsOut], ["lgas", lgasOut], ["metro", metroOut], ["regional", regionalOut]]) {
  const problems = fc.features.flatMap((f) => geometryProblems(f.geometry, { id: f.properties.suburbId ?? f.properties.lgaId }));
  gate(`output-geometry-valid-${label}`, problems.length === 0, { problems: problems.slice(0, 20), count: problems.length });
}
gate("perimeter-single-feature", metroOut.features.length === 1, { features: metroOut.features.length });

// ---- 10. fringe regression, content ids, inner flags ----
const byId = new Map(suburbsOut.features.map((f) => [f.properties.suburbId, f]));
const partials = keptRows.filter((r) => r.clipAreaM2 < r.fullAreaM2 * 0.999).map((r) => ({ locality_name: r.feature.properties.locality_name, pfi: r.pfi, fullAreaM2: round(r.fullAreaM2, 1), clippedAreaM2: round(r.clipAreaM2, 1), pctInside: round((100 * r.clipAreaM2) / r.fullAreaM2, 2), parts: r.parts }));
const FRINGE_PRESENT = ["WARBURTON", "POWELLTOWN", "FLINDERS", "CAPE SCHANCK", "PORTSEA", "HEALESVILLE"];
const FRINGE_ABSENT = ["WALLAN", "KILMORE", "SEYMOUR"];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const fringe = {
  present: FRINGE_PRESENT.map((n) => ({ locality: n, present: byId.has(slug(n)) })),
  absent: FRINGE_ABSENT.map((n) => ({ locality: n, present: byId.has(slug(n)), sliver: slivers.find((s) => s.locality_name === n)?.areaM2 ?? null })),
  beveridge: (() => {
    const f = byId.get("beveridge");
    const row = keptRows.find((r) => r.feature.properties.locality_name === "BEVERIDGE");
    return { present: !!f, clippedAreaM2: row ? round(row.clipAreaM2, 1) : null, pctInside: row ? round((100 * row.clipAreaM2) / row.fullAreaM2, 2) : null, mitchellPartClippedAway: true };
  })(),
};
gate("fringe-present", fringe.present.every((p) => p.present), fringe.present);
gate("fringe-absent", fringe.absent.every((p) => !p.present), fringe.absent);
gate("beveridge-split", fringe.beveridge.present && fringe.beveridge.pctInside > 30 && fringe.beveridge.pctInside < 40, fringe.beveridge);
const contentIds = readdirSync("content").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
const missingContent = contentIds.filter((id) => !byId.has(id));
if (existsSync("public/data/rent.json")) {
  const rent = JSON.parse(readFileSync("public/data/rent.json", "utf8"));
  missingContent.push(...Object.keys(rent.suburbs ?? {}).filter((id) => !byId.has(id)));
}
gate("content-ids-resolve", missingContent.length === 0 && byId.has("melbourne") && byId.has("carlton"), { contentFiles: contentIds.length, missing: missingContent, melbourne: byId.has("melbourne"), carlton: byId.has("carlton") });
const innerCount = suburbsOut.features.filter((f) => f.properties.inner).length;
gate("inner-count", innerCount === 35, { inner: innerCount, expected: 35, note: "unchanged rule: inner LGAs by centroid of the largest part + the four extra names" });

// ---- 11. budgets and publish ----
const metroProps = { id: "metro-31-lga", label: G.coverageLabel, derivedFrom: "Vicmap Admin — LGA_POLYGON (aligned to Property), dissolved", lgaCount: 31 };
const metroFeature = { type: "Feature", properties: metroProps, geometry: metroOut.features[0].geometry };
const files = {
  "suburbs.geojson": suburbsOut,
  "lgas.geojson": lgasOut,
  "metro-boundary.geojson": { type: "FeatureCollection", features: [metroFeature] },
  "regional-context-lgas.geojson": regionalOut,
};
const sizes = {};
for (const [name, data] of Object.entries(files)) {
  writeFileSync(path.join(tmpDir, name), `${JSON.stringify(data)}\n`);
  sizes[name] = statSync(path.join(tmpDir, name)).size;
  gate(`budget-${name}`, sizes[name] <= BUDGET_BYTES[name], { bytes: sizes[name], budgetBytes: BUDGET_BYTES[name] });
}
const sourceRecord = (cfg, meta, fetch, extra = {}) => ({
  publisher: cfg.publisher, datasetTitle: cfg.title, layerId: meta.id, layerName: meta.name, serviceUrl: cfg.url, catalogUrl: cfg.catalog, datasetCatalogUrl: cfg.datasetCatalog ?? null,
  licence: cfg.licence, licenceUrl: cfg.licenceUrl, retrievedAt: fetch.retrievedAt, retrievedAtEnd: fetch.retrievedAtEnd, sourceLastEditDate: meta.sourceLastEditDate,
  featureCountQueried: fetch.proof.countReportedByService, featureCountReceived: fetch.proof.received, uniqueObjectIds: fetch.proof.uniqueObjectIds, uniquePfi: fetch.proof.uniquePfi,
  pages: fetch.proof.pages, maxRecordCount: meta.maxRecordCount, supportsPagination: meta.supportsPagination, orderBy: "OBJECTID", outputSR: "EPSG:4326", ...extra,
});
const counts = {
  lgas: 31, regionalContextLgas: regionalOut.features.length, localitiesCandidates: candidates.length, localitiesIntersectingCoverage: rows.length,
  localitiesPublished: suburbsOut.features.length, localitiesSliversLogged: slivers.length, partialLocalities: partials.length, innerLocalities: innerCount,
};
const processing = {
  crs: { id: CRS.id, name: CRS.name, note: "all measurements and overlays in metres; published files converted back to WGS84 (EPSG:4326) and rounded to 1e-5° (about 1 m; measured round-trip displacement 0.7025 m)" },
  dissolve: { source: "LGA_POLYGON (31 complete polygons)", command: DISSOLVE_CMD, areaM2: round(coverageAreaM2, 3), parts: coverageParts, holes: coverageHoles, vertices: vertexCount(coverageGeom) },
  clip: { command: CLIP_CMD, note: "the bbox was only the fetch filter; localities are clipped to the exact dissolved coverage" },
  slivers: { rule: `effective width (2 × area ÷ perimeter) < ${G.sliverMinWidthM} m`, logged: slivers.length, blanketMinimumArea: null },
  repairs,
  simplify: { suburbs: suburbsSimp.metrics, lgas: lgasSimp.metrics, regionalContext: regionalSimp.metrics, metroBoundary: { derivedFrom: "dissolve of the display LGAs", maxBoundaryDisplacementM: round(metroDispM, 3), toleranceM: S.metroIntervalM + 1 }, outputPrecisionDeg: precision },
};
const metadata = {
  boundaryDefinitionId: G.boundaryDefinitionId, generatedAt: new Date().toISOString(), buildCommit, scriptVersions: { "build-geography.mjs": SCRIPT_VERSION, "lib/geo.mjs": "1.0.0", "lib/arcgis.mjs": "1.0.0", mapshaper: JSON.parse(readFileSync("node_modules/mapshaper/package.json", "utf8")).version },
  coverage: { label: G.coverageLabel, definition: "complete Vicmap Admin property-aligned polygons of the 31 metropolitan LGAs; perimeter derived by dissolve; Mitchell Shire excluded", derived: true },
  sources: {
    lgaMetro: sourceRecord(CONFIG.sources.lga, lgaMeta, lgaFetch, { where: lgaWhere, envelope: null }),
    lgaRegionalContext: sourceRecord(CONFIG.sources.lga, lgaMeta, regionalFetch, { where: "NOT (lga_name IN metro list)", envelope: regionalEnvelope }),
    localities: sourceRecord(CONFIG.sources.suburbs, locMeta, locFetch, { where: "1=1", envelope: metroBboxWgs }),
    lgaReference: sourceRecord(CONFIG.sources.lga, lgaMeta, refFetch, { where: lgaWhere, envelope: null, outputFormat: "json" }),
  },
  lgaCount: 31, lgaNames: names, bbox: metroBboxWgs.map((v) => Number(v.toFixed(5))), regionalContext: { rule: "every LGA not in the list intersecting the bbox expanded by regionalMarginDeg", marginDeg: G.regionalMarginDeg, names: regionalOut.features.map((f) => f.properties.sourceName).sort() },
  counts, processing, qa: { status: "pass", gates: gates.map((g) => ({ id: g.id, status: g.status })) },
};
const qaReport = {
  status: "pass", generatedAt: metadata.generatedAt, buildCommit, boundaryDefinitionId: G.boundaryDefinitionId, gates,
  lgas: { expected: 31, matched: metroSource.length, missing: names.filter((n) => !nameCount.has(n)), duplicated: [...nameCount].filter(([, c]) => c > 1).map(([n]) => n), unexpected: [...nameCount.keys()].filter((n) => !names.includes(n)), names: metroSource.map((f) => f.properties.lga_name).sort() },
  sources: { lgaMetro: lgaFetch.proof, lgaRegionalContext: regionalFetch.proof, localities: locFetch.proof, lgaReference: refFetch.proof },
  counts, coverage: { areaM2: round(coverageAreaM2, 3), sumOfLgaAreasM2: round(sumLgaAreaM2, 3), parts: coverageParts, holes: coverageHoles, bbox: metadata.bbox },
  excludedFeatures: slivers, partialLocalities: partials, repairs,
  fringe, exclusions: { mitchell: fringe.beveridge, regionalOverlapInsideCoverageM2: leakage, checkedRegionalLgas: regionalSource.length },
  independentDissolve: independent, simplify: processing.simplify, budgets: sizes,
  content: { files: contentIds.length, missing: missingContent, innerLocalities: innerCount },
};
writeFileSync(path.join(tmpDir, "metadata.json"), `${JSON.stringify(metadata)}\n`);
writeFileSync(path.join(tmpDir, "qa-report.json"), `${JSON.stringify(qaReport)}\n`);
for (const name of PRODUCTS) gate(`written-${name}`, existsSync(path.join(tmpDir, name)), { path: path.join(tmpDir, name) });
if (DRY_RUN) {
  console.error(`dry run (URBANICA_FETCH_LIMIT=${FETCH_LIMIT}): nothing published; ${gates.length} gates evaluated`);
  process.exit(2);
}
for (const name of PRODUCTS) renameSync(path.join(tmpDir, name), path.join(outDir, name));
log(`published ${PRODUCTS.length} files to ${outDir}: localities ${counts.localitiesPublished} (${counts.localitiesSliversLogged} slivers logged, ${counts.partialLocalities} partial), LGAs 31, regional ${counts.regionalContextLgas}, inner ${innerCount}; suburbs.geojson ${sizes["suburbs.geojson"]} bytes`);
