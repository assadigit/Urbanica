// Data pipeline tests (Agent B lane, scripts/data/). Complements
// tests/data.test.ts (Agent A): that file gates the shipped files as product
// content (SuburbProps contract, tile decoding, metadata count, 25 MiB per
// file); this one gates what the build owns — the configuration and the
// serving invariants the product gates cannot see.
//
// Map-detail round (orchestrator/CONTRACTS-DETAIL.md): the detail tile set
// (§2), the transit line files (§3) and the shopping index (§4) are gated here
// against the classification tables in lib/detail-kinds.mjs, in both states
// the repository knows — the committed fixture (detail.json.fixture === true)
// and the published metropolitan set.
// Runs with `npm test` (vitest; no network, no build).
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { describe, expect, it } from "vitest";
import { DETAIL_GEOMETRY, DETAIL_KINDS, DETAIL_LAYERS, DETAIL_PROPERTIES, DETAIL_ZOOM14_LAYERS } from "./lib/detail-kinds.mjs";
import { parseOsmXml, pointInPolygons } from "./lib/shared.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DATA = path.join(ROOT, "public", "data");
const readJson = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
const config = readJson("config/city.json");
const schema = readJson("config/city.schema.json");

/** Every file under a directory, recursively. */
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

// ---------------------------------------------------------------------------
// Minimal JSON Schema (2020-12 subset) validator, so config/city.json is
// actually checked against config/city.schema.json in CI without adding a
// dependency. Supports: $ref/$defs, type, enum, required, properties,
// additionalProperties, items, minItems/maxItems, minProperties, minLength,
// pattern, minimum/maximum/exclusiveMinimum. Returns a list of "path: message".
function validate(node, value, root = schema, path = "config") {
  if (node.$ref) {
    const target = node.$ref
      .slice(2)
      .split("/")
      .reduce((acc, part) => acc[part], root);
    return validate(target, value, root, path);
  }
  if (node === false) return [`${path}: not allowed`];
  if (node === true) return [];
  const errors = [];
  const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
  if (node.type) {
    const wants = Array.isArray(node.type) ? node.type : [node.type];
    const ok = wants.some((want) =>
      want === "integer" ? Number.isInteger(value) : want === typeOf(value),
    );
    if (!ok) return [`${path}: expected type ${wants.join("|")}, got ${typeOf(value)}`];
  }
  if (node.enum && !node.enum.some((option) => JSON.stringify(option) === JSON.stringify(value))) {
    errors.push(`${path}: ${JSON.stringify(value)} not in enum`);
  }
  if (typeof value === "string") {
    if (node.minLength !== undefined && value.length < node.minLength) errors.push(`${path}: shorter than minLength ${node.minLength}`);
    if (node.pattern && !new RegExp(node.pattern).test(value)) errors.push(`${path}: does not match ${node.pattern}`);
  }
  if (typeof value === "number") {
    if (node.minimum !== undefined && value < node.minimum) errors.push(`${path}: below minimum ${node.minimum}`);
    if (node.maximum !== undefined && value > node.maximum) errors.push(`${path}: above maximum ${node.maximum}`);
    if (node.exclusiveMinimum !== undefined && value <= node.exclusiveMinimum) errors.push(`${path}: not above ${node.exclusiveMinimum}`);
  }
  if (Array.isArray(value)) {
    if (node.minItems !== undefined && value.length < node.minItems) errors.push(`${path}: fewer than ${node.minItems} items`);
    if (node.maxItems !== undefined && value.length > node.maxItems) errors.push(`${path}: more than ${node.maxItems} items`);
    if (node.items) {
      value.forEach((item, i) => {
        errors.push(...validate(node.items, item, root, `${path}[${i}]`));
      });
    }
  }
  if (typeOf(value) === "object") {
    for (const key of node.required ?? []) {
      if (!(key in value)) errors.push(`${path}: missing required property "${key}"`);
    }
    if (node.minProperties !== undefined && Object.keys(value).length < node.minProperties) {
      errors.push(`${path}: fewer than minProperties ${node.minProperties}`);
    }
    for (const [key, propSchema] of Object.entries(node.properties ?? {})) {
      if (key in value) errors.push(...validate(propSchema, value[key], root, `${path}.${key}`));
    }
    if (node.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!(key in (node.properties ?? {}))) errors.push(`${path}: unexpected property "${key}"`);
      }
    }
  }
  return errors;
}

describe("config/city.json against config/city.schema.json", () => {
  it("validates with zero errors", () => {
    const errors = validate(schema, config);
    if (errors.length) console.error(errors.join("\n"));
    expect(errors).toEqual([]);
  });

  it("the schema validator actually rejects bad configs", () => {
    // remove a required knob
    const noDetail = structuredClone(config);
    delete noDetail.detail;
    expect(validate(schema, noDetail).some((e) => e.includes('missing required property "detail"'))).toBe(true);
    // remove another required knob
    const noStations = structuredClone(config);
    delete noStations.stations;
    expect(validate(schema, noStations).some((e) => e.includes('missing required property "stations"'))).toBe(true);
    // remove the landmarks knob
    const noLandmarks = structuredClone(config);
    delete noLandmarks.landmarks;
    expect(validate(schema, noLandmarks).some((e) => e.includes('missing required property "landmarks"'))).toBe(true);
    // a class rule with no tags at all
    const emptyTags = structuredClone(config);
    emptyTags.landmarks.classRules[0].tags = {};
    expect(validate(schema, emptyTags).some((e) => e.includes("fewer than minProperties 1"))).toBe(true);
    // a class outside the plan's fixed enum (a library, say)
    const badClass = structuredClone(config);
    badClass.landmarks.classRules[0].class = "library";
    expect(validate(schema, badClass).some((e) => e.includes("not in enum"))).toBe(true);
    // typo in a knob name (additionalProperties: false)
    const typo = structuredClone(config);
    typo.simplify.suburbPercent = typo.simplify.suburbsPercent;
    delete typo.simplify.suburbsPercent;
    expect(validate(schema, typo).some((e) => e.includes('unexpected property "suburbPercent"'))).toBe(true);
    // wrong type
    const wrongType = structuredClone(config);
    wrongType.geography.sliverMinWidthM = "1";
    expect(validate(schema, wrongType).some((e) => e.includes("expected type number"))).toBe(true);
    // the retired coverage knobs can never come back (spec §2.3, §4.1–§4.3)
    const mitchell = structuredClone(config);
    mitchell.metro.extraLgasInsideUrbanGrowthBoundary = ["MITCHELL"];
    expect(validate(schema, mitchell).some((e) => e.includes('unexpected property "extraLgasInsideUrbanGrowthBoundary"'))).toBe(true);
    const envelope = structuredClone(config);
    envelope.metro.bboxWgs84 = [144.53, -38.35, 145.55, -37.3];
    expect(validate(schema, envelope).some((e) => e.includes('unexpected property "bboxWgs84"'))).toBe(true);
    const cutoff = structuredClone(config);
    cutoff.dropBelowAreaM2 = 50000;
    expect(validate(schema, cutoff).some((e) => e.includes('unexpected property "dropBelowAreaM2"'))).toBe(true);
    const growth = structuredClone(config);
    growth.sources.urbanGrowthArea = growth.sources.lga;
    expect(validate(schema, growth).some((e) => e.includes('unexpected property "urbanGrowthArea"'))).toBe(true);
    // a 32nd LGA or a name outside the pinned list
    const extra = structuredClone(config);
    extra.metro.lgaNames.push("MITCHELL");
    expect(validate(schema, extra).some((e) => e.includes("more than 31 items"))).toBe(true);
    const badName = structuredClone(config);
    badName.metro.lgaNames[0] = "BANYULE SHIRE";
    expect(validate(schema, badName).some((e) => e.includes("not in enum"))).toBe(true);
  });

  it("bboxes are ordered and zooms ascend (beyond what JSON Schema can express)", () => {
    for (const [label, bbox] of [["water", config.water.bboxWgs84], ["parks", config.parks.bboxWgs84], ["stations", config.stations.bboxWgs84], ["landmarks", config.landmarks.bboxWgs84], ["detail", config.detail.bboxWgs84], ["transit", config.transit.bboxWgs84]]) {
      const [xmin, ymin, xmax, ymax] = bbox;
      expect(xmin, `${label} bbox xmin < xmax`).toBeLessThan(xmax);
      expect(ymin, `${label} bbox ymin < ymax`).toBeLessThan(ymax);
    }
    const [zmin, zmax] = config.detail.tileZooms;
    expect(zmin).toBeLessThanOrEqual(zmax);
    expect(config.detail.tileZooms, "the detail set is published for zooms 14 and 15 only").toEqual([14, 15]);
    expect(config.transit.bboxWgs84, "the transit lines are clipped to the same box as the detail tiles").toEqual(config.detail.bboxWgs84);
  });

  it("keeps the metro definition the SPEC describes", () => {
    expect(config.metro.lgaNames).toHaveLength(31);
    expect(config.metro.lgaNames).not.toContain("MITCHELL");
    for (const lga of config.inner.lgaNames) {
      expect(config.metro.lgaNames, `inner LGA ${lga} must be a metro LGA`).toContain(lga);
    }
  });
});

