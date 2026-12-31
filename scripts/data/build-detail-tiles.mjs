// Build public/data/detail/{z}/{x}/{y}.pbf + public/data/detail.json +
// public/data/shopping.json + public/data/services.json: the zoom 14-15
// detail tile set for the 31 metropolitan councils, the
// affordable-shopping index and the everyday-services index
// (orchestrator/CONTRACTS-DETAIL.md sections 1-2). Repeatable; every knob is
// in config/city.json under "detail", "shopping" and "services".
//
// Pipeline: Protomaps daily build (OpenStreetMap, ODbL)
//   -> pmtiles extract --region=public/data/metro-boundary.geojson
//      --minzoom=12 --maxzoom=15   (cached; the go-pmtiles binary is resolved
//      from $URBANICA_PMTILES_CLI, the cache dir, /tmp/pmtiles or PATH, and
//      downloaded from the pinned release when none is found)
//   -> curate into the contract's four layers, keeping only the contract's
//      kinds and properties (roads with kind_detail, landmarks, every transit
//      stop, taxi ranks, the shop kinds, water, small parks)
//   -> re-encode as MVT version 2 with vt-pbf
//   -> public/data/detail/{z}/{x}/{y}.pbf, detail.json, shopping.json.
//
// A tile with no kept feature is not written: the browser's protocol handler
// turns the SPA fallback's HTML into an empty tile. Pinned places
// (config.shopping.pinned) are injected into their zoom-15 tiles and replace
// same-name points nearby.
//
// Every store in shopping.json carries `pinned` (boolean, explicit on every
// entry): true exactly on the owner-pinned places — the config pins without a
// chain, i.e. the pinned markets (spec decision: Footscray Market, Prahran
// Market, "any the owner adds"). Config pins WITH a chain (Costco, Panda Mart)
// are safeguards for the owner-named chains: ordinary entries (pinned false)
// whose owner-naming flows through `chain`, so every branch of the chain is
// treated alike, not just the pinned one.
//
// Run: node scripts/data/build-detail-tiles.mjs [--out <dir>] [--extract <pmtiles>]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { PMTiles } from "pmtiles";
import vtPbf from "vt-pbf";
import { CONFIG, ROOT, log, pointInPolygons } from "./lib/shared.mjs";

const detail = CONFIG.detail;
const shopping = CONFIG.shopping;
const services = CONFIG.services;
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i === -1 ? fallback : argv[i + 1];
};
const outDir = path.resolve(arg("--out", path.join(ROOT, "public", "data", "detail")));
const dataDir = path.dirname(outDir);

// ---- source archive: cached extract, or cut it now --------------------------
const cacheDir = path.resolve(ROOT, detail.cacheDir);
const extractPath = arg("--extract", path.join(cacheDir, `metro-z${detail.extractZooms[0]}-${detail.extractZooms[1]}-${detail.protomapsBuild}.pmtiles`));

/** Finds a go-pmtiles binary: env override, cache dir, /tmp, PATH. */
const findPmtilesCli = () => {
  const candidates = [
    process.env.URBANICA_PMTILES_CLI,
    detail.pmtilesCli === "auto" ? null : detail.pmtilesCli,
    path.join(cacheDir, "pmtiles"),
    "/tmp/pmtiles",
  ].filter(Boolean);
  for (const candidate of candidates) if (existsSync(candidate)) return candidate;
  try {
    return execFileSync("which", ["pmtiles"]).toString().trim() || null;
  } catch {
    return null;
  }
};

if (!existsSync(extractPath)) {
  mkdirSync(cacheDir, { recursive: true });
  let cli = findPmtilesCli();
  if (!cli) {
    log(`no pmtiles CLI found; downloading ${detail.pmtilesReleaseUrl}`);
    const tar = path.join(cacheDir, "go-pmtiles.tar.gz");
    execFileSync("curl", ["-sSLf", "-o", tar, detail.pmtilesReleaseUrl], { stdio: "inherit" });
    execFileSync("tar", ["-xzf", tar, "-C", cacheDir], { stdio: "inherit" });
    cli = findPmtilesCli();
    if (!cli) throw new Error("go-pmtiles binary not found after download");
  }
  const region = path.join(ROOT, detail.metroBoundary);
  log(`extracting ${detail.protomapsUrl} -> ${extractPath} (region ${detail.metroBoundary})`);
  execFileSync(
    cli,
    [
      "extract", detail.protomapsUrl, extractPath,
      `--region=${region}`,
      `--minzoom=${detail.extractZooms[0]}`,
      `--maxzoom=${detail.extractZooms[1]}`,
      "--download-threads=16",
    ],
    { stdio: "inherit" },
  );
}

