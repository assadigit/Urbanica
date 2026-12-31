#!/usr/bin/env node
// Builds the map-detail round fixture `tests/fixtures/detail-tiles/`
// (orchestrator/CONTRACTS-DETAIL.md §8) from the proof-of-concept tile set.
//
// Prerequisites (see docs/map-detail-round/spike/README.md):
//   1. /tmp/pmtiles extract https://build.protomaps.com/<DATE>.pmtiles /tmp/metro-z12-15.pmtiles \
//          --region=public/data/metro-boundary.geojson --minzoom=12 --maxzoom=15 --download-threads=16
//   2. EXPAND=1 ZOOMS=14,15 NODE_PATH=/tmp/pmtiles-cli/node_modules \
//          node docs/map-detail-round/spike/spike-curate-tiles.cjs /tmp/metro-z12-15.pmtiles /tmp/spike-expanded
//   3. node docs/map-detail-round/spike/build-fixture.mjs \
//          --curated /tmp/spike-expanded --transit <dir> [--out tests/fixtures/detail-tiles]
//
// `--transit` points at a directory with train/tram/bus-lines.geojson in the
// CONTRACTS-DETAIL §3 geometry (route shapes de-duplicated per route). Agent A's
// published `public/data/transit/` is the right source once it exists; the
// Session 0 build used the archived pre-v1.3 attempt's files (same GTFS-derived
// geometry, feed of 14 November 2026). Properties are rewritten to the §3
// schema; train colours are documented placeholders until the real GTFS
// route colours arrive with Agent A's build.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const argv = Object.fromEntries(
  process.argv.slice(2).map((a, i, all) => (a.startsWith("--") ? [a.slice(2), all[i + 1]] : [])),
);
const CURATED = argv.curated ?? "/tmp/spike-expanded";
const TRANSIT = argv.transit ?? "/tmp/v12-transit";
/** the shopping index: Agent A's published public/data/shopping.json once it
 * exists (the Session 3 integration switched to it); the spike index before */
const SHOPPING = argv.shopping ?? "public/data/shopping.json";
const OUT = argv.out ?? "tests/fixtures/detail-tiles";
const PROTOMAPS_DATE = argv["protomaps-date"] ?? "20261228";
const GENERATED = new Date().toISOString();

/** The fixture area: the CBD (zooms 14 and 15) and Footscray (zoom 15). */
const CBD_BOX = [144.9405, -37.8358, 144.9758, -37.8015]; // the retired CBD street-tile box
const CBD_ANCHOR = { lng: 144.9575, lat: -37.815 }; // the Hoddle Grid centre, so the picked tiles cover Southern Cross to Parliament
const FOOTSCRAY_BOX = [144.884, -37.812, 144.916, -37.789];
const FOOTSCRAY_ANCHOR = { lng: 144.90208, lat: -37.80059 }; // Footscray Market (pinned)
/** Tile counts per group; with the coastal tile they total 24 (CONTRACTS-DETAIL §8). */
const TARGETS = { cbd14: 5, cbd15: 12, footscray15: 6, coastal: 1 };

/** Train colour placeholders, used only when the source line file carries no
 * `colour` (Agent A's build writes the real GTFS `route_color`; the pre-v1.3
 * files had none). Two values keep the Metro/V/Line dash distinction testable. */
const TRAIN_COLOUR_PLACEHOLDER = { metro: "#0b5cab", vline: "#8d4b9e" };
const TRAM_COLOUR = "#00754a"; // CONTRACTS-DETAIL §7
const BUS_COLOUR = "#e87722"; // CONTRACTS-DETAIL §7

/** Pinned places (owner decision, docs/DECISIONS.md "Map detail everywhere" item 6):
 * coordinates checked against each place's own site in the pre-v1.3 round and
 * recorded there with source notes; reused verbatim. */
const PINNED = [
  { category: "market", chain: null, name: "Footscray Market", kind: "market", lng: 144.90208, lat: -37.80059, suburb: "FOOTSCRAY" },
  { category: "market", chain: null, name: "Prahran Market", kind: "market", lng: 144.99259, lat: -37.84602, suburb: "PRAHRAN" },
];
/** Owner-named chains: every branch is included regardless of the fixture bbox. */
const OWNER_NAMED_CHAINS = new Set(["Costco", "Panda Mart"]);

