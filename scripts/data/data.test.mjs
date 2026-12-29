// Data pipeline tests (Agent B lane, scripts/data/). Complements
// tests/data.test.ts (Agent A): that file gates the shipped files as product
// content (SuburbProps contract, tile decoding, metadata count, 25 MiB per
// file); this one gates what the build owns — the configuration and the
// serving invariants the product gates cannot see (a skipped street tile
// never shows up in a decode test, but it would break the deployed site).
// Runs with `npm test` (vitest; no network, no build).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseOsmXml } from "./lib/shared.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DATA = path.join(ROOT, "public", "data");
const readJson = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
const config = readJson("config/city.json");
const schema = readJson("config/city.schema.json");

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
    const noStreets = structuredClone(config);
    delete noStreets.streets;
    expect(validate(schema, noStreets).some((e) => e.includes('missing required property "streets"'))).toBe(true);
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
    for (const [label, bbox] of [["water", config.water.bboxWgs84], ["parks", config.parks.bboxWgs84], ["streets", config.streets.bboxWgs84], ["stations", config.stations.bboxWgs84], ["landmarks", config.landmarks.bboxWgs84]]) {
      const [xmin, ymin, xmax, ymax] = bbox;
      expect(xmin, `${label} bbox xmin < xmax`).toBeLessThan(xmax);
      expect(ymin, `${label} bbox ymin < ymax`).toBeLessThan(ymax);
    }
    const [zmin, zmax] = config.streets.tileZooms;
    expect(zmin).toBeLessThanOrEqual(zmax);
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

  it("sits inside the streets box (the CBD and Southbank detail area)", () => {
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

  it("sits inside the same box as the street tiles (the CBD and Southbank detail area)", () => {
    expect(config.landmarks.bboxWgs84).toEqual(config.streets.bboxWgs84);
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

describe("public/data/streets tiles (serving)", () => {
  const meta = readJson("public/data/streets/metadata.json");
  const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
  const latToY = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
  };

  it("metadata matches the config", () => {
    expect(meta.layer).toBe(config.streets.sourceLayer);
    expect(meta.bounds).toEqual(config.streets.bboxWgs84);
    expect([meta.minzoom, meta.maxzoom]).toEqual(config.streets.tileZooms);
  });

  it("serves every tile within bounds × zooms (no SPA-fallback HTML for a real tile)", () => {
    // tests/data.test.ts decodes the tiles that exist and counts them against
    // metadata; it cannot see a tile the builder skipped. A client asks for
    // every tile in bounds × zooms, and on the deployed site a missing .pbf
    // gets the SPA fallback's 200 HTML, which MapLibre cannot parse.
    const [xmin, ymin, xmax, ymax] = meta.bounds;
    let checked = 0;
    for (let z = meta.minzoom; z <= meta.maxzoom; z++) {
      const x0 = Math.floor(lonToX(xmin, z));
      const x1 = Math.ceil(lonToX(xmax, z)) - 1;
      const y0 = Math.floor(latToY(ymax, z));
      const y1 = Math.ceil(latToY(ymin, z)) - 1;
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          const file = path.join(DATA, "streets", String(z), String(x), `${y}.pbf`);
          expect(existsSync(file), `${z}/${x}/${y}.pbf must exist`).toBe(true);
          const raw = readFileSync(file);
          expect(raw.length, `${z}/${x}/${y}.pbf must not be empty`).toBeGreaterThan(0);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("metadata byte count matches the tiles on disk", () => {
    let bytes = 0;
    for (let z = meta.minzoom; z <= meta.maxzoom; z++) {
      for (const x of readdirSync(path.join(DATA, "streets", String(z)))) {
        for (const y of readdirSync(path.join(DATA, "streets", String(z), x))) {
          if (y.endsWith(".pbf")) bytes += statSync(path.join(DATA, "streets", String(z), x, y)).size;
        }
      }
    }
    expect(meta.bytes).toBe(bytes);
  });
});
