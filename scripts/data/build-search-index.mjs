// Build public/data/search-index.json: the searchable index of every named
// feature on the Urbanica map — streets, shops, stops, landmarks, parks and
// water (the search-everything round), plus the Round 4 newcomer places:
// the grown shopping index (cheap eats, the grocers, printing, bicycle
// shops), the everyday services index and the curated newcomer directory
// (REQUEST 2, ruled 31 December 2026).
// Repeatable: all knobs in config/city.json. Run: node scripts/data/build-search-index.mjs
// Flags: --bus-stops  include bus stops (kind bus_stop) with the other stops;
//                      also on when config search.includeBusStops is true.
//
// Pipeline: detail tiles (public/data/detail, OpenStreetMap via the Protomaps
//           daily build, ODbL) + shopping.json + services.json +
//           newcomer.json (the indexes the map's layers draw) + the Vicmap
//           geography products (CC BY 4.0: parks.geojson, water.geojson,
//           suburbs.geojson)
//           -> streets: per tile the longest labelled way of every name (the
//              kinds the map labels: freeway, arterial, street — lanes and
//              footpaths are never labelled, so their names stay out), the
//              ways grouped by normalized name and greedily clustered at
//              2 km, anchored at the top cluster's length-weighted centroid
//           -> places: stops, landmarks and shopping points, deduplicated by
//              kind, normalized name and a 3-decimal (about 100 m) cell, so a
//              feature drawn at zooms 14 and 15 collapses; water polygons are
//              indexed once per name, keeping the largest tile polygon
//           -> parks (parks.geojson) and the water names the tiles lack
//              (water.geojson): one entry per name, the largest polygon kept
//           -> near: the suburb each anchor lies in (suburbs.geojson)
//           -> street: the nearest labelled street of every place (its
//              address line, "street, suburb VIC" — Australian form), found
//              through a 0.01° grid of every labelled street segment
//           -> public/data/search-index.json (kinds, near names, street
//              names, entries)
//
// Run after build-detail-tiles.mjs: the index is derived from the tiles that
// build wrote. Coordinates are rounded to 4 decimals (about 10 m) — coarser
// than the pipeline's usual 1e-5 degrees, because an anchor only centres a
// search result. The 10,000-entry floor holds the metropolitan set only: the
// committed fixture tiles yield about 3,000 entries and must still build.
//
// Entry shape (v2): [name, kindIndex, lng, lat, nearIndex] for streets;
// places add a sixth field, the street-name index (-1 when no labelled
// street lies within 500 m), and shopping places a seventh, the brand.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { CONFIG, ROOT, log, pointInPolygons, readJson, writeJson } from "./lib/shared.mjs";

// The release build never writes a `fixture` flag (the §14 defect REQUEST 2
// heals): the metropolitan set is the one with more than 1,000 tiles, the
// same test data.test.mjs's other full-set gates use. The committed fixture
// (24 tiles) is the small set.
const fixture = !(readJson("public/data/detail.json").tiles > 1000);
const includeBusStops = process.argv.includes("--bus-stops") || CONFIG.search.includeBusStops;

/** The kinds of the index, in order (CONTRACTS-DETAIL §14): streets, stops, shopping, landmarks, park, water. */
const KINDS = [
  "freeway",
  "arterial",
  "street",
  "station",
  "tram_stop",
  "taxi_rank",
  ...(includeBusStops ? ["bus_stop"] : []),
  "supermarket",
  "discount_chain",
  "market",
  "op_shop",
  "chemist",
  "fruit_veg",
  // the Round 4 newcomer retail kinds (shopping.json categories, REQUEST 2)
  "cheap_eats",
  "middle_eastern_grocer",
  "iranian_grocer",
  "printing",
  "bicycle_shop",
  // the everyday services (services.json) and the curated newcomer
  // directory's government centres (newcomer.json)
  "medical_centre",
  "bank",
  "community_centre",
  "budget_gym",
  "aquatic_centre",
  "government_service",
  "hospital",
  "library",
  "stadium",
  "museum",
  "zoo",
  "monument",
  "attraction",
  "university",
  "arts_centre",
  "gallery",
  // the round's full landmark vocabulary (CONTRACTS-DETAIL §2, the tile
  // set's pois kinds): these carry the placeFallback glyph in the UI
  // (searchIndex.ts kindIconName) — added when the round's tile schema
  // replaced the pre-v1.3 curated classes
  "theatre",
  "memorial",
  "college",
  "townhall",
  "bus_station",
  "ferry_terminal",
  "aerodrome",
  "winery",
  "landmark",
  "lighthouse",
  "botanical_garden",
  "casino",
  "conference_centre",
  "exhibition_centre",
  "aquarium",
  "park",
  "river",
  "canal",
  "basin",
  "water",
];
const KIND_INDEX = new Map(KINDS.map((kind, i) => [kind, i]));
/** The road kinds the map labels (lanes and footpaths are never labelled, so their names are not visibly present). */
const STREET_KINDS = ["freeway", "arterial", "street"];
/** The round's tile `kind` (CONTRACTS-DETAIL §1) → the index's street kind. */
const ROAD_KIND = { highway: "freeway", major_road: "arterial", minor_road: "street" };
/** `minor_road` kinds the map draws as lanes or alleys (B's street filter,
 * contract §4): never labelled, so never searchable. */