// ---- tile addressing --------------------------------------------------------
export const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
export const latToY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
export const tileOf = (lng, lat, z) => [Math.floor(lonToX(lng, z)), Math.floor(latToY(lat, z))];
/** Converts a point in tile units (extent 4096) to [lng, lat]. */
export const tileToLngLat = (z, x, y, [px, py]) => {
  const n = 2 ** z;
  const unit = 1 / n;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + py / 4096) * unit))) * 180) / Math.PI;
  return [(x + px / 4096) * unit * 360 - 180, lat];
};

// ---- classification tables (config-driven mirrors of CONTRACTS-DETAIL 1-2) --
const ROAD_KINDS = new Set(detail.roadKinds);
const LANDMARK_KINDS = new Set(detail.landmarkKinds);
const STOP_KINDS = new Set(detail.stopKinds);
const SHOP_KINDS = new Set(detail.shopKinds);
// Round 4, the REQUEST-1 port (owner ruling, 31 December 2026): the named
// service kinds and the retail-rule kinds the round doc section 7 needs,
// both always with a name like the shop kinds; the facility kinds are the
// stops pattern — a name is optional (most BBQs and outdoor gyms are nameless)
const SERVICE_KINDS = new Set(detail.serviceKinds ?? []);
const NEWCOMER_SHOP_KINDS = new Set(detail.newcomerShopKinds ?? []);
const FACILITY_KINDS = new Set(detail.facilityKinds ?? []);
const WATER_KINDS = new Set(detail.waterKinds);
const LANDUSE_KINDS = new Set(detail.landuseKinds);
const LAYER_PROPS = detail.properties;

const pick = (props, keys) => {
  const out = {};
  for (const key of keys) if (props[key] !== undefined && props[key] !== null) out[key] = props[key];
  return out;
};
const cleanName = (value) => (typeof value === "string" ? value.trim() : "");

/** A layer view holding the kept features with the kept properties (vt-pbf shape). */
const curatedLayer = (name, layer, keepFeature) => {
  const view = { name, version: 2, extent: layer.extent, length: 0, features: [], feature: (i) => view.features[i] };
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    if (!keepFeature(f.properties)) continue;
    view.features.push({ id: f.id, type: f.type, properties: pick(f.properties, LAYER_PROPS[name]), loadGeometry: () => f.loadGeometry(), extent: f.extent });
  }
  view.length = view.features.length;
  return view;
};

const keepRoad = (p) => ROAD_KINDS.has(p.kind) && p.kind_detail !== undefined && p.kind_detail !== null;
const keepWater = (p) => WATER_KINDS.has(p.kind);
const keepLanduse = (p) => LANDUSE_KINDS.has(p.kind);
const keepPoi = (p) => {
  const kind = p.kind;
  if (STOP_KINDS.has(kind)) return true; // name optional for bus_stop and taxi
  if (FACILITY_KINDS.has(kind)) return true; // name optional (detail.nameOptionalKinds)
  if (SHOP_KINDS.has(kind) || LANDMARK_KINDS.has(kind) || SERVICE_KINDS.has(kind) || NEWCOMER_SHOP_KINDS.has(kind)) return cleanName(p.name) !== "";
  return false;
};

// ---- shopping index machinery ------------------------------------------------
const EXCLUDE_NAME = new RegExp(shopping.excludeName, "i");
const RULES = shopping.categories.flatMap(({ category, rules }) =>
  rules.map((rule) => ({
    category,
    chain: rule.chain ?? null,
    kinds: new Set(rule.kinds),
    name: new RegExp(rule.name, "i"),
    // Round 4: an optional negative pattern — the op-shop chains' church and
    // school guard and the Middle-Eastern grocers' negatives (round doc §7)
    notName: rule.notName ? new RegExp(rule.notName, "i") : null,
  })),
);
const matchStore = (kind, name) => {
  if (EXCLUDE_NAME.test(name)) return null;
  return RULES.find((rule) => rule.kinds.has(kind) && rule.name.test(name) && !rule.notName?.test(name)) ?? null;
};