describe("inner set and content semantics (suburbs, parks)", () => {
  const suburbs = readJson("public/data/suburbs.geojson");
  const byId = new Map(suburbs.features.map((f) => [f.properties.suburbId, f]));

  it("carries exactly the SuburbProps keys and the contract's suburbId format", () => {
    for (const feature of suburbs.features) {
      expect(Object.keys(feature.properties).sort()).toEqual(["gazettedName", "inner", "localityName", "name", "pfi", "suburbId", "ufi", "vicnamesId"]);
      expect(feature.properties.suburbId).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("the two full-page suburbs are inner", () => {
    for (const id of ["melbourne", "carlton"]) {
      expect(byId.has(id), `${id} must exist`).toBe(true);
      expect(byId.get(id).properties.inner).toBe(true);
    }
  });

  it("flags the SPEC's inner set: 3 LGAs plus South Yarra, Prahran, Windsor, Toorak", () => {
    for (const name of config.inner.extraSuburbNames) {
      const id = name.toLowerCase().replaceAll(" ", "-");
      expect(byId.has(id), `${id} must exist`).toBe(true);
      expect(byId.get(id).properties.inner, `${id} must be inner`).toBe(true);
    }
    const inner = suburbs.features.filter((f) => f.properties.inner);
    expect(inner.length).toBeGreaterThanOrEqual(30);
    expect(inner.length).toBeLessThanOrEqual(45);
  });

  it("shows the flagship parks", () => {
    const parks = readJson("public/data/parks.geojson");
    const names = new Set(parks.features.map((f) => f.properties.name.toUpperCase()));
    for (const park of ["ROYAL PARK", "FITZROY GARDENS", "KINGS DOMAIN"]) {
      expect(names.has(park), `${park} must be present`).toBe(true);
    }
  });
});

describe("asset sizes (SPEC: files under 25 MiB)", () => {
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  const files = walk(DATA);

  // Map detail round (orchestrator/CONTRACTS-DETAIL.md §12): the tile set and
  // the transit files have their own budgets; everything else stays under the
  // original limits.
  const isRoundData = (file) => /\/public\/data\/(detail|transit)\//.test(file);
  it("keeps every file under 5 MiB and the data directory outside the tile and transit sets under 25 MiB", () => {
    for (const file of files) {
      expect(statSync(file).size, `${file} under 5 MiB`).toBeLessThan(5 * 1024 * 1024);
    }
    const total = files.filter((file) => !isRoundData(file)).reduce((sum, file) => sum + statSync(file).size, 0);
    expect(total, "public/data (excluding detail/ and transit/) under 25 MiB").toBeLessThan(25 * 1024 * 1024);
  });
});

describe("public/data/stations.geojson (CBD and Southbank stations)", () => {
  const stations = readJson("public/data/stations.geojson");
  const [xmin, ymin, xmax, ymax] = config.stations.bboxWgs84;

  it("carries exactly {name, class} on Point features", () => {
    expect(stations.type).toBe("FeatureCollection");
    for (const feature of stations.features) {
      expect(feature.geometry.type).toBe("Point");
      expect(Object.keys(feature.properties).sort()).toEqual(["class", "name"]);
      expect(feature.properties.name.length).toBeGreaterThan(0);
      expect(config.stations.railwayValues).toContain(feature.properties.class);
    }
  });

  it("sits inside the CBD and Southbank box", () => {
    for (const feature of stations.features) {
      const [lon, lat] = feature.geometry.coordinates;
      expect(lon, `${feature.properties.name} lon in box`).toBeGreaterThanOrEqual(xmin);
      expect(lon, `${feature.properties.name} lon in box`).toBeLessThanOrEqual(xmax);
      expect(lat, `${feature.properties.name} lat in box`).toBeGreaterThanOrEqual(ymin);
      expect(lat, `${feature.properties.name} lat in box`).toBeLessThanOrEqual(ymax);
    }
  });

  it("pins the five CBD railway stations and stays a curated handful", () => {
    const names = new Set(stations.features.map((f) => f.properties.name));
    for (const station of ["Flinders Street", "Southern Cross", "Parliament", "Melbourne Central", "Flagstaff"]) {
      expect(names.has(station), `${station} must be present`).toBe(true);
    }
    expect(stations.features.length).toBeGreaterThanOrEqual(5);
    expect(stations.features.length).toBeLessThanOrEqual(20);
  });

  it("is a tiny file", () => {
    const bytes = statSync(path.join(DATA, "stations.geojson")).size;
    expect(bytes).toBeLessThan(100 * 1024);
  });
});

describe("scripts/data/lib/shared.mjs parseOsmXml", () => {
  // The shape that displaced North Melbourne station in the first stations
  // build: a self-closing <node/> directly before a paired <node>…</node>.
  // A naive "<node id=…[^>]*?>(…)…</node>" regex attaches the paired node's
  // tags to the self-closing node's id, silently relocating the feature to
  // the self-closing node's coordinates.
  const FIXTURE = `<osm version="0.6" generator="test">
<node id="1" lat="-37.1" lon="144.1"/>
<node id="2" lat="-37.2" lon="144.2">
  <tag k="railway" v="station"/>
  <tag k="name" v="Right Attributed Station"/>
</node>
<node id="3" lat="-37.3" lon="144.3">
  <tag k="tourism" v="attraction"/>
  <tag k="name" v="Ampersand &amp; Sons"/>
</node>
<way id="10">
  <nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="1"/>
  <tag k="tourism" v="museum"/>
  <tag k="name" v="Fixture Museum"/>
</way>
<way id="11"/>
</osm>`;

  it("attributes a paired node's tags to the paired node, not the self-closing node before it", () => {
    const { nodes, nodeTags } = parseOsmXml(FIXTURE);
    expect(nodes.size).toBe(3);
    expect(nodes.get("1")).toEqual([144.1, -37.1]);
    expect(nodeTags.size).toBe(2); // node 1 carries no tags
    expect(nodeTags.get("1")).toBeUndefined(); // the old parser failed here
    expect(nodeTags.get("2")).toEqual({ railway: "station", name: "Right Attributed Station" });
  });

  it("decodes XML entities in tag values", () => {
    const { nodeTags } = parseOsmXml(FIXTURE);
    expect(nodeTags.get("3").name).toBe("Ampersand & Sons");
  });

  it("parses ways with their node refs and tags, skipping self-closing ways", () => {
    const { ways } = parseOsmXml(FIXTURE);
    expect(ways).toHaveLength(1); // way 11 is self-closing: no body to parse
    expect(ways[0].id).toBe("10");
    expect(ways[0].nds).toEqual(["1", "2", "3", "1"]);
    expect(ways[0].tags).toEqual({ tourism: "museum", name: "Fixture Museum" });
  });
});

describe("public/data/landmarks.geojson (CBD and Southbank landmarks)", () => {
  const landmarks = readJson("public/data/landmarks.geojson");
  const [xmin, ymin, xmax, ymax] = config.landmarks.bboxWgs84;
  const CLASSES = ["attraction", "museum", "gallery", "market", "monument", "place-of-worship"];

  it("carries {name, class} and an optional wikidata id on Point features", () => {
    expect(landmarks.type).toBe("FeatureCollection");
    for (const feature of landmarks.features) {
      expect(feature.geometry.type).toBe("Point");
      const keys = Object.keys(feature.properties);
      expect(keys.every((k) => ["name", "class", "wikidata"].includes(k)), "no properties beyond name/class/wikidata").toBe(true);
      expect(keys).toContain("name");
      expect(keys).toContain("class");
      expect(feature.properties.name.length).toBeGreaterThan(0);
      expect(CLASSES).toContain(feature.properties.class);
      if ("wikidata" in feature.properties) {
        expect(feature.properties.wikidata).toMatch(/^Q\d+$/);
      }
      // the parser decodes XML entities; none may leak into the shipped names
      expect(feature.properties.name).not.toMatch(/&(amp|lt|gt|quot|apos|#\d+);/);
    }
  });

  it("sits inside the same box as the stations (the CBD and Southbank detail area)", () => {
    expect(config.landmarks.bboxWgs84).toEqual(config.stations.bboxWgs84);
    for (const feature of landmarks.features) {
      const [lon, lat] = feature.geometry.coordinates;
      expect(lon, `${feature.properties.name} lon in box`).toBeGreaterThanOrEqual(xmin);
      expect(lon, `${feature.properties.name} lon in box`).toBeLessThanOrEqual(xmax);
      expect(lat, `${feature.properties.name} lat in box`).toBeGreaterThanOrEqual(ymin);
      expect(lat, `${feature.properties.name} lat in box`).toBeLessThanOrEqual(ymax);
    }
  });

  it("pins the plan's confirmed landmarks with their classes", () => {
    // PLAN 4.4 pins Queen Victoria Market, State Library of Victoria and the
    // Royal Exhibition Building, "confirmed to carry the chosen tags". OSM
    // confirms all three carry them — but the State Library building
    // (way 22820458, OSM name "State Library Victoria") carries only
    // amenity=library, which is not one of the six classes; the attraction
    // OSM gives the library is its La Trobe Reading Room (node 9858417037,
    // tourism=attraction). Pinned accordingly; REQUEST in docs/progress/B.md.
    const byName = new Map(landmarks.features.map((f) => [f.properties.name, f.properties.class]));
    expect(byName.get("Queen Victoria Market")).toBe("market");
    expect(byName.get("Royal Exhibition Building")).toBe("attraction");
    expect(byName.get("La Trobe Reading Room")).toBe("attraction");
  });

  it("keeps every promoted headliner (they carry no wikidata in OSM, so the cap cannot cut them)", () => {
    const names = new Set(landmarks.features.map((f) => f.properties.name));
    for (const name of config.landmarks.promoteNames) {
      expect(names.has(name), `${name} must be present`).toBe(true);
    }
  });

  it("stays within the feature cap and above a floor of real data", () => {
    expect(landmarks.features.length).toBeLessThanOrEqual(config.landmarks.maxFeatures);
    expect(landmarks.features.length).toBeGreaterThanOrEqual(30);
  });

  it("has no same-name same-class pair closer than the dedup radius", () => {
    const mPerDegLat = 111132;
    const mPerDegLon = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
    const distanceM = (a, b) => Math.hypot((a[0] - b[0]) * mPerDegLon((a[1] + b[1]) / 2), (a[1] - b[1]) * mPerDegLat);
    const features = landmarks.features;
    for (let i = 0; i < features.length; i++) {
      for (let j = i + 1; j < features.length; j++) {
        const a = features[i];
        const b = features[j];
        if (a.properties.name !== b.properties.name || a.properties.class !== b.properties.class) continue;
        const d = distanceM(a.geometry.coordinates, b.geometry.coordinates);
        expect(d, `${a.properties.name} appears twice within ${config.landmarks.dedupRadiusM} m`).toBeGreaterThanOrEqual(config.landmarks.dedupRadiusM);
      }
    }
  });

  it("is a tiny file", () => {
    const bytes = statSync(path.join(DATA, "landmarks.geojson")).size;
    expect(bytes).toBeLessThan(100 * 1024);
  });
});

// ---------------------------------------------------------------------------
// Map-detail round (orchestrator/CONTRACTS-DETAIL.md §2–§4, gates of §12).
// The metropolitan gates read the published files; while the fixture is
// committed (detail.json.fixture === true) they check the fixture's own
// expectations instead (§13), so every lane's pull request stays green.
const detailMeta = readJson("public/data/detail.json");
const metropolitan = detailMeta.fixture === false;
const TILE_FILE = /[/\\]detail[/\\](\d+)[/\\](\d+)[/\\](\d+)\.pbf$/;
/** Extent-4096 tile point → [lng, lat] (the build's tileToLngLat). */
const tileToLngLat = (z, x, y, [px, py]) => {
  const n = 2 ** z;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / 4096)) / n))) * 180) / Math.PI;
  return [((x + px / 4096) / n) * 360 - 180, lat];
};
/** Great-circle distance in metres, enough for the 300 m rules. */
const distanceM = (a, b) => {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
};
/** Names normalize case, hyphen spacing and runs of spaces — the search index groups streets by it (§14). */
const normName = (s) => s.toLowerCase().replace(/\s*-\s*/g, "-").replace(/\s+/g, " ").trim();
/** A place named for a chain: the exact name, or the name followed by a qualifier ("Kmart Chadstone"). */
const namedAs = (place, name) => {
  const lower = place.name.toLowerCase();
  const chain = name.toLowerCase();
  return lower === chain || lower.startsWith(`${chain} `);
};