const LANE_KIND_DETAILS = new Set(["service", "alley", "laneway", "parking_aisle", "driveway"]);
/** The pois `kind` (contract §1–§2) that pass into the index unchanged. */
const POI_KIND_PASSTHROUGH = new Set([
  "station", "tram_stop", "taxi",
  // shopping, service and newcomer kinds are excluded: their entries come
  // from shopping.json / services.json / newcomer.json below, never from
  // the raw tile kinds (the tiles carry bank/community_centre/fast_food
  // pois too — reading both would double-count the same places)
  ...KINDS.filter((kind) => !["river", "canal", "basin", "water", "park", "taxi_rank", "bus_stop", "supermarket", "discount_chain", "market", "op_shop", "chemist", "fruit_veg", "cheap_eats", "middle_eastern_grocer", "iranian_grocer", "printing", "bicycle_shop", "medical_centre", "bank", "community_centre", "budget_gym", "aquatic_centre", "government_service"].includes(kind)),
]);
/** The round's pois shop kinds are NOT read from the tiles: the affordable-shopping layer draws shopping.json (contract §2), so the index reads that file — see the shopping block below. */

/**
 * Names normalize case, hyphen spacing and runs of spaces, so
 * "Diggers Rest-Coimadai Road" and "Diggers Rest - Coimadai Road" are one street.
 */
const norm = (s) => s.toLowerCase().replace(/\s*-\s*/g, "-").replace(/\s+/g, " ").trim();
const round4 = (v) => Math.round(v * 10000) / 10000;
/** Extent-4096 tile point → [lng, lat] (the build's tileToLngLat). */
const tileToLngLat = (z, x, y, px, py, extent) => {
  const n = 2 ** z;
  return [((x + px / extent) / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / extent)) / n))) * 180) / Math.PI];
};
/** Metres per extent unit at zoom z (Web Mercator, evaluated at the metro's latitude). */
const metresPerUnit = (z) => ((360 / 2 ** z) / 4096) * 111320 * Math.cos((-37.8 * Math.PI) / 180);
/** Planar distance in metres at city scale: 111 km per degree, longitude shrunk by cos(lat). */
const distanceM = (ax, ay, bx, by) => Math.hypot((ax - bx) * 111000 * Math.cos((((ay + by) / 2) * Math.PI) / 180), (ay - by) * 111000);
/** |Shoelace| area of a lng/lat ring in degree² (only the ordering between polygons matters here). */
const shoelace = (ring) => {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(area / 2);
};
/** The outer ring of the largest part of a (Multi)Polygon. */
const largestRing = (geometry) => {
  if (geometry.type === "Polygon") return geometry.coordinates[0];
  let best = null;
  let bestArea = -1;
  for (const part of geometry.coordinates) {
    const area = shoelace(part[0]);
    if (area > bestArea) {
      bestArea = area;
      best = part[0];
    }
  }
  return best;
};

