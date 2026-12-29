#!/usr/bin/env node
// Feasibility spike, step 4: prototype of the affordable-shopping index.
// Scans the points of interest at one zoom of the Protomaps extract, matches
// names to chains per category, adds the suburb by point-in-polygon against the
// Vicmap locality file, and writes a prototype JSON index plus a summary.
//
// Usage:
//   NODE_PATH=/tmp/pmtiles-cli/node_modules node spike-shopping-index.cjs <archive.pmtiles> <suburbs.geojson> <out.json> [zoom]
"use strict";
const fs = require("node:fs");
const pmtiles = require("pmtiles");
const { VectorTile } = require("@mapbox/vector-tile");
const Pbf = require("pbf");

const [archivePath, suburbsPath, outPath] = process.argv.slice(2);
const Z = Number(process.argv[5] ?? 15);

/** Category -> rules: a point of interest matches the first rule whose kind and name pattern fit. */
const RULES = [
  ["wholesale club", { kinds: ["wholesale"], name: /costco/i, chain: "Costco" }],
  ["discount department store", { kinds: ["department_store", "doityourself", "variety_store"], name: /panda\s*mart/i, chain: "Panda Mart" }],
  ["discount department store", { kinds: ["department_store"], name: /^kmart\b/i, chain: "Kmart" }],
  ["discount department store", { kinds: ["department_store"], name: /\bbig w\b/i, chain: "Big W" }],
  ["discount department store", { kinds: ["department_store"], name: /^target\b/i, chain: "Target" }],
  ["discount variety store", { kinds: ["variety_store", "department_store"], name: /reject shop/i, chain: "The Reject Shop" }],
  ["discount variety store", { kinds: ["variety_store", "houseware"], name: /daiso/i, chain: "Daiso" }],
  ["discount variety store", { kinds: ["variety_store"], name: /dollar|cheap as chips|\$\d|bargain/i, chain: null }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /savers/i, chain: "Savers" }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /vinnies|st\.? ?vincent/i, chain: "Vinnies (St Vincent de Paul)" }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /salvos|salvation army/i, chain: "Salvos (Salvation Army)" }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /red cross/i, chain: "Red Cross" }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /lifeline/i, chain: "Lifeline" }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /brotherhood/i, chain: "Brotherhood of St Laurence" }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /uniting/i, chain: "Uniting" }],
  ["op shop / second-hand", { kinds: ["second_hand", "charity"], name: /op shop|opportunity shop|thrift/i, chain: null }],
  ["market", { kinds: ["marketplace", "market"], name: /.*/, chain: null }],
  ["discount pharmacy", { kinds: ["pharmacy", "chemist"], name: /chemist warehouse/i, chain: "Chemist Warehouse" }],
  ["discount pharmacy", { kinds: ["pharmacy", "chemist"], name: /pharmacy 4 less|my chemist|chemist outlet|discount chemist/i, chain: null }],
  ["discount supermarket", { kinds: ["supermarket", "grocery", "convenience", "wholesale"], name: /\baldi\b/i, chain: "Aldi" }],
  ["other supermarket chain", { kinds: ["supermarket"], name: /foodworks/i, chain: "Foodworks" }],
  ["other supermarket chain", { kinds: ["supermarket"], name: /\bspar\b/i, chain: "Spar" }],
  ["other supermarket chain", { kinds: ["supermarket"], name: /\bIGA\b/i, chain: "IGA" }],
  ["ethnic supermarket", { kinds: ["supermarket", "grocery"], name: /asian|chinese|vietnamese|indian|sri lankan|afghan|lebanese|turkish|middle eastern|oriental|hong kong|korean|japanese|filipino|thai|cambodian|african|halal|tong liang|victoria street/i, chain: null }],
  ["major supermarket", { kinds: ["supermarket"], name: /^coles\b/i, chain: "Coles" }],
  ["major supermarket", { kinds: ["supermarket"], name: /^woolworths|^ww\b/i, chain: "Woolworths" }],
  ["other supermarket", { kinds: ["supermarket", "grocery"], name: /.*/, chain: null }],
  ["fruit and vegetable shop", { kinds: ["greengrocer", "fruit", "farm"], name: /.*/, chain: null }],
  ["fruit and vegetable shop", { kinds: ["convenience"], name: /fruit|veg/i, chain: null }],
];

