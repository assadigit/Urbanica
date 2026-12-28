// Build public/data/water.geojson: water areas of metropolitan Melbourne.
// Repeatable: all knobs in config/city.json. Run: node scripts/data/build-water.mjs
//
// Pipeline: Vicmap Hydro HY_WATER_AREA_POLYGON (bays, rivers, lakes, reservoirs)
//           -> clip to metro area -> drop slivers -> simplify keeping shared borders.
import { CONFIG, arcgisGeojson, log, mapshaperJson, writeJson, areaM2 } from "./lib/shared.mjs";

const { metro } = CONFIG;

// 1. metro clip area: the metro LGAs (water fills the bays these LGAs cover) + Mitchell GAIC corridor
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

// 2. water areas in the metro bbox
log("fetching water areas with envelope", metro.bboxWgs84);
const water = await arcgisGeojson({ url: CONFIG.sources.water.url, where: "1=1", envelope: metro.bboxWgs84, outFields: "name,feature_type_code" });
log(`water candidates in bbox: ${water.features.length}`);

// 3. clip to metro, drop slivers, keep name
const clipped = mapshaperJson(
  { water, area: metroArea },
  ["-clip", "area.geojson", "-filter-fields", "name"],
);
const kept = clipped.features.filter((f) => areaM2(f.geometry) >= CONFIG.dropBelowAreaM2);
log(`water polygons after clip and sliver drop: ${kept.length}`);

// 4. simplify keeping shared borders, round to ~1 m
const simplified = mapshaperJson(
  { water: { type: "FeatureCollection", features: kept } },
  ["-simplify", `${CONFIG.simplify.waterPercent}%`, "keep-shapes"],
  { precision: CONFIG.simplify.precision },
);
if (!simplified.features.length) throw new Error("no water polygons produced");
for (const f of simplified.features) if (typeof f.properties.name !== "string") f.properties.name = "";
log(`water polygons written: ${simplified.features.length}`);

const out = writeJson("public/data/water.geojson", simplified);
log(`wrote ${out}`);