// ---- one pass over every detail tile -----------------------------------------
const TILE_FILE = /(\d+)[/\\](\d+)[/\\](\d+)\.pbf$/;
const detailDir = path.join(ROOT, "public", "data", "detail");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
const tileFiles = walk(detailDir)
  .filter((file) => file.endsWith(".pbf"))
  .sort((a, b) => {
    const ka = TILE_FILE.exec(a);
    const kb = TILE_FILE.exec(b);
    return ka[1] - kb[1] || ka[2] - kb[2] || ka[3] - kb[3];
  });
log(`detail tiles: ${tileFiles.length}${fixture ? " (fixture set)" : ""}`);

const streets = new Map(); // norm name -> { points: [{lng, lat, w, kind, name}], name, maxW }
const places = new Map(); // kind|norm|cell -> { name, kind, lng, lat, brand? }
const tileWater = new Map(); // norm name -> { area, kind, lng, lat, name } (largest polygon wins)

// ---- the street-segment grid (a place's address line) -------------------------
// Every labelled street segment, in a 0.01° grid (about 1.1 km), so a place
// finds its nearest street by probing the home cell and its eight neighbours.
const CELL = 0.01;
const grid = new Map(); // `${cellX}:${cellY}` -> [street, [ax, ay, bx, by, nameId]]
const nameIds = new Map(); // norm name -> small int (a nameId IS a streets key)
let nextNameId = 0;
const addStreetSegment = (a, b, street) => {
  let nameId = nameIds.get(street);
  if (nameId === undefined) {
    nameId = nextNameId++;
    nameIds.set(street, nameId);
  }
  const segment = [a, b, nameId];
  const x1 = Math.floor(a[0] / CELL);
  const y1 = Math.floor(a[1] / CELL);
  const x2 = Math.floor(b[0] / CELL);
  const y2 = Math.floor(b[1] / CELL);
  for (let cx = Math.min(x1, x2); cx <= Math.max(x1, x2); cx++) {
    for (let cy = Math.min(y1, y2); cy <= Math.max(y1, y2); cy++) {
      const key = `${cx}:${cy}`;
      let cell = grid.get(key);
      if (!cell) {
        cell = [];
        grid.set(key, cell);
      }
      cell.push(segment);
    }
  }
};
/** The nearest labelled street (a streets key) within `maxM` metres of the point, or null. */
const nearestStreet = (lng, lat, maxM) => {
  const cellX = Math.floor(lng / CELL);
  const cellY = Math.floor(lat / CELL);
  const cosLat = Math.cos((lat * Math.PI) / 180);
  let best = null;
  let bestDistance = maxM;
  for (let cx = cellX - 1; cx <= cellX + 1; cx++) {
    for (let cy = cellY - 1; cy <= cellY + 1; cy++) {
      for (const [a, b, nameId] of grid.get(`${cx}:${cy}`) ?? []) {
        // point-to-segment distance, in metres, at the place's latitude
        const ax = (a[0] - lng) * 111000 * cosLat;
        const ay = (a[1] - lat) * 111000;
        const bx = (b[0] - lng) * 111000 * cosLat;
        const by = (b[1] - lat) * 111000;
        const dx = bx - ax;
        const dy = by - ay;
        const lengthSquared = dx * dx + dy * dy;
        const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
        const distance = Math.hypot(ax + t * dx, ay + t * dy);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = nameId;
        }
      }
    }
  }
  return best;
};

const seePlace = (kind, name, lng, lat, brand) => {
  const key = `${kind}|${norm(name)}|${lng.toFixed(3)}|${lat.toFixed(3)}`;
  if (!places.has(key)) places.set(key, { name, kind, lng, lat, brand: brand || undefined });
};