// ---- services index machinery (Round 4, the pre-v1.3 rules verbatim) ---------
// A budget-gym chain is named for when the name equals the chain or the chain
// heads the name as a qualifier ("Anytime Fitness Richmond"); an aquatic
// centre is a sports_centre whose kind_detail names the sport (swimming) —
// the recon's ground truth: kind_detail on sports_centre carries the sport.
const namedForChain = (name, chain) => {
  const lower = name.toLowerCase();
  const c = chain.toLowerCase();
  return lower === c || lower.startsWith(`${c} `);
};
const servicesKind = (properties) => {
  const name = cleanName(properties.name);
  if (!name) return null; // services are looked up, not browsed: named only
  const kind = String(properties.kind);
  if (kind === "clinic" || kind === "doctors") return "medical_centre";
  if (kind === "bank") return "bank";
  if (kind === "community_centre" || kind === "social_centre") return "community_centre";
  if (kind === "fitness_centre")
    return (services.gymChains ?? []).some((chain) => namedForChain(name, chain)) ? "budget_gym" : null;
  if (kind === "sports_centre") {
    const sport = String(properties.kind_detail ?? "");
    return (services.aquaticSports ?? ["swimming"]).some((s) => sport.includes(s)) ? "aquatic_centre" : null;
  }
  return null;
};

/** Locality lookup from suburbs.geojson (outer rings, bbox-prefiltered). */
const loadSuburbs = () => {
  const fc = JSON.parse(readFileSync(path.join(ROOT, shopping.suburbs), "utf8"));
  return fc.features.map((f) => {
    const g = f.geometry;
    const rings = g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
    const name = f.properties.localityName ?? f.properties.name;
    let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
    for (const ring of rings)
      for (const [x, y] of ring) {
        if (x < minLon) minLon = x;
        if (x > maxLon) maxLon = x;
        if (y < minLat) minLat = y;
        if (y > maxLat) maxLat = y;
      }
    return { name, rings, minLon, minLat, maxLon, maxLat };
  });
};
const inRing = (ring, lon, lat) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const suburbOf = (suburbs, lon, lat) => {
  for (const p of suburbs) {
    if (lon < p.minLon || lon > p.maxLon || lat < p.minLat || lat > p.maxLat) continue;
    for (const ring of p.rings) if (inRing(ring, lon, lat)) return p.name;
  }
  return null;
};

// ---- main ---------------------------------------------------------------------
const metroFeature = JSON.parse(readFileSync(path.join(ROOT, detail.metroBoundary), "utf8")).features[0];
const metroGeometry = metroFeature.geometry;
const perimeter =
  metroGeometry.type === "Polygon"
    ? [metroGeometry]
    : metroGeometry.coordinates.map((p) => ({ type: "Polygon", coordinates: p }));
const bounds = [Infinity, Infinity, -Infinity, -Infinity];
const walkCoords = (coords) => {
  for (const c of coords) {
    if (typeof c[0] === "number") {
      if (c[0] < bounds[0]) bounds[0] = c[0];
      if (c[1] < bounds[1]) bounds[1] = c[1];
      if (c[0] > bounds[2]) bounds[2] = c[0];
      if (c[1] > bounds[3]) bounds[3] = c[1];
    } else walkCoords(c);
  }
};
walkCoords(metroGeometry.coordinates);

log(`reading ${extractPath}`);
const whole = readFileSync(extractPath);
const archive = new PMTiles({
  getKey: () => extractPath,
  // the library constructs a DataView from `data`, so it must be an ArrayBuffer
  getBytes: async (offset, length) => ({ data: whole.buffer.slice(whole.byteOffset + offset, whole.byteOffset + offset + length) }),
});
const header = await archive.getHeader();

// the extract was cut with --region, so the tiles it holds at the detail
// zooms are exactly the metropolitan tile set (every square touching the
// dissolved 31-council boundary)
const tiles = [];
for (const z of detail.tileZooms) {
  const x0 = Math.floor(lonToX(header.minLon, z));
  const x1 = Math.floor(lonToX(header.maxLon, z));
  const y0 = Math.floor(latToY(header.maxLat, z));
  const y1 = Math.floor(latToY(header.minLat, z));
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push([z, x, y]);
}
log(`candidate tiles: ${tiles.length} (extract header ${header.minLon.toFixed(4)},${header.minLat.toFixed(4)},${header.maxLon.toFixed(4)},${header.maxLat.toFixed(4)})`);

