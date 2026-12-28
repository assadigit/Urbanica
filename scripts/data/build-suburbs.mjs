// Build public/data/suburbs.geojson: metropolitan Melbourne locality boundaries.
// Repeatable: all knobs in config/city.json. Run: node scripts/data/build-suburbs.mjs
//
// Pipeline: Vicmap LOCALITY_POLYGON -> clip to metro area (31 LGAs + Mitchell inside UGA)
//           -> drop clip slivers -> suburbId/name/inner -> simplify keeping shared borders.
import {
  CONFIG, arcgisGeojson, log, mapshaperJson, writeJson, areaM2, centroidOfPolygon, pointInPolygons, bboxOf,
} from "./lib/shared.mjs";

const FETCH_LIMIT = Number(process.env.URBANICA_FETCH_LIMIT ?? 0); // 0 = unlimited

const { metro, inner } = CONFIG;

// 1. LGAs for the metro union and the inner test
const lgaWhere = `lga_name IN (${[...metro.lgaNames, ...metro.extraLgasInsideUrbanGrowthBoundary].map((n) => `'${n}'`).join(",")})`;
log("fetching LGAs:", lgaWhere);
const lgas = await arcgisGeojson({ url: CONFIG.sources.lga.url, where: lgaWhere, outFields: "lga_name" });
log(`LGA features: ${lgas.features.length}`);

const metroLgas = lgas.features.filter((f) => metro.lgaNames.includes(f.properties.lga_name));
const mitchell = lgas.features.filter((f) => f.properties.lga_name === "MITCHELL");

// 2. Melbourne growth corridors (GAIC = Growth Areas Infrastructure Contribution land, inside the
//    urban growth boundary), clipped to Mitchell: the Mitchell part of metropolitan Melbourne
log("fetching Urban Growth Area (PLAN_UGA, GAIC corridors)");
const uga = await arcgisGeojson({ url: CONFIG.sources.urbanGrowthArea.url, where: "zone_code='GAIC'", envelope: metro.bboxWgs84, outFields: "lga" });
const ugaMitchell = mapshaperJson(
  { uga, mitch: { type: "FeatureCollection", features: mitchell } },
  ["-clip", "mitch.geojson"],
).features;
log(`UGA parts clipped to Mitchell: ${ugaMitchell.length}`);

// metro area = 31 metro LGAs + Mitchell∩UGA
const metroArea = {
  type: "FeatureCollection",
  features: [
    ...metroLgas,
    ...ugaMitchell.map((f) => ({ type: "Feature", properties: {}, geometry: f.geometry })),
  ],
};

// 3. Localities within the metro bbox
log("fetching localities with envelope", metro.bboxWgs84);
const localities = await arcgisGeojson({ url: CONFIG.sources.suburbs.url, where: "1=1", envelope: metro.bboxWgs84, outFields: "locality_name,gazetted_locality_name" });
if (FETCH_LIMIT > 0) localities.features = localities.features.slice(0, FETCH_LIMIT);
log(`locality candidates in bbox: ${localities.features.length}`);

// 4. Clip localities to the metro area
const clipped = mapshaperJson(
  { loc: localities, area: metroArea },
  ["-clip", "area.geojson", "target=loc", "-filter-fields", "locality_name,gazetted_locality_name"],
);
log(`localities after metro clip: ${clipped.features.length}`);

// 5. Drop clip slivers below the configured area
const kept = clipped.features.filter((f) => areaM2(f.geometry) >= CONFIG.dropBelowAreaM2);
log(`localities after dropping slivers < ${CONFIG.dropBelowAreaM2} m²: ${kept.length}`);

// 6. Attributes: suburbId, name, inner
const innerLgaGeoms = metroLgas.filter((f) => inner.lgaNames.includes(f.properties.lga_name)).map((f) => f.geometry);
const idCount = new Map();
for (const f of kept) {
  const rawName = f.properties.locality_name || f.properties.gazetted_locality_name || "";
  let suburbId = rawName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (idCount.has(suburbId)) {
    const n = idCount.get(suburbId) + 1;
    idCount.set(suburbId, n);
    suburbId = `${suburbId}-${n}`;
    log(`WARNING duplicate locality name ${rawName}; suburbId becomes ${suburbId}`);
  } else idCount.set(suburbId, 1);
  const centroid = centroidOfPolygon(f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates[0]);
  const innerFlag = inner.extraSuburbNames.includes(rawName) || pointInPolygons(centroid, innerLgaGeoms);
  const name = rawName
    .toLowerCase()
    .replace(/(^|[\s-])([a-z])/g, (_m, p1, p2) => p1 + p2.toUpperCase());
  f.properties = { suburbId, name, inner: innerFlag };
}

// 7. Simplify keeping shared borders (single topology pass), round to ~1 m
const simplified = mapshaperJson(
  { loc: { type: "FeatureCollection", features: kept } },
  ["-simplify", `${CONFIG.simplify.suburbsPercent}%`, "keep-shapes"],
  { precision: CONFIG.simplify.precision },
);

// 8. Validate output and write
if (!simplified.features.length) throw new Error("no suburbs produced");
const innerFeatures = simplified.features.filter((f) => f.properties.inner);
log(`suburbs: ${simplified.features.length}, inner: ${innerFeatures.length}`);
const seen = new Set();
for (const f of simplified.features) {
  const p = f.properties;
  for (const k of ["suburbId", "name", "inner"]) if (!(k in p)) throw new Error(`missing property ${k} on ${JSON.stringify(p)}`);
  if (seen.has(p.suburbId)) throw new Error(`duplicate suburbId ${p.suburbId}`);
  seen.add(p.suburbId);
  p.inner = p.inner === true; // normalise to real booleans
}
if (innerFeatures.length === 0) throw new Error("no inner suburbs flagged");

const out = writeJson("public/data/suburbs.geojson", simplified);
log(`wrote ${out} with ${simplified.features.length} suburbs`);
log("inner bbox (for the opening view):", JSON.stringify(bboxOf({ type: "FeatureCollection", features: innerFeatures })));