(async () => {
  const whole = fs.readFileSync(archivePath);
  const archive = new pmtiles.PMTiles({
    getKey: () => archivePath,
    getBytes: async (o, l) => ({ data: whole.buffer.slice(whole.byteOffset + o, whole.byteOffset + o + l) }),
  });
  const h = await archive.getHeader();
  const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
  const latToY = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
  };

  // suburbs: array of { name, ring } (outer rings only)
  const suburbs = JSON.parse(fs.readFileSync(suburbsPath, "utf8"));
  const polys = suburbs.features.map((f) => {
    const g = f.geometry;
    const rings = g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
    const name = f.properties.localityName ?? f.properties.name ?? f.properties.LOCALITY ?? f.properties.NAME ?? Object.values(f.properties).find((v) => typeof v === "string");
    let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
    for (const r of rings) for (const [x, y] of r) { if (x < minLon) minLon = x; if (x > maxLon) maxLon = x; if (y < minLat) minLat = y; if (y > maxLat) maxLat = y; }
    return { name, rings, minLon, minLat, maxLon, maxLat };
  });
  const inRing = (ring, lon, lat) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const suburbOf = (lon, lat) => {
    for (const p of polys) {
      if (lon < p.minLon || lon > p.maxLon || lat < p.minLat || lat > p.maxLat) continue;
      for (const r of p.rings) if (inRing(r, lon, lat)) return p.name;
    }
    return null;
  };

  const stores = [];
  const seen = new Set();
  const z = Z;
  const x0 = Math.floor(lonToX(h.minLon, z)), x1 = Math.floor(lonToX(h.maxLon, z));
  const y0 = Math.floor(latToY(h.maxLat, z)), y1 = Math.floor(latToY(h.minLat, z));
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) {
      const t = await archive.getZxy(z, x, y);
      if (!t) continue;
      const vt = new VectorTile(new Pbf(t.data));
      const P = vt.layers.pois;
      for (let i = 0; i < (P?.length ?? 0); i++) {
        const f = P.feature(i);
        const name = f.properties.name;
        if (typeof name !== "string" || !name.trim()) continue;
        const kind = f.properties.kind ?? "";
        if (/car park|parking|distribution centre|gasoline|fuel|click & collect|collect/i.test(name)) continue;
        const rule = RULES.find(([, r]) => r.kinds.includes(kind) && r.name.test(name));
        if (!rule) continue;
        const g = f.loadGeometry();
        const [pt] = g[0] ?? [];
        if (!pt) continue;
        // tile-local coords -> lng/lat
        const n = 2 ** z;
        const lng = ((x + pt.x / P.extent) / n) * 360 - 180;
        const yNorm = (y + pt.y / P.extent) / n;
        const lat = (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - 2 * yNorm)));
        const key = `${name}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        stores.push({ category: rule[0], chain: rule[1].chain, name, kind, lng: +lng.toFixed(5), lat: +lat.toFixed(5), suburb: suburbOf(lng, lat) });
      }
    }

  const summary = {};
  for (const s of stores) {
    const c = (summary[s.category] ??= { total: 0, chains: {} });
    c.total++;
    const k = s.chain ?? `(independent)`;
    c.chains[k] = (c.chains[k] ?? 0) + 1;
  }
  console.log(`affordable shopping index at zoom ${Z}: ${stores.length} places, ${new Set(stores.map((s) => s.name)).size} distinct names, ${new Set(stores.map((s) => s.chain ?? s.name)).size} chains or independents`);
  for (const [cat, c] of Object.entries(summary)) {
    console.log(`\n${cat}: ${c.total}`);
    console.log("   " + Object.entries(c.chains).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", "));
  }
  const markets = stores.filter((s) => s.category === "market").map((s) => `${s.name} (${s.suburb ?? "—"})`).sort();
  console.log(`\nmarkets: ${markets.join("; ")}`);
  const noSuburb = stores.filter((s) => !s.suburb).length;
  console.log(`\nplaces outside every locality polygon: ${noSuburb}`);
  fs.writeFileSync(outPath, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), zoom: Z, count: stores.length, stores }, null, 1));
  console.log(`wrote ${outPath} (${(fs.statSync(outPath).size / 1e3).toFixed(0)} KB)`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