// One decoding pass over every detail tile keeps summaries only (the
// metropolitan set carries about two million features): violations, counts
// per layer, kind and zoom, the stations drawn at zoom 15 for the transit
// gate below, and the labelled street names for the search-index gate.
// A shopping brand is a configured chain of any of the three brand lists
// (CONTRACTS-DETAIL §2.8: discount chains, budget supermarkets, discount
// chemists — the Round 4 kinds carry their matched brand too).
const allowedBrands = [
  ...config.shopping.chains.map((c) => c.name),
  ...(config.shopping.budgetSupermarkets ?? []),
  ...(config.shopping.discountChemists ?? []),
];
const tilePass = (() => {
  const bad = { decode: [], layer: [], zoom14: [], property: [], value: [], kind: [], geometry: [], name: [], brand: [], empty: [], file: [] };
  const counts = {};
  const perZoom = {};
  const stations = new Map(); // "name@lng,lat" → { name, lng, lat }
  const streetNames = new Set(); // normalized names of the labelled street kinds (§14): freeway, arterial, street
  const bump = (table, key) => (table[key] = (table[key] ?? 0) + 1);
  const tileFiles = walk(path.join(DATA, "detail")).filter((file) => file.endsWith(".pbf"));
  for (const file of tileFiles) {
    const match = TILE_FILE.exec(file);
    if (!match) { bad.file.push(file); continue; }
    const [, zs, xs, ys] = match;
    const [z, x, y] = [zs, xs, ys].map(Number);
    const where = `${z}/${x}/${y}`;
    const buffer = readFileSync(file);
    let tile;
    try {
      tile = new VectorTile(new Pbf(buffer));
    } catch (error) {
      bad.decode.push(`${where}: ${error.message}`);
      continue;
    }
    let features = 0;
    for (const name of Object.keys(tile.layers)) {
      const layer = tile.layers[name];
      if (!DETAIL_LAYERS.includes(name)) { bad.layer.push(`${where}: ${name}`); continue; }
      if (z === 14 && !DETAIL_ZOOM14_LAYERS.includes(name)) { bad.zoom14.push(`${where}: ${name} at zoom 14`); continue; }
      const table = DETAIL_PROPERTIES[name];
      const allowed = [...table.required, ...table.optional];
      const kindKey = name === "landmarks" ? "class" : "kind";
      for (let i = 0; i < layer.length; i++) {
        features++;
        const feature = layer.feature(i);
        const properties = feature.properties;
        const id = `${where} ${name}#${i} ${properties.name ?? properties.class ?? properties.kind ?? ""}`.trim();
        if (feature.type !== DETAIL_GEOMETRY[name]) bad.geometry.push(`${id}: geometry type ${feature.type}`);
        for (const key of table.required) if (typeof properties[key] !== "string") bad.property.push(`${id}: missing ${key}`);
        for (const [key, value] of Object.entries(properties)) {
          if (!allowed.includes(key)) bad.property.push(`${id}: property ${key}`);
          if (typeof value !== "string" || value === "") bad.value.push(`${id}: ${key} = ${JSON.stringify(value)}`);
        }
        const kind = properties[kindKey];
        if (!DETAIL_KINDS[name].includes(kind)) bad.kind.push(`${id}: ${kindKey} ${kind}`);
        bump(counts, name);
        bump(counts, `${name}.${kind}`);
        bump(perZoom, `${z}:${name}`);
        bump(perZoom, `${z}:${name}.${kind}`);
        if ((name === "landmarks" || name === "shopping" || name === "services" || kind === "station") && (typeof properties.name !== "string" || properties.name.trim() === "")) bad.name.push(`${id}: no name`);
        if (name === "services" && "pinned" in properties && properties.pinned !== "true") bad.value.push(`${id}: pinned = ${properties.pinned}`);
        if (name === "roads" && ["freeway", "arterial", "street"].includes(kind) && typeof properties.name === "string") streetNames.add(normName(properties.name));
        if (name === "shopping" && "brand" in properties && !allowedBrands.includes(properties.brand)) bad.brand.push(`${id}: brand ${JSON.stringify(properties.brand)}`);
        if (name === "shopping" && "pinned" in properties && properties.pinned !== "true") bad.value.push(`${id}: pinned = ${properties.pinned}`);
        if (z === 14 && name === "stops" && kind !== "station") bad.zoom14.push(`${id}: stop at zoom 14`);
        if (z === 15 && name === "stops" && kind === "station" && typeof properties.name === "string") {
          const { x: px, y: py } = feature.loadGeometry()[0][0];
          const [lng, lat] = tileToLngLat(z, x, y, [px, py]);
          stations.set(`${properties.name}@${lng.toFixed(3)},${lat.toFixed(3)}`, { name: properties.name, lng, lat });
        }
      }
    }
    if (features === 0) bad.empty.push(where);
  }
  return { tileFiles, bad, counts, perZoom, stations: [...stations.values()], streetNames };
})();