for (const file of tileFiles) {
  const [, zs, xs, ys] = TILE_FILE.exec(file);
  const [z, x, y] = [zs, xs, ys].map(Number);
  const tile = new VectorTile(new Pbf(readFileSync(file)));

  // streets: the longest labelled way of every name in this tile, and every
  // labelled segment for the address grid
  const roads = tile.layers.roads;
  if (roads) {
    const perTile = new Map(); // raw name -> { w, kind, lng, lat }
    const scale = metresPerUnit(z);
    for (let i = 0; i < roads.length; i++) {
      const p = roads.feature(i).properties;
      if (!p.name || ROAD_KIND[p.kind] === undefined) continue;
      if (p.kind === "minor_road" && LANE_KIND_DETAILS.has(p.kind_detail)) continue; // a lane or alley, never labelled
      p.kind = ROAD_KIND[p.kind];
      const lines = roads.feature(i).loadGeometry();
      let units = 0;
      let longest = -1;
      let mid = null;
      for (const line of lines) {
        for (let j = 1; j < line.length; j++) {
          const d = Math.hypot(line[j].x - line[j - 1].x, line[j].y - line[j - 1].y);
          units += d;
          if (d > longest) {
            longest = d;
            mid = [(line[j - 1].x + line[j].x) / 2, (line[j - 1].y + line[j].y) / 2];
          }
        }
      }
      const w = units * scale;
      const prev = perTile.get(p.name);
      if (prev && prev.w >= w) continue;
      const anchor = mid ? tileToLngLat(z, x, y, mid[0], mid[1], roads.extent) : tileToLngLat(z, x, y, lines[0][0].x, lines[0][0].y, roads.extent);
      perTile.set(p.name, { w, kind: p.kind, lng: anchor[0], lat: anchor[1] });
    }
    for (const [name, way] of perTile) {
      const key = norm(name);
      let street = streets.get(key);
      if (!street) {
        street = { points: [], name, maxW: -1 };
        streets.set(key, street);
      }
      street.points.push({ lng: way.lng, lat: way.lat, w: way.w, kind: way.kind });
      if (way.w > street.maxW) {
        street.maxW = way.w;
        street.name = name; // the longest stretch names the street
      }
    }
    for (let i = 0; i < roads.length; i++) {
      const p = roads.feature(i).properties;
      if (!p.name || ROAD_KIND[p.kind] === undefined) continue;
      if (p.kind === "minor_road" && LANE_KIND_DETAILS.has(p.kind_detail)) continue;
      p.kind = ROAD_KIND[p.kind];
      const lines = roads.feature(i).loadGeometry();
      const street = streets.get(norm(p.name));
      if (!street) continue;
      let prevPoint = null;
      for (const line of lines) {
        for (const v of line) {
          const point = tileToLngLat(z, x, y, v.x, v.y, roads.extent);
          if (prevPoint !== null) addStreetSegment(prevPoint, point, street);
          prevPoint = point;
        }
        prevPoint = null; // rings of a MultiLineString never join
      }
    }
  }

  // places: the pois layer (stops and landmarks — the round's tile schema,
  // contract §1: one layer, `kind` + `name`). The affordable-shopping layer
  // draws shopping.json, so its entries come from that file below, not from
  // the tile shop kinds.
  const pois = tile.layers.pois;
  if (pois) {
    for (let i = 0; i < pois.length; i++) {
      const p = pois.feature(i).properties;
      if (!p.name) continue; // unnamed bus stops and taxi ranks are not searchable
      if (p.kind === "bus_stop" ? !includeBusStops : !POI_KIND_PASSTHROUGH.has(p.kind)) continue;
      const pt = pois.feature(i).loadGeometry()[0][0];
      const [lng, lat] = tileToLngLat(z, x, y, pt.x, pt.y, pois.extent);
      seePlace(p.kind === "taxi" ? "taxi_rank" : p.kind, p.name, lng, lat);
    }
  }
  const water = tile.layers.water;
  if (water) {
    for (let i = 0; i < water.length; i++) {
      const p = water.feature(i).properties;
      if (!p.name) continue;
      // the round's water vocabulary (contract §1: stream, water, drain, river,
      // …) onto the index's four (§14) — an unmapped kind is generic water
      p.kind = ({ river: "river", stream: "river", canal: "canal", drain: "canal", basin: "basin" })[p.kind] ?? "water";
      const ring = water.feature(i).loadGeometry()[0];
      let sx = 0;
      let sy = 0;
      let cross = 0;
      let first = null;
      let prev = null;
      for (const v of ring) {
        const [lng, lat] = tileToLngLat(z, x, y, v.x, v.y, water.extent);
        if (first === null) first = [lng, lat];
        else cross += prev[0] * lat - lng * prev[1];
        prev = [lng, lat];
        sx += lng;
        sy += lat;
      }
      if (prev !== null && first !== null) cross += prev[0] * first[1] - first[0] * prev[1];
      const area = Math.abs(cross / 2);
      const key = norm(p.name);
      const best = tileWater.get(key);
      if (!best || area > best.area) tileWater.set(key, { area, kind: p.kind, lng: sx / ring.length, lat: sy / ring.length, name: p.name });
    }
  }
}
log(`street names: ${streets.size}; places: ${places.size}; tile water names: ${tileWater.size}`);

