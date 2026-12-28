// Build public/data/water.geojson: water of metropolitan Melbourne.
// Repeatable: all knobs in config/city.json. Run: node scripts/data/build-water.mjs
//
// Pipeline: Vicmap Hydro HY_WATER_AREA_POLYGON (rivers, lakes, wetlands) + OSM
//           natural=bay relations for Port Phillip and Western Port (via Nominatim)
//           -> clip to the metro map extent -> drop slivers -> simplify.
// The bays are not covered by Vicmap Hydro (marine water below low tide belongs
// to no LGA and no hydro feature), and LGA polygons are land-only, so water is
// clipped to the map extent rectangle rather than the LGA union.
import { CONFIG, arcgisGeojson, log, mapshaperJson, writeJson, areaM2, fetchWithRetry } from "./lib/shared.mjs";

const { metro } = CONFIG;
const bays = CONFIG.water?.bays ?? [
  { query: "Port Phillip", name: "Port Phillip Bay" },
  { query: "Western Port", name: "Western Port Bay" },
];

// 1. water areas in the metro bbox
log("fetching water areas with envelope", metro.bboxWgs84);
const water = await arcgisGeojson({ url: CONFIG.sources.water.url, where: "1=1", envelope: metro.bboxWgs84, outFields: "name,feature_type_code" });
log(`Vicmap hydro polygons in bbox: ${water.features.length}`);

// 2. bays as polygons from OSM via Nominatim (one request per bay, ~1/s per policy)
const nominatim = CONFIG.water?.nominatim ?? "https://nominatim.openstreetmap.org/search";
for (const { query, name } of bays) {
  const url = `${nominatim}?q=${encodeURIComponent(query)}&format=jsonv2&polygon_geojson=1&limit=1`;
  const res = await fetchWithRetry(url, { headers: { "User-Agent": CONFIG.userAgent } });
  const hits = await res.json();
  if (!hits.length || !hits[0].geojson) throw new Error(`Nominatim returned no polygon for ${query}`);
  const geom = hits[0].geojson;
  log(`bay ${name}: ${geom.type} from OSM ${hits[0].osm_type}/${hits[0].osm_id}`);
  water.features.push({ type: "Feature", properties: { name }, geometry: geom });
}

// 3. clip to the metro map extent, keep name, drop slivers
const [xmin, ymin, xmax, ymax] = metro.bboxWgs84;
const extent = {
  type: "FeatureCollection",
  features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[xmin, ymin], [xmax, ymin], [xmax, ymax], [xmin, ymax], [xmin, ymin]]] } }],
};
const clipped = mapshaperJson(
  { water, extent },
  ["-clip", "extent.geojson", "-filter-fields", "name"],
);
// keep anything of decent size, and smaller named water (rivers, named lakes)
const minBig = CONFIG.dropBelowAreaM2;
const minNamed = CONFIG.dropBelowAreaM2 / 10;
const kept = clipped.features.filter((f) => {
  const a = areaM2(f.geometry);
  return a >= minBig || (f.properties.name && a >= minNamed);
});
log(`water polygons after clip and sliver drop: ${kept.length}`);

// 4. simplify, round to ~1 m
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