const suburbs = loadSuburbs();
const pins = shopping.pinned.map((pin) => ({ ...pin, tile: tileOf(pin.lng, pin.lat, 15) }));
const pinTileKey = (t) => `${t[0]}/${t[1]}/${t[2]}`;
// the owner-pinned places: config pins without a chain (the pinned markets).
// Chain pins (Costco, Panda Mart) are owner-named through `chain`, so they
// stay ordinary entries — see the header comment.
const isOwnerPinned = (pin) => pin.chain === null;

rmSync(outDir, { recursive: true, force: true });
let fileCount = 0;
let totalBytes = 0;
let largest = 0;
const counts = {};
const perZoom = {};
const stopCounts = { station: 0, tram_stop: 0, bus_stop: 0, taxi: 0 };
const indexPlaces = new Map();
const servicePlaces = new Map();
const started = Date.now();

for (const [z, x, y] of tiles) {
  const raw = await archive.getZxy(z, x, y);
  if (!raw) continue;
  const vt = new VectorTile(new Pbf(raw.data));
  const layers = {};
  for (const name of detail.layers) {
    const source = vt.layers[name];
    if (!source?.length) continue;
    const keep = name === "roads" ? keepRoad : name === "water" ? keepWater : name === "landuse" ? keepLanduse : keepPoi;
    const curated = curatedLayer(name, source, keep);
    if (curated.length) layers[name] = curated;
  }

  // pinned places join their zoom-15 tile's pois layer, replacing same-name
  // points nearby (tile units; 1300 of 4096 is about 325 m at z15)
  if (z === shopping.indexZoom && layers.pois) {
    const view = layers.pois;
    const mine = pins.filter((pin) => pinTileKey(pin.tile) === `${z}/${x}/${y}`);
    for (const pin of mine) {
      const px = (lonToX(pin.lng, z) - x) * 4096;
      const py = (latToY(pin.lat, z) - y) * 4096;
      view.features = view.features.filter((f) => {
        if (f.properties.name !== pin.name) return true;
        const g = f.loadGeometry();
        const [pt] = g[0] ?? [];
        return !pt || Math.abs(pt.x - px) > shopping.pinnedReplaceRadiusTileUnits || Math.abs(pt.y - py) > shopping.pinnedReplaceRadiusTileUnits;
      });
      view.features.push({
        type: 1,
        properties: { name: pin.name, kind: pin.kind, min_zoom: shopping.pinMinZoom },
        loadGeometry: () => [[{ x: Math.round(px), y: Math.round(py) }]],
        extent: 4096,
      });
      view.length = view.features.length;
    }
  }

  // the affordable-shopping index is scanned at indexZoom (contract section 2)
  if (z === shopping.indexZoom && layers.pois) {
    for (let i = 0; i < layers.pois.length; i++) {
      const f = layers.pois.feature(i);
      const name = cleanName(f.properties.name);
      if (!name) continue;
      const match = matchStore(String(f.properties.kind), name);
      if (!match) continue;
      const [pt] = f.loadGeometry()[0] ?? [];
      if (!pt) continue;
      const [lng, lat] = tileToLngLat(z, x, y, [pt.x, pt.y]);
      if (!pointInPolygons([lng, lat], perimeter)) continue; // inside the metropolis only
      const key = `${name}|${lat.toFixed(shopping.dedupeDecimals)}|${lng.toFixed(shopping.dedupeDecimals)}`;
      if (!indexPlaces.has(key))
        indexPlaces.set(key, { category: match.category, chain: match.chain, name, kind: String(f.properties.kind), lng: +lng.toFixed(5), lat: +lat.toFixed(5), suburb: suburbOf(suburbs, lng, lat), pinned: false });
    }
  }

  // the everyday-services index (Round 4, REQUEST-1 port): scanned at
  // indexZoom over the RAW pois layer, because the classification reads
  // kind_detail on sports_centre — a source property the curated pois layer
  // does not carry (contract §1's property list is unchanged). Everything
  // else follows the shopping scan's own rules: named only, inside the
  // metropolis, deduplicated by kind, name and cell
  if (z === services.indexZoom && vt.layers.pois) {
    const source = vt.layers.pois;
    for (let i = 0; i < source.length; i++) {
      const f = source.feature(i);
      const kind = servicesKind(f.properties);
      if (!kind) continue;
      const name = cleanName(f.properties.name);
      const [pt] = f.loadGeometry()[0] ?? [];
      if (!pt || !name) continue;
      const [lng, lat] = tileToLngLat(z, x, y, [pt.x, pt.y]);
      if (!pointInPolygons([lng, lat], perimeter)) continue; // inside the metropolis only
      const key = `${kind}|${name}|${lat.toFixed(services.dedupeDecimals)}|${lng.toFixed(services.dedupeDecimals)}`;
      if (!servicePlaces.has(key))
        servicePlaces.set(key, { category: services.categories[kind], chain: null, kind, name, lng: +lng.toFixed(5), lat: +lat.toFixed(5), suburb: suburbOf(suburbs, lng, lat), pinned: false });
    }
  }

  // every count comes from the layers as written, so the pinned-place
  // injection is reflected; stops are counted once, at the index zoom
  for (const [name, layer] of Object.entries(layers)) {
    counts[name] = (counts[name] ?? 0) + layer.length;
    perZoom[`${z}:${name}`] = (perZoom[`${z}:${name}`] ?? 0) + layer.length;
    for (let i = 0; i < layer.length; i++) {
      const kind = layer.feature(i).properties.kind;
      if (kind === undefined) continue;
      counts[`${name}.${kind}`] = (counts[`${name}.${kind}`] ?? 0) + 1;
      perZoom[`${z}:${name}.${kind}`] = (perZoom[`${z}:${name}.${kind}`] ?? 0) + 1;
      if (z === shopping.indexZoom && STOP_KINDS.has(kind)) stopCounts[kind] = (stopCounts[kind] ?? 0) + 1;
    }
  }

  // a tile with no kept feature is not written: the protocol handler turns the
  // SPA fallback's HTML into an empty tile, and the coast stays empty
  if (!Object.keys(layers).length) continue;
  const pbf = vtPbf.fromVectorTileJs({ layers });
  const file = path.join(outDir, String(z), String(x), `${y}.pbf`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, pbf);
  fileCount++;
  totalBytes += pbf.length;
  largest = Math.max(largest, pbf.length);
}