// ---- affordable shopping: shopping.json (the layer the map draws) -------------
// The shopping layer's data is the curated index (contract §2), not the raw
// tile shop kinds — so the search index reads the same file. Category → the
// index's shopping kind (§14); the chain, when one exists, is the brand.
const SHOPPING_CATEGORY_KIND = {
  "major supermarket": "supermarket",
  "other supermarket": "supermarket",
  "other supermarket chain": "supermarket",
  "discount supermarket": "supermarket",
  "ethnic supermarket": "supermarket",
  // Costco is the contract §14 example of a discount_chain entry; the
  // wholesale clubs are discount stores, not supermarkets
  "wholesale club": "discount_chain",
  "discount pharmacy": "chemist",
  "fruit and vegetable shop": "fruit_veg",
  market: "market",
  "op shop / second-hand": "op_shop",
  "discount department store": "discount_chain",
  "discount variety store": "discount_chain",
  // the Round 4 newcomer retail categories (REQUEST 1's port, folded into
  // search by REQUEST 2)
  "cheap eats": "cheap_eats",
  "middle eastern grocer": "middle_eastern_grocer",
  "iranian grocer": "iranian_grocer",
  printing: "printing",
  "bicycle shop": "bicycle_shop",
};
{
  const index = readJson("public/data/shopping.json");
  for (const store of index.stores) {
    const kind = SHOPPING_CATEGORY_KIND[store.category];
    // an unmapped category must fail loudly, never silently drop a whole
    // class of places from search (the REQUEST-2 defect class)
    if (!kind) throw new Error(`shopping.json category "${store.category}" has no search kind — add it to SHOPPING_CATEGORY_KIND and KINDS`);
    seePlace(kind, store.name, store.lng, store.lat, store.chain || undefined);
  }
  log(`shopping.json places: ${index.stores.length}`);
}

// ---- everyday services: services.json (the layer the map draws) --------------
// Medical centres, banks, community centres, budget gyms and aquatic
// centres (REQUEST 1's services index, folded into search by REQUEST 2).
const SERVICES_CATEGORY_KIND = {
  "medical centre": "medical_centre",
  bank: "bank",
  "community centre": "community_centre",
  "budget gym": "budget_gym",
  "aquatic centre": "aquatic_centre",
};
{
  const index = readJson("public/data/services.json");
  for (const place of index.places) {
    const kind = SERVICES_CATEGORY_KIND[place.category];
    if (!kind) throw new Error(`services.json category "${place.category}" has no search kind — add it to SERVICES_CATEGORY_KIND and KINDS`);
    seePlace(kind, place.name, place.lng, place.lat);
  }
  log(`services.json places: ${index.places.length}`);
}

// ---- curated newcomer places: newcomer.json -----------------------------------
// The 27 curated Iranian groceries and 19 government service centres. The
// Iranian groceries also join shopping.json as pinned iranian_grocer
// entries from the same config array, so seePlace's kind+name+cell dedup
// collapses the pair into one entry; the government centres exist only
// here.
const NEWCOMER_CATEGORY_KIND = {
  "iranian grocer": "iranian_grocer",
  "government service centre": "government_service",
};
{
  const index = readJson("public/data/newcomer.json");
  for (const place of index.places) {
    const kind = NEWCOMER_CATEGORY_KIND[place.category];
    if (!kind) throw new Error(`newcomer.json category "${place.category}" has no search kind — add it to NEWCOMER_CATEGORY_KIND and KINDS`);
    seePlace(kind, place.name, place.lng, place.lat);
  }
  log(`newcomer.json places: ${index.places.length}`);
}

