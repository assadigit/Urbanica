#!/usr/bin/env node
// Feasibility spike for Urbanica, step 2: curate the Protomaps extract into the
// dataset the map would actually host - roads, a chosen set of landmark kinds and
// water - at the zooms the street layers use, with only the properties the style
// needs, written as plain MVT files.
//
// Usage:
//   NODE_PATH=/tmp/pmtiles-cli/node_modules node spike-curate-tiles.cjs <archive.pmtiles> <outDir>
// Env: ZOOMS=14,15  KEEP=roads,pois,water
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const pmtiles = require("pmtiles");
const { VectorTile } = require("@mapbox/vector-tile");
const Pbf = require("pbf");
const vtPbf = require("vt-pbf");

const [archivePath, outDir] = process.argv.slice(2);
const ZOOMS = (process.env.ZOOMS || "14,15").split(",").map(Number);
const KEEP = (process.env.KEEP || (process.env.EXPAND === "1" ? "roads,pois,water,landuse" : "roads,pois,water")).split(",");

/** Landmark kinds kept from the pois layer (raw OSM values as Protomaps encodes them). */
const LANDMARK_KINDS = new Set([
  "museum", "gallery", "arts_centre", "attraction", "stadium", "station", "casino", "library",
  "university", "college", "hospital", "zoo", "aquarium", "theatre", "market", "conference_centre",
  "exhibition_centre", "monument", "memorial", "winery", "aerodrome", "landmark", " observatory",
  "botanical_garden", "lighthouse", "castle", "fort", "palace", "cultural_centre", "community_centre",
  "government_office", "townhall", "courthouse", "prison", "fire_station", "police", "post_office",
  "train_station", "bus_station", "ferry_terminal", "pier", "marina", "golf_course", "ski_resort",
  "theme_park", "water_park", "playground", "nature_reserve", "wildlife_park", "planetarium", "hall",
]);
/** Properties kept per layer. */
const PROPS = {
  pois: ["name", "kind", "min_zoom"],
  roads: ["kind", "kind_detail", "name", "ref", "min_zoom", "is_bridge", "is_tunnel"],
  water: ["kind", "name", "min_zoom"],
  landuse: ["kind", "name", "min_zoom"],
};
/** Extra point kinds kept when EXPAND=1: public transport stops and taxi ranks. */
const EXTRA_KINDS = new Set(["station", "tram_stop", "bus_stop", "taxi"]);
/** Land-use kinds kept when EXPAND=1: the small parks Vicmap's reserves leave out. */
const LANDUSE_KINDS = new Set(["park", "garden", "playground", "nature_reserve", "zoo"]);
const EXPAND = process.env.EXPAND === "1";

const pick = (props, keys) => {
  const out = {};
  for (const k of keys) if (props[k] !== undefined && props[k] !== null) out[k] = props[k];
  return out;
};

/** A layer view holding only the kept features with only the kept properties. */
const curatedLayer = (name, layer, keepFeature) => {
  const features = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    if (!keepFeature(f)) continue;
    features.push({
      id: f.id,
      type: f.type,
      properties: pick(f.properties, PROPS[name] ?? Object.keys(f.properties)),
      loadGeometry: () => f.loadGeometry(),
      extent: f.extent,
    });
  }
  // version 2 = MVT spec 2 (MapLibre warns on tiles written as version 1)
  return { name, version: 2, extent: layer.extent, length: features.length, feature: (i) => features[i] };
};

(async () => {
  if (!archivePath || !outDir) {
    console.error("usage: node spike-curate-tiles.cjs <archive.pmtiles> <outDir>");
    process.exit(2);
  }
  const whole = fs.readFileSync(archivePath);
  const source = {
    getKey: () => archivePath,
    // the library constructs a DataView from `data`, so it must be an ArrayBuffer
    getBytes: async (offset, length) => ({ data: whole.buffer.slice(whole.byteOffset + offset, whole.byteOffset + offset + length) }),
  };
  const archive = new pmtiles.PMTiles(source);
  const { minLon, minLat, maxLon, maxLat } = await archive.getHeader();
  const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
  const latToY = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
  };

  const landmarkNames = new Map(); // kind -> Set of names
  const roadFeatures = {};
  let files = 0;
  let bytes = 0;
  let gzip = 0;
  let largest = 0;
  const perZoom = {};

  for (const z of ZOOMS) {
    const x0 = Math.floor(lonToX(minLon, z)), x1 = Math.floor(lonToX(maxLon, z));
    const y0 = Math.floor(latToY(maxLat, z)), y1 = Math.floor(latToY(minLat, z));
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const tile = await archive.getZxy(z, x, y);
        if (!tile) continue;
        const vt = new VectorTile(new Pbf(tile.data));
        const layers = {};
        for (const name of KEEP) {
          const layer = vt.layers[name];
          if (!layer || !layer.length) continue;
          const keep =
            name === "pois"
              ? (f) => (LANDMARK_KINDS.has(f.properties.kind) || (EXPAND && EXTRA_KINDS.has(f.properties.kind))) && !!f.properties.name
              : name === "landuse"
                ? (f) => LANDUSE_KINDS.has(f.properties.kind)
                : () => true;
          const curated = curatedLayer(name, layer, keep);
          if (curated.length) layers[name] = curated;
        }
        if (z === Math.max(...ZOOMS)) {
          for (let i = 0; i < (layers.pois?.length ?? 0); i++) {
            const f = layers.pois.feature(i);
            const set = landmarkNames.get(f.properties.kind) ?? new Set();
            set.add(f.properties.name);
            landmarkNames.set(f.properties.kind, set);
          }
          for (let i = 0; i < (vt.layers.roads?.length ?? 0); i++) {
            const kind = vt.layers.roads.feature(i).properties.kind ?? "(none)";
            roadFeatures[kind] = (roadFeatures[kind] || 0) + 1;
          }
        }
        if (!Object.keys(layers).length) continue;
        const pbf = vtPbf.fromVectorTileJs({ layers });
        const file = path.join(outDir, String(z), String(x), `${y}.pbf`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, pbf);
        files++;
        bytes += pbf.length;
        gzip += zlib.gzipSync(pbf).length;
        if (pbf.length > largest) largest = pbf.length;
        perZoom[z] ??= { files: 0, bytes: 0 };
        perZoom[z].files++;
        perZoom[z].bytes += pbf.length;
      }
  }

  const mb = (b) => `${(b / 1e6).toFixed(2)} MB`;
  console.log(`zooms ${ZOOMS.join(",")}; layers ${KEEP.join(",")}`);
  for (const z of Object.keys(perZoom)) console.log(`  z${z}: ${perZoom[z].files} files, ${mb(perZoom[z].bytes)}`);
  console.log(`total: ${files} files, ${mb(bytes)} raw, ${mb(gzip)} if gzip were applied, largest ${largest} B, avg ${(bytes / files / 1e3).toFixed(1)} KB`);
  console.log(`\nLandmarks kept (distinct names at z${Math.max(...ZOOMS)}):`);
  const total = [...landmarkNames.values()].reduce((s, v) => s + v.size, 0);
  for (const [kind, names] of [...landmarkNames].sort((a, b) => b[1].size - a[1].size))
    console.log(`  ${kind.padEnd(20)} ${names.size}`);
  console.log(`  total ${total}`);
  console.log(`\nRoad features at z${Math.max(...ZOOMS)}: ${Object.entries(roadFeatures).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ")}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