describe("public/data/detail tiles (CONTRACTS-DETAIL §2)", () => {
  const { tileFiles, bad, counts, perZoom } = tilePass;

  it("is published for zooms 14 and 15 only, as {z}/{x}/{y}.pbf, and the metadata mirrors the config", () => {
    expect(bad.file, "only {z}/{x}/{y}.pbf files under public/data/detail").toEqual([]);
    expect(bad.decode, "every tile decodes").toEqual([]);
    expect(bad.empty, "a tile is written only when it carries a feature").toEqual([]);
    const zooms = [...new Set(tileFiles.map((file) => Number(TILE_FILE.exec(file)[1])))].sort();
    expect(zooms).toEqual(config.detail.tileZooms);
    expect(zooms).toEqual([14, 15]);
    expect(readdirSync(path.join(DATA, "detail")).filter((name) => !/^\d+$/.test(name))).toEqual([]);
    expect([detailMeta.minzoom, detailMeta.maxzoom]).toEqual([14, 15]);
    expect(detailMeta.layers).toEqual(DETAIL_LAYERS);
    expect(detailMeta.fixture).toBe(!metropolitan);
    expect(detailMeta.source).toEqual(config.sources.detail);
    if (metropolitan) {
      expect(detailMeta.bounds, "the published set covers the metropolitan bbox").toEqual(config.detail.bboxWgs84.map((v) => Number(v.toFixed(5))));
    } else {
      // the fixture bounds the tiles it wrote, so the browser never asks for tiles it lacks
      expect(detailMeta.bounds[0]).toBeLessThan(detailMeta.bounds[2]);
      expect(detailMeta.bounds[1]).toBeLessThan(detailMeta.bounds[3]);
    }
  });

  it("carries only the contract's layers, properties, kinds and geometry types, as non-empty strings", () => {
    expect(bad.layer).toEqual([]);
    expect(bad.property).toEqual([]);
    expect(bad.kind).toEqual([]);
    expect(bad.geometry).toEqual([]);
    expect(bad.value).toEqual([]);
  });

  it("names every landmark, shopping feature and station; a shopping brand is always a configured chain", () => {
    expect(bad.name.slice(0, 12), `${bad.name.length} features without a name`).toEqual([]);
    expect(bad.brand).toEqual([]);
  });

  it("zoom-14 tiles carry only the §2.1 layers: no shopping, services or facilities, and no stops but stations", () => {
    expect(bad.zoom14).toEqual([]);
  });

  it("detail.json tiles, bytes and largestTileBytes equal the files on disk", () => {
    const sizes = tileFiles.map((file) => statSync(file).size);
    expect(detailMeta.tiles).toBe(tileFiles.length);
    expect(detailMeta.bytes).toBe(sizes.reduce((sum, size) => sum + size, 0));
    expect(detailMeta.largestTileBytes).toBe(Math.max(...sizes));
    expect(detailMeta.largestTileBytes).toBeGreaterThan(0);
  });

  it("detail.json counts equal what the tiles carry (by layer, by kind, and per zoom)", () => {
    expect(detailMeta.counts).toEqual(counts);
    expect(detailMeta.perZoom).toEqual(perZoom);
    for (const layer of DETAIL_LAYERS) {
      const kinds = Object.entries(counts).filter(([key]) => key.startsWith(`${layer}.`)).reduce((sum, [, n]) => sum + n, 0);
      expect(kinds, `${layer}: the kind counts sum to the layer count`).toBe(counts[layer] ?? 0);
    }
    expect(counts["stops.station"] ?? 0).toBeGreaterThan(0);
  });

  it("fits the budgets of §12 (under 70 MB, no file over 1 MB, under 15,000 data files)", () => {
    const sizes = tileFiles.map((file) => statSync(file).size);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(70 * 1024 * 1024);
    for (const size of sizes) expect(size, "a detail tile under 1 MB").toBeLessThan(1024 * 1024);
    expect(walk(DATA).length, "public/data under 15,000 files").toBeLessThan(15_000);
  });
});