/** Chains that get a placeholder icon in the stub sprite (slug = lower-cased,
 * non-alphanumerics to hyphens — the convention Agent A's sprite is expected
 * to follow; icon-image = the slug). */
const STUB_CHAINS = [
  "Aldi", "Big W", "Chemist Warehouse", "Coles", "Costco", "Daiso", "Foodworks",
  "IGA", "Kmart", "Panda Mart", "Savers", "Target", "The Reject Shop", "Woolworths",
];

const lngToX = (lng, z) => Math.floor(((lng + 180) / 360) * 2 ** z);
const latToY = (lat, z) => {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z);
};
const xToLng = (x, z) => (x / 2 ** z) * 360 - 180;
const yToLat = (y, z) => {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))) * 180) / Math.PI;
};
const tileBounds = (z, x, y) => [xToLng(x, z), yToLat(y + 1, z), xToLng(x + 1, z), yToLat(y, z)];

const tileExists = (z, x, y) => fs.existsSync(path.join(CURATED, String(z), String(x), `${y}.pbf`));

/** Tiles of a box that exist in the curated set, nearest to the anchor first. */
const pickTiles = (box, z, count, anchor) => {
  const x0 = lngToX(box[0], z);
  const x1 = lngToX(box[2], z);
  const y0 = latToY(box[3], z);
  const y1 = latToY(box[1], z);
  const tiles = [];
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) if (tileExists(z, x, y)) tiles.push({ z, x, y });
  const centre = (t) => {
    const b = tileBounds(t.z, t.x, t.y);
    return (b[0] + b[2] - 2 * anchor.lng) ** 2 + (b[1] + b[3] - 2 * anchor.lat) ** 2;
  };
  tiles.sort((a, b) => centre(a) - centre(b));
  if (tiles.length < count) throw new Error(`only ${tiles.length} tiles in box ${box} at z${z}, need ${count}`);
  return tiles.slice(0, count);
};

/** The coastal tile with no content: a z15 tile over Port Phillip Bay that the
 * curation step skipped (empty tiles are never written — the whole bay is a
 * gap in the set). The fixture commits it as a zero-byte file, which is exactly
 * what the protocol handler produces for a failed fetch (CONTRACTS-DETAIL §4),
 * so the fixture covers both the empty-tile and the missing-tile paths. */
const COASTAL_TILE = { z: 15, x: 29580, y: 20120 }; // offshore Elwood, inside the metro bbox
const pickCoastal = () => {
  if (tileExists(COASTAL_TILE.z, COASTAL_TILE.x, COASTAL_TILE.y))
    throw new Error(`coastal tile ${COASTAL_TILE.z}/${COASTAL_TILE.x}/${COASTAL_TILE.y} unexpectedly has content in the curated set`);
  return { ...COASTAL_TILE, empty: true };
};

// ---------- PNG encoding (no image dependency; RGBA, filter 0) ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
};
const encodePng = (width, height, rgba) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

/** A deterministic placeholder colour per slug (stub only — the real sprite is
 * Agent A's, built from assets/shopping-logos/). */