// the pinned places are index entries too (their category comes from the
// config); only the owner-pinned places (no chain) carry pinned === true
for (const pin of pins) {
  const key = `${pin.name}|${pin.lat.toFixed(shopping.dedupeDecimals)}|${pin.lng.toFixed(shopping.dedupeDecimals)}`;
  indexPlaces.set(key, { category: pin.category, chain: pin.chain, name: pin.name, kind: pin.kind, lng: pin.lng, lat: pin.lat, suburb: suburbOf(suburbs, pin.lng, pin.lat), pinned: isOwnerPinned(pin) });
}
// the curated Iranian groceries join the shopping index as pinned entries —
// injected from the SAME config array newcomer.json publishes from (integrate,
// don't duplicate: one source of truth). The newcomer layer keeps drawing
// them on the map (the shopping layer skips pinned Iranian grocers, so every
// place draws exactly once), and the index carries the full category: the
// pipeline's own matches plus the curated directory (§7: 31 places).
for (const place of CONFIG.newcomer.places) {
  if (place.kind !== "iranian_grocer") continue;
  const key = `${place.name}|${place.lat.toFixed(shopping.dedupeDecimals)}|${place.lng.toFixed(shopping.dedupeDecimals)}`;
  indexPlaces.set(key, { category: place.category, chain: null, kind: place.kind, name: place.name, lng: place.lng, lat: place.lat, suburb: suburbOf(suburbs, place.lng, place.lat), pinned: true });
}
const stores = [...indexPlaces.values()].sort((a, b) => a.name.localeCompare(b.name) || a.lng - b.lng);
const serviceEntries = [...servicePlaces.values()].sort((a, b) => a.name.localeCompare(b.name) || a.lng - b.lng);

// the build fails if a pinned place or an owner-named chain is missing
const missing = shopping.requiredPlaces.filter((name) => !stores.some((s) => s.name === name));
if (missing.length) throw new Error(`required place(s) missing from the shopping index: ${missing.join(", ")}`);
const missingChains = shopping.requiredChains.filter((chain) => !stores.some((s) => s.chain === chain));
if (missingChains.length) throw new Error(`required chain(s) with no place in the shopping index: ${missingChains.join(", ")}`);