describe("public/data/transit line files (CONTRACTS-DETAIL §3)", () => {
  const meta = readJson("public/data/transit/transit.json");
  const [west, south, east, north] = meta.bounds;
  const transitDir = path.join(DATA, "transit");
  const modes = ["train", "tram", "bus"];
  const collections = Object.fromEntries(modes.map((mode) => [mode, readJson(`public/data/transit/${mode}-lines.geojson`)]));
  const RAIL_REPLACEMENT = /replacement|replace|rail bus|coach/i;

  it("lists at least 18 train lines, 24 tram routes and 500 bus routes", () => {
    expect(collections.train.features.length).toBeGreaterThanOrEqual(18);
    expect(collections.tram.features.length).toBeGreaterThanOrEqual(24);
    expect(collections.bus.features.length).toBeGreaterThanOrEqual(500);
  });

  it("keeps rail-replacement routes and ptv operators out of the train file", () => {
    const offenders = collections.train.features.filter((f) => RAIL_REPLACEMENT.test(f.properties.name) || f.properties.operator === "ptv");
    expect(offenders.map((f) => f.properties.name)).toEqual([]);
    expect(collections.train.features.every((f) => f.properties.operator === "metro" || f.properties.operator === "vline")).toBe(true);
  });

  it("gives every line the contract's shape (id, name, mode, operator, routes, MultiLineString)", () => {
    const problems = [];
    for (const mode of modes) {
      for (const f of collections[mode].features) {
        const p = f.properties;
        const id = `${mode} ${p?.id}`;
        if (!p || typeof p.id !== "string" || !p.id.startsWith(`${mode}-`)) problems.push(`${id}: id`);
        if (!p || typeof p.name !== "string" || p.name.trim() === "") problems.push(`${id}: name`);
        if (p?.mode !== mode) problems.push(`${id}: mode ${p?.mode}`);
        if (!["metro", "vline", "ptv"].includes(p?.operator)) problems.push(`${id}: operator ${p?.operator}`);
        if (mode !== "train" && p?.operator !== "ptv") problems.push(`${id}: operator ${p?.operator}`);
        if (!Array.isArray(p?.routes) || p.routes.length === 0 || p.routes.some((r) => typeof r !== "string")) problems.push(`${id}: routes`);
        if (f.geometry?.type !== "MultiLineString") problems.push(`${id}: geometry ${f.geometry?.type}`);
      }
    }
    expect(problems.slice(0, 12), `${problems.length} malformed lines`).toEqual([]);
  });

  it("keeps every coordinate inside transit.json.bounds", () => {
    const outside = [];
    for (const mode of modes) {
      for (const f of collections[mode].features) {
        for (const line of f.geometry.coordinates) {
          for (const [lng, lat] of line) {
            if (!(lng >= west && lng <= east && lat >= south && lat <= north)) { outside.push(`${f.properties.id}`); break; }
          }
          if (outside.at(-1) === f.properties.id) break;
        }
      }
    }
    expect(outside).toEqual([]);
    expect(meta.bounds).toEqual(config.transit.bboxWgs84);
  });

  it("transit.json files.*.bytes and features equal the files on disk, and the counts agree", () => {
    for (const mode of modes) {
      const file = path.join(transitDir, `${mode}-lines.geojson`);
      expect(meta.files[mode].path, `${mode} path`).toBe(`/data/transit/${mode}-lines.geojson`);
      expect(meta.files[mode].bytes, `${mode} bytes`).toBe(statSync(file).size);
      expect(meta.files[mode].features, `${mode} features`).toBe(collections[mode].features.length);
      expect(meta.lines[mode], `${mode} lines`).toBe(collections[mode].features.length);
      expect(statSync(file).size, `${mode} under 1 MB`).toBeLessThan(1024 * 1024);
    }
    const total = walk(transitDir).reduce((sum, file) => sum + statSync(file).size, 0);
    expect(total, "public/data/transit under 3 MB").toBeLessThan(3 * 1024 * 1024);
    expect(meta.source).toEqual(config.sources.gtfs);
    expect(meta.feedDate, "the GTFS release date is recorded").toMatch(/^\d{1,2} \w+ \d{4}$/);
  });

  it("draws about as many stations as the GTFS feed has (§3.3: within 10 %)", () => {
    // detail.json counts a station once per zoom it is drawn at
    const drawn = detailMeta.counts["stops.station"];
    const gtfs = meta.stops.train;
    if (metropolitan) {
      expect(Math.abs(drawn - gtfs) / gtfs, `${drawn} station features drawn against ${gtfs} GTFS train stations`).toBeLessThanOrEqual(0.1);
    } else {
      // the fixture's own expectation (§13): Southern Cross and Footscray are named stations
      const stations = tilePass.stations;
      expect(stations.some((s) => s.name.includes("Southern Cross") && distanceM([s.lng, s.lat], [144.9525, -37.8184]) <= 500), "Southern Cross Station").toBe(true);
      expect(stations.some((s) => s.name.startsWith("Footscray")), "Footscray station").toBe(true);
    }
  });
});

