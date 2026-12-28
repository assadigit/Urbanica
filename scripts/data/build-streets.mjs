// Build public/data/streets/: vector tiles of CBD and Southbank streets.
// Repeatable: all knobs in config/city.json. Run: node scripts/data/build-streets.mjs
//
// Pipeline: OSM main API /map in a grid over the CBD+Southbank box
//           -> merge cells -> highway ways as LineStrings
//           -> mapshaper clip to the box -> geojson-vt slices -> MVT (vt-pbf)
//           -> public/data/streets/{z}/{x}/{y}.pbf + metadata.json
// Deps beyond package.json: geojson-vt, vt-pbf (REQUEST to Agent A to add them;
// until then install with: npm install --no-save geojson-vt@5.0.4 vt-pbf@3.1.3).
import { CONFIG, log, mapshaperJson, fetchWithRetry, sleep } from "./lib/shared.mjs";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const GeoJSONVT = (await import("geojson-vt")).default;
const vtPbf = await import("vt-pbf");

const streets = CONFIG.streets;
const [xmin, ymin, xmax, ymax] = streets.bboxWgs84;
const { cols, rows } = streets.osmGrid;

// 1. grid fetch of OSM XML cells
const cellW = (xmax - xmin) / cols;
const cellH = (ymax - ymin) / rows;
const cells = [];
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    cells.push([xmin + c * cellW, ymin + r * cellH, xmin + (c + 1) * cellW, ymin + (r + 1) * cellH]);
  }
}
const nodes = new Map(); // id -> [lon, lat]
const ways = new Map(); // id -> { highway, name, nds: [id] }
for (const cell of cells) {
  const url = `${streets.osmApi}?bbox=${cell.join(",")}`;
  log("fetching OSM cell", url);
  const res = await fetchWithRetry(url, { headers: { "User-Agent": CONFIG.userAgent }, tries: 3, waitMs: 30000 });
  const xml = await res.text();
  for (const m of xml.matchAll(/<node id="(\d+)"[^>]*lat="([-\d.]+)" lon="([-\d.]+)"/g)) {
    nodes.set(m[1], [Number.parseFloat(m[3]), Number.parseFloat(m[2])]);
  }
  for (const m of xml.matchAll(/<way id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g)) {
    const id = m[1];
    const body = m[2];
    const tags = {};
    for (const t of body.matchAll(/<tag k="([^"]+)" v="([^"]*)"/g)) tags[t[1]] = t[2];
    if (!tags.highway || !streets.highwayValues.includes(tags.highway)) continue;
    const nds = [...body.matchAll(/<nd ref="(\d+)"\/>/g)].map((n) => n[1]);
    if (nds.length < 2 || ways.has(id)) continue;
    ways.set(id, { highway: tags.highway, name: tags.name ?? "", nds });
  }
  await sleep(1200); // be polite to the OSM API
}
log(`OSM nodes: ${nodes.size}, highway ways: ${ways.size}`);

// 2. ways -> GeoJSON LineStrings (contiguous runs when nodes are missing at box edges)
const features = [];
for (const w of ways.values()) {
  const runs = [];
  let run = [];
  for (const id of w.nds) {
    const pt = nodes.get(id);
    if (pt) run.push(pt);
    else if (run.length) { runs.push(run); run = []; }
  }
  if (run.length) runs.push(run);
  for (const coords of runs) {
    if (coords.length < 2) continue;
    features.push({ type: "Feature", properties: { name: w.name, class: w.highway }, geometry: { type: "LineString", coordinates: coords } });
  }
}
log(`street segments: ${features.length}`);

// 3. clip to the box (drop points that fell outside cells)
const extent = {
  type: "FeatureCollection",
  features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[xmin, ymin], [xmax, ymin], [xmax, ymax], [xmin, ymax], [xmin, ymin]]] } }],
};
const clipped = mapshaperJson(
  { streets: { type: "FeatureCollection", features }, extent },
  ["-clip", "extent.geojson", "-filter-fields", "name,class", "-clean"],
);
log(`street segments after clip: ${clipped.features.length}`);

// 4. tile: geojson-vt slices -> MVT files
const tileDir = path.join(process.cwd(), "public", "data", "streets");
rmSync(tileDir, { recursive: true, force: true });
const tileIndex = new GeoJSONVT(JSON.parse(JSON.stringify(clipped)), {
  maxZoom: Math.max(...streets.tileZooms),
  minZoom: Math.min(...streets.tileZooms),
  buffer: 16,
  tolerance: 3,
});

const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const latToY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
let tileCount = 0;
let totalBytes = 0;
const [zmin, zmax] = streets.tileZooms;
for (let z = zmin; z <= zmax; z++) {
  const x0 = Math.floor(lonToX(xmin, z)), x1 = Math.ceil(lonToX(xmax, z)) - 1;
  const y0 = Math.floor(latToY(ymax, z)), y1 = Math.ceil(latToY(ymin, z)) - 1;
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const tile = tileIndex.getTile(z, x, y);
      // write every tile in the bounds range, even an empty one: the SPA
      // fallback would otherwise answer 200 HTML for a missing .pbf
      const pbf = vtPbf.fromGeojsonVt({ [streets.sourceLayer]: tile ?? { features: [] } });
      const file = path.join("public", "data", "streets", String(z), String(x), `${y}.pbf`);
      const abs = path.join(process.cwd(), file);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, pbf);
      tileCount++;
      totalBytes += pbf.length;
    }
  }
}
log(`tiles written: ${tileCount}, total bytes: ${totalBytes}`);

// 5. metadata for the map layer and for tests
const metadata = {
  layer: streets.sourceLayer,
  bounds: streets.bboxWgs84,
  label: streets.label,
  minzoom: zmin,
  maxzoom: zmax,
  tiles: tileCount,
  bytes: totalBytes,
  generated: new Date().toISOString(),
  source: "OpenStreetMap (ODbL)",
};
const outMeta = path.join(process.cwd(), "public", "data", "streets", "metadata.json");
mkdirSync(path.dirname(outMeta), { recursive: true });
writeFileSync(outMeta, `${JSON.stringify(metadata, null, 2)}\n`);
log(`wrote ${outMeta}`);
