#!/usr/bin/env node
// Feasibility spike, step 3: inventory of what the Protomaps extract already holds for
// public transport stops, taxi ranks, affordable shopping chains, tram tracks and parks,
// and how many bytes those features would add to the curated tile set.
//
// Usage:
//   NODE_PATH=/tmp/pmtiles-cli/node_modules node spike-inventory.cjs <archive.pmtiles>
"use strict";
const fs = require("node:fs");
const pmtiles = require("pmtiles");
const { VectorTile } = require("@mapbox/vector-tile");
const Pbf = require("pbf");
const vtPbf = require("vt-pbf");

const [archivePath] = process.argv.slice(2);
const Z = Number(process.env.ZOOM ?? 15);
const CHAINS = {
  costco: /costco/i,
  "panda mart": /panda\s*mart/i,
  aldi: /\baldi\b/i,
  daiso: /daiso/i,
  "reject shop": /reject shop/i,
  kmart: /kmart/i,
  "big w": /big w\b/i,
  target: /^target\b|\btarget$/i,
  "chemist warehouse": /chemist warehouse/i,
  bunnings: /bunnings/i,
};

(async () => {
  const whole = fs.readFileSync(archivePath);
  const source = {
    getKey: () => archivePath,
    getBytes: async (offset, length) => ({ data: whole.buffer.slice(whole.byteOffset + offset, whole.byteOffset + offset + length) }),
  };
  const archive = new pmtiles.PMTiles(source);
  const { minLon, minLat, maxLon, maxLat } = await archive.getHeader();
  const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
  const latToY = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
  };

  const poiKindCount = {}; // kind -> features at zoom Z
  const poiKindBytes = {}; // kind -> encoded bytes (feature alone) at zoom Z
  const chainHits = {}; // chain -> Set of names
  const roadKindKeys = {}; // kind -> Set of property keys seen
  let railFeatures = 0;
  let tramLike = 0;
  const landuseKindCount = {};
  let transitBytes = 0; // bus_stop + tram_stop + station + taxi features encoded with 3 props
  let files = 0;

  for (let z = Z; z <= Z; z++) {
    const x0 = Math.floor(lonToX(minLon, z)), x1 = Math.floor(lonToX(maxLon, z));
    const y0 = Math.floor(latToY(maxLat, z)), y1 = Math.floor(latToY(minLat, z));
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const tile = await archive.getZxy(z, x, y);
        if (!tile) continue;
        files++;
        const vt = new VectorTile(new Pbf(tile.data));
        const pois = vt.layers.pois;
        for (let i = 0; i < (pois?.length ?? 0); i++) {
          const f = pois.feature(i);
          const kind = f.properties.kind ?? "(none)";
          poiKindCount[kind] = (poiKindCount[kind] || 0) + 1;
          if (["bus_stop", "tram_stop", "station", "taxi"].includes(kind)) {
            const bytes = vtPbf.fromVectorTileJs({ layers: { pois: { name: "pois", version: 2, extent: pois.extent, length: 1, feature: () => ({ id: f.id, type: f.type, properties: { name: f.properties.name, kind, min_zoom: f.properties.min_zoom }, loadGeometry: () => f.loadGeometry(), extent: f.extent }) } } }).length;
            poiKindBytes[kind] = (poiKindBytes[kind] || 0) + bytes;
            transitBytes += bytes;
          }
          const name = f.properties.name;
          if (typeof name === "string")
            for (const [chain, re] of Object.entries(CHAINS))
              if (re.test(name)) (chainHits[chain] ??= new Set()).add(name);
        }
        const roads = vt.layers.roads;
        for (let i = 0; i < (roads?.length ?? 0); i++) {
          const f = roads.feature(i);
          const kind = f.properties.kind ?? "(none)";
          (roadKindKeys[kind] ??= new Set());
          for (const k of Object.keys(f.properties)) roadKindKeys[kind].add(k);
          if (kind === "rail") {
            railFeatures++;
            if (/tram|light_rail|subway|metro/i.test(JSON.stringify(f.properties))) tramLike++;
          }
        }
        const land = vt.layers.landuse;
        for (let i = 0; i < (land?.length ?? 0); i++) {
          const kind = land.feature(i).properties.kind ?? "(none)";
          landuseKindCount[kind] = (landuseKindCount[kind] || 0) + 1;
        }
      }
  }

  console.log(`zoom ${Z}: ${files} tiles scanned`);
  console.log(`\nPoints of interest by kind (features at z${Z}):`);
  for (const k of ["station", "tram_stop", "bus_stop", "taxi", "supermarket", "department_store", "variety_store", "wholesale", "marketplace", "bicycle_parking", "parking"])
    console.log(`  ${k.padEnd(18)} ${poiKindCount[k] ?? 0}`);
  console.log(`\nBytes the transit and taxi stops would add (name, kind, min_zoom only), z${Z}: ${(transitBytes / 1e6).toFixed(2)} MB`);
  for (const k of ["station", "tram_stop", "bus_stop", "taxi"]) console.log(`  ${k.padEnd(12)} ${(poiKindBytes[k] / 1e3).toFixed(0)} KB`);
  console.log(`\nShopping chains (distinct names at z${Z}):`);
  for (const [chain, names] of Object.entries(chainHits)) console.log(`  ${chain.padEnd(18)} ${names.size}  e.g. ${[...names].slice(0, 3).join(" | ")}`);
  for (const chain of Object.keys(CHAINS)) if (!chainHits[chain]) console.log(`  ${chain.padEnd(18)} 0`);
  console.log(`\nRoads by kind at z${Z} (property keys seen):`);
  for (const [kind, keys] of Object.entries(roadKindKeys).sort()) console.log(`  ${kind.padEnd(12)} keys: ${[...keys].join(",")}`);
  console.log(`rail features: ${railFeatures}; rail features mentioning tram/light_rail/subway: ${tramLike}`);
  console.log(`\nLand use by kind at z${Z} (top 15):`);
  console.log("  " + Object.entries(landuseKindCount).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${k} ${v}`).join(", "));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
