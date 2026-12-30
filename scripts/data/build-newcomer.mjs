/**
 * Build public/data/newcomer.json — the curated newcomer places of Round 4
 * (docs/ROUND-4-NEWCOMER-PLACES.md): the Iranian grocery directory (the
 * owner's explicit priority, 27 verified places) and the 19 Centrelink /
 * Medicare / Services Australia government service centres.
 *
 * This is the enrichment layer over the established release tree: the
 * entries are hand-verified curated pins, NOT tile matches — the tile set
 * carries neither Persian groceries nor office POIs, so there is nothing
 * to match against. Every entry lives in config/city.json → newcomer.places
 * with its source URL, the date checked and the coordinate derivation in
 * its note (ODbL-safe sources only: each business's own site, community
 * directories, OpenStreetMap's own office data — never a map scraper).
 *
 * The published shape follows shopping.json exactly (CONTRACTS-DETAIL §2's
 * store shape) so a future merge into the shopping index is mechanical:
 * { generated, categories, places: [{ category, chain, kind, name, lng,
 * lat, suburb, pinned }] } — chain null and pinned true on every entry (a
 * curated pin is an owner-pinned place in the shopping index's terms).
 * Suburbs come from the same Vicmap locality join the shopping build uses.
 *
 * Run: node scripts/data/build-newcomer.mjs
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { CONFIG, ROOT, log, pointInPolygons, readJson, writeJson } from "./lib/shared.mjs";

const newcomer = CONFIG.newcomer;
const shopping = CONFIG.shopping;

/** Locality lookup from suburbs.geojson (outer rings, bbox-prefiltered) — the shopping build's own join. */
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

const suburbs = loadSuburbs();

/** The metropolitan perimeter (the tile build's own construction): a curated pin outside it is a curation error — fail loud, never drop silently. */
const metroGeometry = readJson("public/data/metro-boundary.geojson").features[0].geometry;
const perimeter =
  metroGeometry.type === "Polygon"
    ? [metroGeometry]
    : metroGeometry.coordinates.map((polygon) => ({ type: "Polygon", coordinates: polygon }));

const places = newcomer.places.map((place) => {
  if (!pointInPolygons([place.lng, place.lat], perimeter)) {
    throw new Error(`${place.name} lies outside the metropolitan perimeter — check its coordinates`);
  }
  const suburb = suburbOf(suburbs, place.lng, place.lat);
  if (suburb === null) {
    throw new Error(`${place.name} falls in no Vicmap locality — check its coordinates`);
  }
  return {
    category: place.category,
    chain: null,
    kind: place.kind,
    name: place.name,
    lng: place.lng,
    lat: place.lat,
    suburb,
    pinned: true,
  };
});

/** A name may appear once (a true duplicate is a curation error); distinct businesses may share a coordinate — a shopping-centre address geocodes both shops of one plaza to the same point (Bulleen Plaza's Persian hub), and both are real. */
const names = new Map();
const coordinates = new Map();
for (const place of places) {
  if (names.has(place.name)) throw new Error(`${place.name} appears twice in newcomer.places`);
  names.set(place.name, place);
  const key = `${place.lng.toFixed(4)},${place.lat.toFixed(4)}`;
  if (coordinates.has(key))
    log(`note: ${place.name} shares its plaza coordinate with ${coordinates.get(key)} — both are real businesses at one address`);
  coordinates.set(key, place.name);
}

const index = {
  generated: new Date().toISOString(),
  categories: [...new Set(places.map((place) => place.category))].sort(),
  places,
};

writeJson(newcomer.file, index);
log(
  `${newcomer.file}: ${places.length} curated places (${index.categories.join(", ")}) — ` +
    `the Round 4 enrichment layer over the established set`,
);
