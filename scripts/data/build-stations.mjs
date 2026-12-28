// Build public/data/stations.geojson: railway stations of the CBD and
// Southbank (SPEC MVP: "streets and stations only in the CBD and Southbank").
// Repeatable: all knobs in config/city.json. Run: node scripts/data/build-stations.mjs
//
// Pipeline: OSM main API /map in the same grid as the streets build
//           -> railway=station features (nodes as points, station ways as
//              centroids) -> dedup by OSM id -> keep points inside the box
//           -> public/data/stations.geojson with properties {name, class}
// Same source and licence as the street tiles (OpenStreetMap, ODbL).
import { CONFIG, log, writeJson, fetchWithRetry, sleep, centroidOfPolygon, parseOsmXml } from "./lib/shared.mjs";

const stations = CONFIG.stations;
const [xmin, ymin, xmax, ymax] = stations.bboxWgs84;
const { cols, rows } = stations.osmGrid;

// 1. grid fetch of OSM XML cells (cells are non-overlapping, but a way that
//    crosses a cell edge is returned complete by every cell it touches)
const cellW = (xmax - xmin) / cols;
const cellH = (ymax - ymin) / rows;
const cells = [];
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    cells.push([xmin + c * cellW, ymin + r * cellH, xmin + (c + 1) * cellW, ymin + (r + 1) * cellH]);
  }
}
const tagged = new Map(); // dedup key -> { name, railway, point }
for (const cell of cells) {
  const url = `${stations.osmApi}?bbox=${cell.join(",")}`;
  log("fetching OSM cell", url);
  const res = await fetchWithRetry(url, { headers: { "User-Agent": CONFIG.userAgent }, tries: 3, waitMs: 30000 });
  const { nodes, nodeTags, ways } = parseOsmXml(await res.text());
  // station nodes
  for (const [id, tags] of nodeTags) {
    if (!stations.railwayValues.includes(tags.railway)) continue;
    tagged.set(`n${id}`, {
      name: tags.name ?? "",
      railway: tags.railway,
      point: nodes.get(id),
    });
  }
  // station ways: centroid of the (closed) way polygon
  for (const way of ways) {
    if (!stations.railwayValues.includes(way.tags.railway)) continue;
    const nds = way.nds.map((id) => nodes.get(id));
    if (nds.some((p) => !p) || nds.length < 3) continue;
    tagged.set(`w${way.id}`, {
      name: way.tags.name ?? "",
      railway: way.tags.railway,
      point: centroidOfPolygon([nds]),
    });
  }
  await sleep(1200); // be polite to the OSM API
}
log(`station features: ${tagged.size}`);

// 2. keep points inside the box (a way returned by a cell can stick out), sort
// by name so the file is stable between runs
const kept = [...tagged.values()].filter((f) => {
  const [lon, lat] = f.point;
  return lon >= xmin && lon <= xmax && lat >= ymin && lat <= ymax;
});
log(`stations inside the box: ${kept.length}`);

// 3. write (coordinates rounded to the project's ~1 m precision, like the
// mapshaper output of the other files)
const round = (v) => Number((Math.round(v / CONFIG.simplify.precision) * CONFIG.simplify.precision).toFixed(5));
const features = kept
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((f) => ({
    type: "Feature",
    properties: { name: f.name, class: f.railway },
    geometry: { type: "Point", coordinates: [round(f.point[0]), round(f.point[1])] },
  }));
if (!features.length) throw new Error("no station features produced — check the OSM data or config.stations");
const out = writeJson("public/data/stations.geojson", { type: "FeatureCollection", features });
log(`wrote ${out} (${features.length} stations)`);
for (const f of features) log("station:", f.properties.name, JSON.stringify(f.geometry.coordinates));