// ---- streets: one entry per name, anchored at the top cluster ----------------
// Points are sorted by longitude, then latitude; each joins the nearest
// cluster whose running (length-weighted) centroid lies within 2 km, or
// starts a new one. The cluster with the most metres of road wins, and its
// weighted centroid is the anchor; the most common kind among its points
// is the street's kind.
const streetEntries = [];
for (const street of streets.values()) {
  const points = street.points.sort((a, b) => a.lng - b.lng || a.lat - b.lat);
  const clusters = [];
  for (const p of points) {
    let pick = null;
    let bestDistance = 2001;
    for (const cluster of clusters) {
      const d = distanceM(p.lng, p.lat, cluster.lng, cluster.lat);
      if (d <= 2000 && d < bestDistance) {
        bestDistance = d;
        pick = cluster;
      }
    }
    if (!pick) {
      pick = { w: 0, lng: 0, lat: 0, kinds: new Map() };
      clusters.push(pick);
    }
    pick.w += p.w;
    pick.lng += (p.lng - pick.lng) * (p.w / pick.w);
    pick.lat += (p.lat - pick.lat) * (p.w / pick.w);
    pick.kinds.set(p.kind, (pick.kinds.get(p.kind) ?? 0) + 1);
  }
  const best = clusters.reduce((win, c) => (c.w > win.w ? c : win));
  const kind = STREET_KINDS.reduce((win, k) => ((best.kinds.get(k) ?? 0) > (best.kinds.get(win) ?? 0) ? k : win));
  streetEntries.push({ name: street.name, kind, lng: best.lng, lat: best.lat });
}

// ---- parks and the water names the tiles lack --------------------------------
// One entry per name: the largest polygon carries the name and its centroid.
const collectPolygons = (file, skip) => {
  const byName = new Map();
  for (const feature of readJson(file).features) {
    const name = feature.properties.name;
    if (!name || !feature.geometry) continue;
    const key = norm(name);
    if (skip?.has(key)) continue;
    const ring = largestRing(feature.geometry);
    const area = shoelace(ring);
    const prev = byName.get(key);
    if (!prev || area > prev.area) {
      let sx = 0;
      let sy = 0;
      for (const [lng, lat] of ring) {
        sx += lng;
        sy += lat;
      }
      byName.set(key, { area, name, lng: sx / ring.length, lat: sy / ring.length });
    }
  }
  return byName;
};
// The map's data reach: the detail bbox (contract §1) union the metro
// coverage, plus one fringe tile. The Vicmap water and parks products reach
// beyond the metropolitan coverage (creeks and reservoirs in Mitchell Shire
// and the Yarra Ranges); a name outside the reach is not on the map and not
// searchable.
const reach = (() => {
  const coverage = readJson("public/data/metro-boundary.geojson").features[0].geometry;
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  const walkB = (coords) => {
    for (const c of coords) {
      if (Array.isArray(c[0])) walkB(c);
      else {
        if (c[0] < west) west = c[0];
        if (c[0] > east) east = c[0];
        if (c[1] < south) south = c[1];
        if (c[1] > north) north = c[1];
      }
    }
  };
  walkB(coverage.coordinates);
  const [dWest, dSouth, dEast, dNorth] = readJson("public/data/detail.json").bounds;
  const FRINGE = 0.03; // one zoom-14 tile
  return (lng, lat) =>
    lng >= Math.min(west, dWest - FRINGE) && lng <= Math.max(east, dEast + FRINGE) &&
    lat >= Math.min(south, dSouth - FRINGE) && lat <= Math.max(north, dNorth + FRINGE);
})();
const parks = collectPolygons("public/data/parks.geojson");
const bays = collectPolygons("public/data/water.geojson", new Set(tileWater.keys()));
for (const [byName, what] of [[parks, "parks"], [bays, "water names"]]) {
  const before = byName.size;
  for (const [key, entry] of byName) if (!reach(entry.lng, entry.lat)) byName.delete(key);
  if (byName.size !== before) log(`${what} outside the map's reach dropped: ${before - byName.size}`);
}
log(`parks: ${parks.size}; water names added from water.geojson: ${bays.size}`);

// ---- near: the suburb each anchor lies in ------------------------------------
const suburbShapes = readJson("public/data/suburbs.geojson")
  .features.filter((f) => f.properties.name && f.geometry)
  .map((f) => {
    let xmin = Infinity;
    let ymin = Infinity;
    let xmax = -Infinity;
    let ymax = -Infinity;
    const walkCoords = (coords) => {
      for (const c of coords) {
        if (Array.isArray(c[0])) walkCoords(c);
        else {
          if (c[0] < xmin) xmin = c[0];
          if (c[0] > xmax) xmax = c[0];
          if (c[1] < ymin) ymin = c[1];
          if (c[1] > ymax) ymax = c[1];
        }
      }
    };
    walkCoords(f.geometry.coordinates);
    return { name: f.properties.name, geometry: f.geometry, bbox: [xmin, ymin, xmax, ymax] };
  });