const generated = new Date().toISOString();
const metadata = {
  bounds: bounds.map((v) => Number(v.toFixed(5))),
  minzoom: Math.min(...detail.tileZooms),
  maxzoom: Math.max(...detail.tileZooms),
  layers: [...detail.layers],
  tiles: fileCount,
  bytes: totalBytes,
  largestTileBytes: largest,
  generated,
  source: {
    name: CONFIG.sources.detail.name ?? CONFIG.sources.detail.title,
    url: CONFIG.sources.detail.url,
    dataDate: CONFIG.sources.detail.dataDate ?? detail.protomapsBuild,
    licence: CONFIG.sources.detail.licence,
  },
  buildScript: "scripts/data/build-detail-tiles.mjs",
  counts: Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))),
  perZoom,
  stopCounts,
};
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(dataDir, "detail.json"), `${JSON.stringify(metadata, null, 1)}\n`);

const categories = [...new Set(shopping.categories.map((c) => c.category))].sort();
const shoppingJson = { generated, categories, stores }; // `pinned` rides along on every store
const shoppingText = `${JSON.stringify(shoppingJson, null, 1)}\n`;
writeFileSync(path.join(dataDir, "shopping.json"), shoppingText);

// the everyday-services index (Round 4): the shopping store's published
// shape exactly, so a future fold into search or the shopping index is
// mechanical; `pinned` rides along on every place (false throughout — the
// curated government sites stay in newcomer.json, drawn by the newcomer layer)
const serviceCategories = [...new Set(Object.values(services.categories))].sort();
const servicesJson = { generated, categories: serviceCategories, places: serviceEntries };
const servicesText = `${JSON.stringify(servicesJson, null, 1)}\n`;
writeFileSync(path.join(dataDir, "services.json"), servicesText);

// ---- budgets (contract section 6) ---------------------------------------------
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
const dataFiles = dataDir === path.join(ROOT, "public", "data") ? walk(dataDir) : [];
if (dataFiles.length) {
  if (dataFiles.length > detail.budgets.maxFilesUnderData) throw new Error(`${dataFiles.length} files under public/data exceeds ${detail.budgets.maxFilesUnderData}`);
  // the searchable index and the shopping index are generated files with
  // their own budgets (contract section 6's amendments: the search round's
  // 3 MB row, and the REQUEST-1 port's 1.5 MB row — the newcomer retail
  // kinds grow the shopping index from 1,889 to ~5,200 places); the 1 MB
  // per-file row was written for the many small tile files
  const largestFileExceptions = new Set([path.join(dataDir, "search-index.json"), path.join(dataDir, "shopping.json")]);
  for (const file of dataFiles)
    if (!largestFileExceptions.has(file) && statSync(file).size > detail.budgets.maxLargestTileBytes)
      throw new Error(`${file} exceeds the 1 MB largest-file budget`);
}
if (totalBytes > detail.budgets.maxBytes) throw new Error(`detail tiles ${totalBytes} bytes exceed ${detail.budgets.maxBytes}`);
if (Buffer.byteLength(shoppingText) > shopping.maxBytes) throw new Error(`shopping.json ${Buffer.byteLength(shoppingText)} bytes exceed ${shopping.maxBytes}`);
if (stores.length < shopping.minPlaces) throw new Error(`${stores.length} shopping places is below the ${shopping.minPlaces} floor`);
if (Buffer.byteLength(servicesText) > services.maxBytes) throw new Error(`services.json ${Buffer.byteLength(servicesText)} bytes exceed ${services.maxBytes}`);
if (serviceEntries.length < services.minPlaces) throw new Error(`${serviceEntries.length} service places is below the ${services.minPlaces} floor`);

log(`tiles written: ${fileCount} of ${tiles.length} candidates; ${totalBytes} bytes; largest ${largest} bytes; ${((Date.now() - started) / 1000).toFixed(1)}s`);
log(`stops at z${shopping.indexZoom}: ${JSON.stringify(stopCounts)}`);
log(`shopping.json: ${stores.length} places, ${Buffer.byteLength(shoppingText)} bytes; pinned: ${stores.filter((s) => s.pinned).length}; categories: ${categories.join(", ")}`);
const serviceKindCounts = {};
for (const s of serviceEntries) serviceKindCounts[s.kind] = (serviceKindCounts[s.kind] ?? 0) + 1;
log(`services.json: ${serviceEntries.length} places, ${Buffer.byteLength(servicesText)} bytes; ${JSON.stringify(serviceKindCounts)}`);
log(`counts: ${JSON.stringify(counts)}`);
