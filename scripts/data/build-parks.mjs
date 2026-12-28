// Build public/data/parks.geojson: parks of metropolitan Melbourne.
// Repeatable: all knobs in config/city.json. Run: node scripts/data/build-parks.mjs
//
// Pipeline: Vicmap FOI_POLYGON reserves (park, gardens, city square, conservation
//           park, zoo) -> clip to metro area -> drop slivers -> simplify.
// Note: VEAC Open Space Inventory is the dataset named in SPEC, but its files are
// only distributed through the DEECA Datashare order cart (account required), so
// this stand-in uses Vicmap FOI reserves. REQUEST logged in docs/progress/B.md.
import { CONFIG, arcgisGeojson, log, mapshaperJson, writeJson, areaM2 } from "./lib/shared.mjs";

const { metro } = CONFIG;
const PARK_SUBTYPES = ["park", "gardens", "city square", "conservation park", "zoo"]; // cemetery excluded

// 1. metro clip area
const lgaWhere = `lga_name IN (${[...metro.lgaNames, ...metro.extraLgasInsideUrbanGrowthBoundary].map((n) => `'${n}'`).join(",")})`;
const lgas = await arcgisGeojson({ url: CONFIG.sources.lga.url, where: lgaWhere, outFields: "lga_name" });
const uga = await arcgisGeojson({ url: CONFIG.sources.urbanGrowthArea.url, where: "zone_code='GAIC'", envelope: metro.bboxWgs84, outFields: "lga" });
const mitchell = lgas.features.filter((f) => f.properties.lga_name === "MITCHELL");
const ugaMitchell = mapshaperJson(
  { uga, mitch: { type: "FeatureCollection", features: mitchell } },
  ["-clip", "mitch.geojson"],
).features;
const metroArea = {
  type: "FeatureCollection",
  features: [...lgas.features.filter((f) => metro.lgaNames.includes(f.properties.lga_name)), ...ugaMitchell],
};

// 2. park reserves in the metro bbox
const where = `feature_type='reserve' AND feature_subtype IN (${PARK_SUBTYPES.map((s) => `'${s}'`).join(",")})`;
log("fetching parks:", where);
const parks = await arcgisGeojson({ url: CONFIG.sources.parks.url, where, envelope: metro.bboxWgs84, outFields: "name,feature_subtype" });
log(`park candidates in bbox: ${parks.features.length}`);

// 3. clip to metro, drop slivers, keep name
const clipped = mapshaperJson(
  { parks, area: metroArea },
  ["-clip", "area.geojson", "-filter-fields", "name"],
);
// keep parks visible at city overview zoom; smaller named reserves worth a dot
const minBig = CONFIG.dropBelowAreaM2;
const minNamed = CONFIG.dropBelowAreaM2 / 2.5;
const kept = clipped.features.filter((f) => {
  const a = areaM2(f.geometry);
  return a >= minBig || (f.properties.name && a >= minNamed);
});
log(`park polygons after clip and sliver drop: ${kept.length}`);

// 4. simplify, round to ~1 m
const simplified = mapshaperJson(
  { parks: { type: "FeatureCollection", features: kept } },
  ["-simplify", `${CONFIG.simplify.parksPercent}%`, "keep-shapes"],
  { precision: CONFIG.simplify.precision },
);
if (!simplified.features.length) throw new Error("no park polygons produced");
for (const f of simplified.features) if (typeof f.properties.name !== "string") f.properties.name = "";
log(`park polygons written: ${simplified.features.length}`);

const out = writeJson("public/data/parks.geojson", simplified);
log(`wrote ${out}`);