describe("public/data/shopping.json (CONTRACTS-DETAIL §4)", () => {
  const index = readJson("public/data/shopping.json");
  const places = index.places;
  const metro = readJson(config.detail.metroBoundary).features[0].geometry;
  const metroPolygons = metro.type === "Polygon" ? [metro] : metro.coordinates.map((p) => ({ type: "Polygon", coordinates: p }));

  it("has the contract's shape: id, kind, name, brand, lng, lat, pinned; ids unique", () => {
    const problems = [];
    places.forEach((place, i) => {
      const id = `places[${i}] ${place?.name}`;
      // an optional -2, -3… suffix keeps ids unique when two places share a name and a 3-decimal cell
      if (!place || !/^shop-[a-z_]+-.*-\d{3}\.\d{3}--\d{2}\.\d{3}(-\d+)?$/.test(place.id)) problems.push(`${id}: id ${place?.id}`);
      if (!DETAIL_KINDS.shopping.includes(place?.kind)) problems.push(`${id}: kind ${place?.kind}`);
      if (!place.id.startsWith(`shop-${place.kind}-`)) problems.push(`${id}: id/kind`);
      if (typeof place?.name !== "string" || place.name.trim() === "") problems.push(`${id}: name`);
      if (place?.brand !== null && typeof place.brand !== "string") problems.push(`${id}: brand`);
      // a brand is always a configured chain — discount chains, budget
      // supermarkets or discount chemists (CONTRACTS-DETAIL §2.8); a variety
      // store that is not a configured chain is a discount_chain without a
      // brand — see REQUEST in docs/progress/A-DETAIL.md
      if (place?.brand !== null && !allowedBrands.includes(place.brand)) problems.push(`${id}: brand ${place.brand}`);
      if (typeof place?.lng !== "number" || typeof place?.lat !== "number") problems.push(`${id}: coordinates`);
      if (typeof place?.pinned !== "boolean") problems.push(`${id}: pinned`);
    });
    expect(problems.slice(0, 12), `${problems.length} malformed places`).toEqual([]);
    expect(index.source).toEqual(config.sources.detail);
  });

  it("lists every pinned place within 300 m of its coordinates, flagged pinned", () => {
    const missing = config.shopping.pinned.filter((pin) => {
      const found = places.find((p) => p.pinned && p.name === pin.name && p.kind === pin.kind && distanceM([p.lng, p.lat], [pin.lng, pin.lat]) <= 300);
      return !found;
    });
    expect(missing.map((pin) => pin.name)).toEqual([]);
  });

  it("lists at least one place for every required name", () => {
    const missing = config.shopping.required.filter((name) => !places.some((p) => namedAs(p, name)));
    expect(missing).toEqual([]);
  });

  it(metropolitan ? "lists at least 1,800 places, every one inside the metropolis" : "matches the fixture's shopping features, every one inside the metropolis", () => {
    if (metropolitan) expect(places.length).toBeGreaterThanOrEqual(1800);
    else expect(places.length, "one entry per shopping feature of the fixture").toBe(detailMeta.counts.shopping);
    expect(places.length).toBeLessThanOrEqual(detailMeta.counts.shopping);
    const outside = places.filter((p) => !pointInPolygons([p.lng, p.lat], metroPolygons)).map((p) => `${p.name} ${p.lng},${p.lat}`);
    expect(outside).toEqual([]);
  });

  it("carries the Round 4 newcomer retail kinds at scale (CONTRACTS-DETAIL §12; metropolitan only)", () => {
    if (!metropolitan) return;
    // counted on the shopping index (unique places), not detail.json's raw
    // feature counts — a place on a tile edge is a feature twice
    const byKind = {};
    for (const p of places) byKind[p.kind] = (byKind[p.kind] ?? 0) + 1;
    // Gates from the measured 30 December 2026 build, each a floor under the
    // verified yield — not the recon's raw Overpass element counts, which
    // double-count a POI mapped as both node and way (the recon's own
    // caveat): the tile pipeline's 165 budget supermarkets are the true
    // unique count (every ALDI/Foodworks-named supermarket poi in the tiles
    // matches; ALDI's recon low end, 114, is exactly our 115).
    expect(byKind.cheap_eats ?? 0, "cheap eats (fast food, food courts)").toBeGreaterThan(2700);
    expect(byKind.budget_supermarket ?? 0, "budget supermarkets (ALDI, Foodworks)").toBeGreaterThan(150);
    expect(byKind.discount_chemist ?? 0, "discount chemists").toBeGreaterThan(190);
    expect(byKind.middle_east_grocer ?? 0, "Middle-Eastern grocers (reviewed matches)").toBeGreaterThan(35);
    expect(byKind.iranian_grocer ?? 0, "Iranian grocers (pipeline; the curated list lands with the curation PR)").toBeGreaterThan(0);
    expect(byKind.printing ?? 0, "printing and copy shops").toBeGreaterThan(100);
    expect(byKind.bicycle_shop ?? 0, "bicycle shops").toBeGreaterThan(150);
    expect(byKind.op_shop ?? 0, "op shops incl. the chain-list recoveries").toBeGreaterThan(250);
  });
});

describe("public/data/services.json (CONTRACTS-DETAIL §4, Round 4)", () => {
  const index = readJson("public/data/services.json");
  const places = index.places;
  const metroGeometry = readJson(config.detail.metroBoundary).features[0].geometry;
  const metroPolygons = metroGeometry.type === "Polygon" ? [metroGeometry] : metroGeometry.coordinates.map((p) => ({ type: "Polygon", coordinates: p }));

  it("has the contract's shape: id, kind, name, lng, lat, pinned; ids unique", () => {
    const problems = [];
    const ids = new Set();
    places.forEach((place, i) => {
      const id = `places[${i}] ${place?.name}`;
      if (!place || !/^svc-[a-z_]+-.*-\d{3}\.\d{3}--\d{2}\.\d{3}(-\d+)?$/.test(place.id)) problems.push(`${id}: id ${place?.id}`);
      if (!DETAIL_KINDS.services.includes(place?.kind)) problems.push(`${id}: kind ${place?.kind}`);
      if (!place.id.startsWith(`svc-${place.kind}-`)) problems.push(`${id}: id/kind`);
      if (typeof place?.name !== "string" || place.name.trim() === "") problems.push(`${id}: name`);
      if (typeof place?.lng !== "number" || typeof place?.lat !== "number") problems.push(`${id}: coordinates`);
      if (typeof place?.pinned !== "boolean") problems.push(`${id}: pinned`);
      if (ids.has(place?.id)) problems.push(`${id}: duplicate id`);
      ids.add(place?.id);
    });
    expect(problems.slice(0, 12), `${problems.length} malformed places`).toEqual([]);
    expect(index.source).toEqual(config.sources.detail);
  });

  it("lists every pinned service within 300 m of its coordinates, flagged pinned", () => {
    const missing = (config.services?.pinned ?? []).filter((pin) => {
      const found = places.find((p) => p.pinned && p.name === pin.name && p.kind === pin.kind && distanceM([p.lng, p.lat], [pin.lng, pin.lat]) <= 300);
      return !found;
    });
    expect(missing.map((pin) => pin.name)).toEqual([]);
  });

  it("carries the Round 4 service and facility kinds at scale (CONTRACTS-DETAIL §12; metropolitan only)", () => {
    if (!metropolitan) return;
    const byKind = {};
    for (const p of places) byKind[p.kind] = (byKind[p.kind] ?? 0) + 1;
    const c = detailMeta.counts;
    // services from the recon's live scan (30 December 2026), floors under
    // the measured yields; facilities from the tiles (nameless, so the tile
    // feature counts are the only measure)
    expect(byKind.medical_centre ?? 0, "medical centres (clinics, doctors)").toBeGreaterThan(800);
    expect(byKind.bank ?? 0, "banks").toBeGreaterThan(350);
    expect(byKind.community_centre ?? 0, "community centres").toBeGreaterThan(400);
    expect(byKind.budget_gym ?? 0, "budget gyms").toBeGreaterThan(100);
    expect(byKind.aquatic_centre ?? 0, "aquatic centres").toBeGreaterThan(80);
    expect(c["facilities.bbq"] ?? 0, "free public BBQs").toBeGreaterThan(700);
    expect(c["facilities.outdoor_gym"] ?? 0, "outdoor gyms").toBeGreaterThan(150);
    expect(c["facilities.bicycle_repair"] ?? 0, "bicycle repair stands").toBeGreaterThan(140);
    expect(c["facilities.picnic_site"] ?? 0, "picnic sites").toBeGreaterThan(300);
    expect(c["parks.beach"] ?? 0, "beach polygons").toBeGreaterThan(50);
  });

  it("keeps every service inside the metropolis", () => {
    const outside = places.filter((p) => !pointInPolygons([p.lng, p.lat], metroPolygons)).map((p) => `${p.name} ${p.lng},${p.lat}`);
    expect(outside).toEqual([]);
  });
});