const slugColour = (slug) => {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 360;
  const l = 45 + (h % 15);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const a = (l / 100) * 0.6;
    return Math.round(255 * (l / 100 + a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
};

const main = () => {
  // idempotent rebuild: clear the generated subdirectories first
  for (const dir of ["detail", "transit", "sprites"]) fs.rmSync(path.join(OUT, dir), { recursive: true, force: true });
  for (const file of ["detail.json", "shopping.json"]) fs.rmSync(path.join(OUT, file), { force: true });

  const coastal = pickCoastal();
  const tiles = [
    ...pickTiles(CBD_BOX, 14, TARGETS.cbd14, CBD_ANCHOR),
    ...pickTiles(CBD_BOX, 15, TARGETS.cbd15, CBD_ANCHOR),
    ...pickTiles(FOOTSCRAY_BOX, 15, TARGETS.footscray15, FOOTSCRAY_ANCHOR),
    coastal,
  ];
  if (tiles.length !== 24) throw new Error(`expected 24 tiles, selected ${tiles.length}`);

  // ---- tiles + metadata ----
  let bytes = 0;
  let largest = 0;
  let bounds = [180, 90, -180, -90];
  for (const t of tiles) {
    const dst = path.join(OUT, "detail", String(t.z), String(t.x), `${t.y}.pbf`);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (t.empty) {
      fs.writeFileSync(dst, Buffer.alloc(0)); // the no-content coastal tile
    } else {
      const data = fs.readFileSync(path.join(CURATED, String(t.z), String(t.x), `${t.y}.pbf`));
      bytes += data.length;
      largest = Math.max(largest, data.length);
      fs.writeFileSync(dst, data);
    }
    const b = tileBounds(t.z, t.x, t.y);
    bounds = [Math.min(bounds[0], b[0]), Math.min(bounds[1], b[1]), Math.max(bounds[2], b[2]), Math.max(bounds[3], b[3])];
  }
  const detailJson = {
    bounds: bounds.map((n) => Math.round(n * 10000) / 10000),
    minzoom: 14,
    maxzoom: 15,
    layers: ["roads", "pois", "water", "landuse"],
    tiles: tiles.length,
    bytes,
    largestTileBytes: largest,
    generated: GENERATED,
    source: {
      name: "OpenStreetMap via the Protomaps daily build",
      url: `https://build.protomaps.com/${PROTOMAPS_DATE}.pmtiles`,
      dataDate: `${PROTOMAPS_DATE.slice(0, 4)}-${PROTOMAPS_DATE.slice(4, 6)}-${PROTOMAPS_DATE.slice(6, 8)}`,
      licence: "Open Database Licence 1.0 (© OpenStreetMap contributors)",
    },
    buildScript: "docs/map-detail-round/spike/build-fixture.cjs (Session 0 proof of concept; production builds: scripts/data/build-detail-tiles.mjs)",
  };
  fs.writeFileSync(path.join(OUT, "detail.json"), `${JSON.stringify(detailJson, null, 1)}\n`);

  // ---- fixture bbox for the cuts (tiles + a small margin) ----
  const cut = [bounds[0] - 0.01, bounds[1] - 0.01, bounds[2] + 0.01, bounds[3] + 0.01];
  const inCut = (coords) => coords[0] >= cut[0] && coords[0] <= cut[2] && coords[1] >= cut[1] && coords[1] <= cut[3];
  const geomHits = (g) => {
    const walk = (c) => Array.isArray(c[0]) ? c.some(walk) : inCut(c);
    return g.type === "Point" ? inCut(g.coordinates) : walk(g.coordinates);
  };

  // ---- transit cut-outs (properties rewritten to CONTRACTS-DETAIL §3) ----
  const transitCounts = {};
  for (const [file, mode] of [["train-lines", "train"], ["tram-lines", "tram"], ["bus-lines", "bus"]]) {
    const fc = JSON.parse(fs.readFileSync(path.join(TRANSIT, `${file}.geojson`), "utf8"));
    const features = fc.features.filter((f) => geomHits(f.geometry)).map((f) => {
      const p = f.properties ?? {};
      if (mode === "train") {
        const vline = /v\/?line/i.test(String(p.operator ?? ""));
        return {
          type: "Feature",
          properties: {
            id: p.id,
            name: p.name,
            colour: p.colour ?? (vline ? TRAIN_COLOUR_PLACEHOLDER.vline : TRAIN_COLOUR_PLACEHOLDER.metro),
            operator: vline ? "V/Line" : "Metro",
          },
          geometry: f.geometry,
        };
      }
      return {
        type: "Feature",
        properties: { id: p.id, name: p.name, colour: p.colour ?? (mode === "tram" ? TRAM_COLOUR : BUS_COLOUR) },
        geometry: f.geometry,
      };
    });
    transitCounts[mode] = features.length;
    fs.mkdirSync(path.join(OUT, "transit"), { recursive: true });
    fs.writeFileSync(path.join(OUT, "transit", `${file}.geojson`), `${JSON.stringify({ type: "FeatureCollection", features })}\n`);
  }

  // ---- shopping.json (published index cut + owner-named chains + pinned markets) ----
  const index = JSON.parse(fs.readFileSync(SHOPPING, "utf8"));
  const storeKey = (s) => `${s.name}|${s.lng}|${s.lat}`;
  const chosen = new Map();
  for (const s of index.stores)
    if (OWNER_NAMED_CHAINS.has(s.chain) || (inCut([s.lng, s.lat]) && s.name)) chosen.set(storeKey(s), { ...s, chain: s.chain ?? null });
  for (const p of PINNED) chosen.set(storeKey(p), p);
  const stores = [...chosen.values()].sort((a, b) => a.name.localeCompare(b.name) || a.lng - b.lng);
  const categories = [...new Set(stores.map((s) => s.category))].sort();
  fs.writeFileSync(
    path.join(OUT, "shopping.json"),
    `${JSON.stringify({ generated: GENERATED, categories, stores }, null, 1)}\n`,
  );

  // ---- sprite: the published brand-logo sprite when --sprites is given (a
  // byte copy of public/sprites — the fixture must measure what ships, E's
  // PR #81 REQUEST, refreshed by the orchestrator in Session 4); otherwise
  // the Session-0 stub squares (placeholder colours, no trademarks) ----
  const slug = (chain) => chain.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const icons = STUB_CHAINS.map((chain) => ({ name: slug(chain), rgb: slugColour(slug(chain)) }));
  if (argv.sprites) {
    fs.mkdirSync(path.join(OUT, "sprites"), { recursive: true });
    for (const file of ["shopping.json", "shopping.png", "shopping@2x.json", "shopping@2x.png"])
      fs.copyFileSync(path.join(argv.sprites, file), path.join(OUT, "sprites", file));
  }
  if (!argv.sprites) for (const ratio of [1, 2]) {
    const size = 20 * ratio;
    const width = icons.length * 22 * ratio;
    const height = 22 * ratio;
    const rgba = Buffer.alloc(width * height * 4);
    icons.forEach((icon, i) => {
      const x0 = i * 22 * ratio + ratio;
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const o = ((y + ratio) * width + x0 + x) * 4;
          const edge = x < 2 * ratio || y < 2 * ratio || x >= size - 2 * ratio || y >= size - 2 * ratio;
          rgba[o] = icon.rgb[0];
          rgba[o + 1] = icon.rgb[1];
          rgba[o + 2] = icon.rgb[2];
          rgba[o + 3] = 255;
          if (edge) {
            rgba[o] = Math.round(icon.rgb[0] * 0.55);
            rgba[o + 1] = Math.round(icon.rgb[1] * 0.55);
            rgba[o + 2] = Math.round(icon.rgb[2] * 0.55);
          }
        }
    });
    const layout = Object.fromEntries(
      icons.map((icon, i) => [icon.name, { x: i * 22 * ratio + ratio, y: ratio, width: size, height: size, pixelRatio: ratio }]),
    );
    fs.mkdirSync(path.join(OUT, "sprites"), { recursive: true });
    fs.writeFileSync(path.join(OUT, "sprites", `shopping${ratio === 2 ? "@2x" : ""}.json`), `${JSON.stringify(layout, null, 1)}\n`);
    fs.writeFileSync(path.join(OUT, "sprites", `shopping${ratio === 2 ? "@2x" : ""}.png`), encodePng(width, height, rgba));
  }

  // ---- summary ----
  const coastalLayers = coastal.empty
    ? "empty file (0 bytes) — the tile the curation skipped over the bay"
    : (() => {
        try {
          const { VectorTile } = require("@mapbox/vector-tile");
          const Pbf = require("pbf");
          const tile = new VectorTile(new Pbf(fs.readFileSync(path.join(CURATED, String(coastal.z), String(coastal.x), `${coastal.y}.pbf`))));
          return Object.fromEntries(Object.keys(tile.layers).map((k) => [k, tile.layers[k].length]));
        } catch {
          return "not decoded (run with NODE_PATH=/tmp/pmtiles-cli/node_modules to verify)";
        }
      })();
  console.log(JSON.stringify({
    tiles: tiles.length,
    tileBytes: bytes,
    largestTileBytes: largest,
    bounds: detailJson.bounds,
  coastal: `z${coastal.z}/${coastal.x}/${coastal.y}`,
    coastalLayers,
    transit: transitCounts,
    shoppingStores: stores.length,
    shoppingCategories: categories,
    stubIcons: icons.map((i) => i.name),
  }, null, 1));
};

main();