const nearOf = (lng, lat) => {
  for (const suburb of suburbShapes) {
    const [xmin, ymin, xmax, ymax] = suburb.bbox;
    if (lng < xmin || lng > xmax || lat < ymin || lat > ymax) continue;
    if (pointInPolygons([lng, lat], [suburb.geometry])) return suburb.name;
  }
  return null;
};

// ---- assemble -----------------------------------------------------------------
// Street entries carry no street of their own; every place carries the nearest
// labelled street within 500 m (the address line's street, Australian form:
// "shop, street, suburb VIC").
const idToStreet = new Map([...nameIds.entries()].map(([street, id]) => [id, street.name])); // display name
const prepared = [
  ...streetEntries,
  ...places.values(),
  ...tileWater.values(),
  ...[...parks.values()].map((p) => ({ ...p, kind: "park" })),
  ...[...bays.values()].map((b) => ({ ...b, kind: "water" })),
].map((entry) => {
  const lng = round4(entry.lng);
  const lat = round4(entry.lat);
  const isStreet = STREET_KINDS.includes(entry.kind);
  const streetId = isStreet ? null : nearestStreet(lng, lat, 500);
  return {
    name: entry.name,
    kind: entry.kind,
    lng,
    lat,
    brand: entry.brand,
    near: nearOf(lng, lat),
    street: isStreet || streetId === null ? null : idToStreet.get(streetId),
  };
});

const nearNames = [...new Set(prepared.map((entry) => entry.near).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const nearIndex = new Map(nearNames.map((name, i) => [name, i]));
const streetNames = [...new Set(prepared.map((entry) => entry.street).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const streetIndex = new Map(streetNames.map((name, i) => [name, i]));
prepared.sort((a, b) => KIND_INDEX.get(a.kind) - KIND_INDEX.get(b.kind) || a.name.localeCompare(b.name));
const entries = prepared.map((entry) => {
  const item = [entry.name, KIND_INDEX.get(entry.kind), entry.lng, entry.lat, entry.near ? nearIndex.get(entry.near) : -1];
  const isStreet = STREET_KINDS.includes(entry.kind);
  if (!isStreet) item.push(entry.street ? streetIndex.get(entry.street) : -1);
  if (entry.brand) item.push(entry.brand);
  return item;
});

const byKind = {};
for (const [, kindIndex] of entries) byKind[KINDS[kindIndex]] = (byKind[KINDS[kindIndex]] ?? 0) + 1;
log(`entries: ${entries.length} by kind: ${JSON.stringify(byKind)}`);
log(`near suburbs: ${nearNames.length}; anchors outside every suburb: ${entries.filter((e) => e[4] === -1).length}`);
log(`street names for places: ${streetNames.length}; places without a street within 500 m: ${entries.filter((e) => e.length > 5 && e[5] === -1).length}`);
if (!fixture && entries.length < 10000) throw new Error(`search index has only ${entries.length} entries — expected at least 10,000 for the metropolitan set; check the detail tiles and config.search`);

const out = writeJson("public/data/search-index.json", {
  v: 2,
  generated: new Date().toISOString(),
  source: {
    id: "urbanica-search-index",
    title: "Searchable index of every named feature on the Urbanica map — streets, shops, stops, landmarks, parks and water, plus the newcomer retail, everyday services and curated newcomer places — derived from the detail tile set, the shopping, services and newcomer indexes, and the parks and water geography products",
    derivedFrom: ["public/data/detail", "public/data/shopping.json", "public/data/services.json", "public/data/newcomer.json", "public/data/parks.geojson", "public/data/water.geojson", "public/data/suburbs.geojson"],
    licence: "ODbL 1.0 (OpenStreetMap contributors) and Vicmap (parks, water, localities)",
  },
  kinds: KINDS,
  near: nearNames,
  streets: streetNames,
  entries,
});
log(`wrote ${out} (${entries.length} entries)`);