describe("public/data/search-index.json (CONTRACTS-DETAIL §14)", () => {
  const index = readJson("public/data/search-index.json");
  const kinds = index.kinds;
  const entries = index.entries;
  const streetKinds = new Set(["freeway", "arterial", "street"]);
  const shoppingKinds = new Set(["supermarket", "discount_chain", "market", "op_shop", "chemist", "fruit_veg", "cheap_eats", "budget_supermarket", "discount_chemist", "middle_east_grocer", "iranian_grocer", "printing", "bicycle_shop"]);
  const serviceKinds = new Set(["medical_centre", "bank", "community_centre", "budget_gym", "aquatic_centre", "government_service"]);
  const landmarkKinds = new Set(["hospital", "library", "stadium", "museum", "zoo", "monument", "attraction", "university", "arts_centre", "gallery"]);
  const waterKinds = new Set(["river", "canal", "basin", "water"]);
  const countByKind = {};
  for (const [, kindIndex] of entries) countByKind[kinds[kindIndex]] = (countByKind[kinds[kindIndex]] ?? 0) + 1;
  const countOf = (set) => [...set].reduce((sum, kind) => sum + (countByKind[kind] ?? 0), 0);

  // Anchors sit inside the detail bbox plus one fringe tile (the tile grid that
  // covers the bbox reaches that far beyond its edge), or inside the
  // metropolitan coverage, where the Vicmap parks reach beyond the bbox into
  // the Yarra Ranges and Cardinia.
  const coverage = readJson(config.detail.metroBoundary).features[0].geometry;
  let coverageWest = Infinity;
  let coverageSouth = Infinity;
  let coverageEast = -Infinity;
  let coverageNorth = -Infinity;
  const coverageWalk = (coords) => {
    for (const c of coords) {
      if (Array.isArray(c[0])) coverageWalk(c);
      else {
        if (c[0] < coverageWest) coverageWest = c[0];
        if (c[0] > coverageEast) coverageEast = c[0];
        if (c[1] < coverageSouth) coverageSouth = c[1];
        if (c[1] > coverageNorth) coverageNorth = c[1];
      }
    }
  };
  coverageWalk(coverage.coordinates);
  const [detailWest, detailSouth, detailEast, detailNorth] = config.detail.bboxWgs84;
  const FRINGE = 0.03; // one zoom-14 tile
  const west = Math.min(coverageWest, detailWest - FRINGE);
  const south = Math.min(coverageSouth, detailSouth - FRINGE);
  const east = Math.max(coverageEast, detailEast + FRINGE);
  const north = Math.max(coverageNorth, detailNorth + FRINGE);

  it("has the contract's shape: v2, a source block, kinds, near and street names, and entries with an optional streetIndex and brand", () => {
    expect(index.v).toBe(2);
    expect(index.source.id).toBe("urbanica-search-index");
    expect(index.source.derivedFrom).toEqual(["public/data/detail", "public/data/parks.geojson", "public/data/water.geojson", "public/data/suburbs.geojson"]);
    expect(typeof index.source.title).toBe("string");
    expect(typeof index.source.licence).toBe("string");
    expect(Array.isArray(index.streets) && index.streets.every((s) => typeof s === "string" && s.trim() !== "")).toBe(true);
    expect(new Set(index.streets).size, "street names are distinct").toBe(index.streets.length);
    const problems = [];
    entries.forEach((entry, i) => {
      const id = `entries[${i}] ${entry?.[0]}`;
      if (!Array.isArray(entry) || (entry.length !== 5 && entry.length !== 6 && entry.length !== 7)) {
        problems.push(`${id}: ${entry?.length} fields`);
        return;
      }
      const [name, kindIndex, lng, lat, nearIndex, streetIndex, brand] = entry;
      if (typeof name !== "string" || name.trim() === "") problems.push(`${id}: name`);
      if (!Number.isInteger(kindIndex) || kindIndex < 0 || kindIndex >= kinds.length) problems.push(`${id}: kindIndex ${kindIndex}`);
      if (typeof lng !== "number" || typeof lat !== "number") problems.push(`${id}: coordinates`);
      else {
        if (Math.abs(lng * 10000 - Math.round(lng * 10000)) > 1e-6 || Math.abs(lat * 10000 - Math.round(lat * 10000)) > 1e-6) problems.push(`${id}: more than 4 decimals`);
        if (lng < west || lng > east || lat < south || lat > north) problems.push(`${id}: ${lng},${lat} outside the detail reach`);
      }
      if (!Number.isInteger(nearIndex) || nearIndex < -1 || nearIndex >= index.near.length) problems.push(`${id}: nearIndex ${nearIndex}`);
      const isStreet = streetKinds.has(kinds[kindIndex]);
      if (isStreet && entry.length !== 5) problems.push(`${id}: street entry carries place fields`);
      if (!isStreet) {
        if (!Number.isInteger(streetIndex) || streetIndex < -1 || streetIndex >= index.streets.length) problems.push(`${id}: streetIndex ${streetIndex}`);
        if (entry.length === 7) {
          if (typeof brand !== "string" || brand.trim() === "") problems.push(`${id}: brand`);
          if (!shoppingKinds.has(kinds[kindIndex])) problems.push(`${id}: brand on a ${kinds[kindIndex]}`);
        }
      }
    });
    expect(problems.slice(0, 12), `${problems.length} malformed entries`).toEqual([]);
    expect(entries.length).toBeGreaterThan(0);
  });

  it("is sorted by kind index, then name", () => {
    for (let i = 1; i < entries.length; i++) {
      const [nameA, kindA] = entries[i - 1];
      const [nameB, kindB] = entries[i];
      expect(kindA < kindB || (kindA === kindB && nameA.localeCompare(nameB) <= 0), `${JSON.stringify(entries[i - 1])} before ${JSON.stringify(entries[i])}`).toBe(true);
    }
  });

  it("lists the contract's kinds exactly — 40, or 41 with bus stops — and none missing by default", () => {
    const base = ["freeway", "arterial", "street", "station", "tram_stop", "taxi_rank", "supermarket", "discount_chain", "market", "op_shop", "chemist", "fruit_veg", "cheap_eats", "budget_supermarket", "discount_chemist", "middle_east_grocer", "iranian_grocer", "printing", "bicycle_shop", "medical_centre", "bank", "community_centre", "budget_gym", "aquatic_centre", "government_service", "hospital", "library", "stadium", "museum", "zoo", "monument", "attraction", "university", "arts_centre", "gallery", "park", "river", "canal", "basin", "water"];
    expect(kinds, "kinds in the contract's order").toEqual(config.search.includeBusStops ? [...base.slice(0, 6), "bus_stop", ...base.slice(6)] : base);
    if (config.search.includeBusStops) expect(countByKind.bus_stop ?? 0).toBeGreaterThan(0);
    else expect(countByKind.bus_stop ?? 0, "no bus stops by default").toBe(0);
    // government_service entries land with the curation PR (the tiles carry
    // no office POIs at all — CONTRACTS-DETAIL §2.8); until then the kind is
    // listed but carries no entries
    const pendingData = new Set(["government_service"]);
    if (metropolitan) for (const kind of kinds) if (!pendingData.has(kind)) expect(countByKind[kind] ?? 0, `kind ${kind} used`).toBeGreaterThan(0);
  });

  it("keeps nearIndex a real locality: every near name is a suburb, none repeated", () => {
    const suburbNames = new Set(readJson("public/data/suburbs.geojson").features.map((f) => f.properties.name));
    expect(new Set(index.near).size).toBe(index.near.length);
    for (const name of index.near) expect(suburbNames.has(name), `near "${name}" is a suburb`).toBe(true);
  });

  it("indexes every labelled street name the tiles carry, once per name, and every water name once", () => {
    // streets: one entry per normalized name across the three labelled kinds (a
    // name may change kind along its length — the most common kind wins)
    const streetNames = entries.filter(([, kindIndex]) => streetKinds.has(kinds[kindIndex])).map(([name]) => normName(name));
    expect(new Set(streetNames).size, "streets are deduplicated by name globally").toBe(streetNames.length);
    const indexed = new Set(streetNames);
    const missing = [...tilePass.streetNames].filter((name) => !indexed.has(name));
    expect(missing.slice(0, 12), `${missing.length} labelled street names missing from the index`).toEqual([]);
    // water: the tile water keeps one entry per name and water.geojson fills
    // only the names the tiles lack
    const waterNames = entries.filter(([, kindIndex]) => waterKinds.has(kinds[kindIndex])).map(([name]) => normName(name));
    expect(new Set(waterNames).size, "water names deduplicated").toBe(waterNames.length);
  });

  it(metropolitan ? "indexes the metropolitan set: every class at scale (§14)" : "carries whatever the fixture tiles yield", () => {
    if (!metropolitan) return; // structural gates above already cover the fixture
    // The counts sit below the raw tile feature counts of detail.json because
    // the 3-decimal cell dedup collapses a feature drawn at zooms 14 and 15
    // into one entry (246 stations, 1,120 landmarks, 2,456 shopping places on
    // 30 December 2026).
    expect(entries.length, "total entries").toBeGreaterThanOrEqual(55_000);
    expect(countOf(streetKinds), "streets").toBeGreaterThanOrEqual(45_000);
    expect(countByKind.station ?? 0, "stations").toBeGreaterThanOrEqual(240);
    expect(countByKind.tram_stop ?? 0, "tram stops").toBeGreaterThanOrEqual(1_100);
    expect(countByKind.taxi_rank ?? 0, "taxi ranks").toBeGreaterThan(0);
    expect(countOf(shoppingKinds), "shopping places").toBeGreaterThanOrEqual(2_400);
    expect(countOf(serviceKinds), "service places").toBeGreaterThanOrEqual(1_900);
    expect(countOf(landmarkKinds), "landmarks").toBeGreaterThanOrEqual(1_100);
    expect(countByKind.park ?? 0, "parks").toBeGreaterThanOrEqual(2_000);
    expect(countOf(waterKinds), "water (rivers, canals, basins, bays and lakes)").toBeGreaterThanOrEqual(700);
    expect(index.near.length, "near suburbs").toBeGreaterThanOrEqual(450);
    expect(index.streets.length, "street names for place addresses").toBeGreaterThanOrEqual(3_000);
    expect(entries.filter((entry) => entry.length > 5 && entry[5] >= 0).length, "places with a street within 500 m").toBeGreaterThanOrEqual(5_000);
  });

  it("pins the anchors the owner named: Collins Street in the CBD, Port Phillip Bay once, Flinders Street station, five Costcos", () => {
    if (!metropolitan) return;
    const collins = entries.find(([name, kindIndex]) => name === "Collins Street" && streetKinds.has(kinds[kindIndex]));
    expect(collins, "Collins Street indexed").toBeDefined();
    expect(collins[2], "Collins Street in the CBD box").toBeGreaterThanOrEqual(144.93);
    expect(collins[2]).toBeLessThanOrEqual(144.98);
    expect(collins[3]).toBeGreaterThanOrEqual(-37.83);
    expect(collins[3]).toBeLessThanOrEqual(-37.8);
    const bays = entries.filter(([name, kindIndex]) => normName(name) === "port phillip bay" && kinds[kindIndex] === "water");
    expect(bays, "Port Phillip Bay exactly once").toHaveLength(1);
    const flinders = entries.find(([name, kindIndex]) => name === "Flinders Street" && kinds[kindIndex] === "station");
    expect(flinders, "Flinders Street station indexed").toBeDefined();
    expect(Math.abs(flinders[2] - 144.9665), "Flinders Street station longitude").toBeLessThanOrEqual(0.001);
    expect(Math.abs(flinders[3] + 37.8184), "Flinders Street station latitude").toBeLessThanOrEqual(0.001);
    expect(index.streets[flinders[5]], "Flinders Street station's address street").toBe("Flinders Street");
    const costcos = entries.filter(([name, kindIndex]) => kinds[kindIndex] === "discount_chain" && name.toLowerCase().startsWith("costco"));
    expect(costcos.length, "at least five Costco entries").toBeGreaterThanOrEqual(5);
    expect(new Set(costcos.map(([, , lng, lat]) => `${lng},${lat}`)).size, "the Costcos sit at distinct coordinates").toBeGreaterThanOrEqual(5);
    expect(costcos.filter((entry) => entry.length > 5 && entry[5] >= 0).length, "Costcos with an address street").toBeGreaterThanOrEqual(3);
  });
});
