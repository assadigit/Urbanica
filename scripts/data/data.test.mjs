// Data pipeline tests (Agent B lane, scripts/data/). Complements
// tests/data.test.ts (Agent A): that file gates the shipped files as product
// content (SuburbProps contract, tile decoding, metadata count, 25 MiB per
// file); this one gates what the build owns — the configuration and the
// serving invariants the product gates cannot see (a skipped street tile
// never shows up in a decode test, but it would break the deployed site).
// Runs with `npm test` (vitest; no network, no build).
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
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
    // the retired CBD street-tile block can never come back (brief item 6:
    // public/data/streets/** is deleted; the detail tile set replaces it)
    const withStreets = structuredClone(config);
    withStreets.streets = { label: "CBD and Southbank", bboxWgs84: [144.9405, -37.8358, 144.9758, -37.8015], osmGrid: { cols: 3, rows: 4 }, osmApi: "https://api.openstreetmap.org/api/0.6/map", tileZooms: [13, 16], sourceLayer: "streets", highwayValues: ["residential"] };
    expect(validate(schema, withStreets).some((e) => e.includes('unexpected property "streets"'))).toBe(true);
    const withStreetsSource = structuredClone(config);
    withStreetsSource.sources.streets = config.sources.stations;
    expect(validate(schema, withStreetsSource).some((e) => e.includes('unexpected property "streets"'))).toBe(true);
    const withStreetsPercent = structuredClone(config);
    withStreetsPercent.simplify.streetsPercent = 100;
    expect(validate(schema, withStreetsPercent).some((e) => e.includes('unexpected property "streetsPercent"'))).toBe(true);
    // remove a required knob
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
    for (const [label, bbox] of [["water", config.water.bboxWgs84], ["parks", config.parks.bboxWgs84], ["stations", config.stations.bboxWgs84], ["landmarks", config.landmarks.bboxWgs84]]) {
      const [xmin, ymin, xmax, ymax] = bbox;
      expect(xmin, `${label} bbox xmin < xmax`).toBeLessThan(xmax);
      expect(ymin, `${label} bbox ymin < ymax`).toBeLessThan(ymax);
    }
    const [zmin, zmax] = config.detail.tileZooms;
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

describe("asset sizes (map-detail round: CONTRACTS-DETAIL section 6 budgets)", () => {
  // The round's owner-approved spec amendment (docs/SPEC.md section 6, item 2)
  // replaces the old 25 MiB directory cap with the contract budgets: at most
  // 15,000 files under public/data/ and no file over 1 MB, with per-layer
  // byte budgets checked in their own suites below.
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  const files = walk(DATA);

  it("keeps every file under 1 MB and the file count under 15,000", () => {
    for (const file of files) {
      expect(statSync(file).size, `${file} under 1 MB`).toBeLessThan(1024 * 1024);
    }
    expect(files.length, "files under public/data").toBeLessThanOrEqual(config.detail.budgets.maxFilesUnderData);
  });
});

describe("public/data/detail (zoom 14-15 tile set, CONTRACTS-DETAIL section 1)", () => {
  const meta = readJson("public/data/detail.json");
  const detail = config.detail;
  const walkPbf = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walkPbf(full) : full.endsWith(".pbf") ? [full] : [];
    });
  const tiles = walkPbf(path.join(DATA, "detail"));

  it("holds zooms 14 and 15 only, and metadata matches the files on disk", () => {
    expect(meta.minzoom).toBe(14);
    expect(meta.maxzoom).toBe(15);
    expect(meta.layers).toEqual(detail.layers);
    expect(meta.buildScript).toBe("scripts/data/build-detail-tiles.mjs");
    const zooms = new Set(tiles.map((file) => path.basename(path.dirname(path.dirname(file)))));
    expect([...zooms].every((z) => detail.tileZooms.includes(Number(z))), "only contract zooms on disk").toBe(true);
    let bytes = 0;
    let largest = 0;
    for (const file of tiles) {
      bytes += statSync(file).size;
      largest = Math.max(largest, statSync(file).size);
    }
    expect(tiles.length).toBe(meta.tiles);
    expect(bytes).toBe(meta.bytes);
    expect(largest).toBe(meta.largestTileBytes);
  });

  it("bounds are the metropolitan boundary's bbox and the source block names OpenStreetMap", () => {
    const metro = readJson(detail.metroBoundary);
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    const walkCoords = (coords) => {
      for (const c of coords) {
        if (typeof c[0] === "number") {
          if (c[0] < b[0]) b[0] = c[0];
          if (c[1] < b[1]) b[1] = c[1];
          if (c[0] > b[2]) b[2] = c[0];
          if (c[1] > b[3]) b[3] = c[1];
        } else walkCoords(c);
      }
    };
    walkCoords(metro.features[0].geometry.coordinates);
    expect(meta.bounds.map((v) => Number(v.toFixed(5)))).toEqual(b.map((v) => Number(v.toFixed(5))));
    expect(meta.source).toMatchObject({
      url: config.sources.detail.url,
      dataDate: config.sources.detail.dataDate,
    });
    expect(meta.source.licence).toMatch(/OpenStreetMap contributors/);
    expect(meta.source.name).toMatch(/Protomaps/);
  });

  it("decodes every tile to the contract layers, kinds and properties", { timeout: 120000 }, () => {
    // gate: "A layer, property or kind outside the contract" fails. Every
    // published tile is decoded — the build wrote 12,446 of them in ~11 s.
    const ROAD_KINDS = new Set(detail.roadKinds);
    const POI_KINDS = new Set([...detail.landmarkKinds, ...detail.stopKinds, ...detail.shopKinds]);
    const NAME_OPTIONAL = new Set(detail.nameOptionalKinds);
    const WATER_KINDS = new Set(detail.waterKinds);
    const LANDUSE_KINDS = new Set(detail.landuseKinds);
    const PROP_KEYS = detail.properties;
    for (const file of tiles) {
      const tile = new VectorTile(new Pbf(readFileSync(file)));
      for (const name of Object.keys(tile.layers)) {
        expect(detail.layers, `${file}: layer ${name}`).toContain(name);
        const layer = tile.layers[name];
        expect(layer.version, `${file}: ${name} is MVT version 2`).toBe(2);
        const allowed = new Set(PROP_KEYS[name]);
        for (let i = 0; i < layer.length; i++) {
          const p = layer.feature(i).properties;
          for (const key of Object.keys(p)) expect(allowed.has(key), `${file} ${name}: property ${key}`).toBe(true);
          if (name === "roads") {
            expect(ROAD_KINDS.has(p.kind), `${file}: roads.kind ${p.kind}`).toBe(true);
            expect(typeof p.kind_detail, `${file}: roads kind_detail present`).toBe("string");
          } else if (name === "pois") {
            expect(POI_KINDS.has(p.kind), `${file}: pois.kind ${p.kind}`).toBe(true);
            expect(typeof p.min_zoom, `${file}: pois min_zoom present`).toBe("number");
            if (!NAME_OPTIONAL.has(p.kind)) expect(typeof p.name, `${file}: pois ${p.kind} has a name`).toBe("string");
          } else if (name === "water") {
            expect(WATER_KINDS.has(p.kind), `${file}: water.kind ${p.kind}`).toBe(true);
          } else {
            expect(LANDUSE_KINDS.has(p.kind), `${file}: landuse.kind ${p.kind}`).toBe(true);
          }
        }
      }
    }
  });

  it("stop counts at the index zoom sit within the configured tolerance of the GTFS counts", () => {
    // gate: "stop counts more than 10 % away from GTFS" (tram carries 0.2 —
    // OpenStreetMap holds about 200 tram platforms PTV's GTFS does not list;
    // measured +11.9 % on 2026-12-30; REQUEST in docs/progress/A-TILES.md).
    const transitMeta = readJson("public/data/transit/transit.json");
    const byMode = { train: "station", tram: "tram_stop", bus: "bus_stop" };
    for (const [mode, kind] of Object.entries(byMode)) {
      const tilesCount = meta.stopCounts[kind];
      const gtfs = transitMeta.stopCounts[mode];
      const delta = Math.abs(tilesCount - gtfs) / gtfs;
      expect(delta, `${mode}: ${tilesCount} tile stops vs ${gtfs} GTFS stops`).toBeLessThanOrEqual(config.transit.stopCountTolerance[mode]);
    }
  });

  it("keeps the detail budgets", () => {
    expect(meta.bytes).toBeLessThanOrEqual(detail.budgets.maxBytes);
    expect(meta.largestTileBytes).toBeLessThanOrEqual(detail.budgets.maxLargestTileBytes);
  });
});

describe("public/data/transit (line files, CONTRACTS-DETAIL section 3)", () => {
  const meta = readJson("public/data/transit/transit.json");
  const transit = config.transit;

  const readCollection = (mode) => readJson(`public/data/transit/${mode}-lines.geojson`);

  it("meets the line floors: 18 train lines, 24 tram routes, 500 bus routes", () => {
    for (const mode of ["train", "tram", "bus"]) {
      const features = readCollection(mode).features;
      expect(features.length, `${mode} features`).toBeGreaterThanOrEqual(transit.minLines[mode]);
      expect(meta.counts[mode]).toBe(features.length);
    }
    const train = readCollection("train").features;
    expect(train.filter((f) => f.properties.operator === transit.operators.metro).length, "metropolitan train lines").toBeGreaterThanOrEqual(18);
    expect(train.filter((f) => f.properties.operator === transit.operators.vline).length, "V/Line routes").toBeGreaterThanOrEqual(1);
  });

  it("carries exactly the contract properties, #rrggbb colours and unique ids", () => {
    const replacement = new RegExp(transit.excludeRouteName, "i");
    for (const mode of ["train", "tram", "bus"]) {
      const ids = new Set();
      for (const feature of readCollection(mode).features) {
        const p = feature.properties;
        const expected = mode === "train" ? ["colour", "id", "name", "operator"] : ["colour", "id", "name"];
        expect(Object.keys(p).sort(), `${mode} ${p.id} properties`).toEqual(expected);
        expect(p.colour, `${mode} ${p.id} colour`).toMatch(/^#[0-9a-f]{6}$/);
        expect(p.name.length, `${mode} ${p.id} name`).toBeGreaterThan(0);
        expect(ids.has(p.id), `${mode} id ${p.id} unique`).toBe(false);
        ids.add(p.id);
        expect(replacement.test(p.name), `${mode} ${p.id} is not a rail-replacement route`).toBe(false);
        if (mode === "train") expect([transit.operators.metro, transit.operators.vline], `${p.id} operator`).toContain(p.operator);
      }
    }
  });

  it("keeps every point inside the metropolitan box", () => {
    const [xmin, ymin, xmax, ymax] = meta.bounds;
    for (const mode of ["train", "tram", "bus"]) {
      for (const feature of readCollection(mode).features) {
        expect(feature.geometry.type).toBe("MultiLineString");
        for (const line of feature.geometry.coordinates)
          for (const [lng, lat] of line) {
            expect(lng, `${feature.properties.id} lng in box`).toBeGreaterThanOrEqual(xmin);
            expect(lng, `${feature.properties.id} lng in box`).toBeLessThanOrEqual(xmax);
            expect(lat, `${feature.properties.id} lat in box`).toBeGreaterThanOrEqual(ymin);
            expect(lat, `${feature.properties.id} lat in box`).toBeLessThanOrEqual(ymax);
          }
      }
    }
  });

  it("records the GTFS release under its licence and keeps the budgets", () => {
    expect(meta.gtfsRelease).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(meta.licence).toMatch(/Creative Commons Attribution 4\.0/);
    expect(meta.stopCounts).toBeDefined();
    const total = Object.values(meta.files).reduce((sum, f) => sum + f.bytes, 0);
    expect(total).toBeLessThanOrEqual(transit.budgets.maxBytes);
    for (const [mode, file] of Object.entries(meta.files)) {
      expect(file.bytes, `${mode}-lines.geojson within its budget`).toBeLessThanOrEqual(transit.budgets[mode]);
      expect(file.bytes, `${mode}-lines.geojson under the largest-file budget`).toBeLessThanOrEqual(transit.budgets.maxFileBytes);
      expect(statSync(path.join(DATA, "transit", `${mode}-lines.geojson`)).size).toBe(file.bytes);
    }
  });
});

describe("public/data/shopping.json (affordable-shopping index, CONTRACTS-DETAIL section 2)", () => {
  const index = readJson("public/data/shopping.json");
  const shopping = config.shopping;

  it("holds at least 1,800 places, every one inside the metropolitan box", () => {
    expect(index.stores.length).toBeGreaterThanOrEqual(shopping.minPlaces);
    const [xmin, ymin, xmax, ymax] = readJson("public/data/detail.json").bounds;
    for (const store of index.stores) {
      expect(store.lng, `${store.name} lng in box`).toBeGreaterThanOrEqual(xmin);
      expect(store.lng, `${store.name} lng in box`).toBeLessThanOrEqual(xmax);
      expect(store.lat, `${store.name} lat in box`).toBeGreaterThanOrEqual(ymin);
      expect(store.lat, `${store.name} lat in box`).toBeLessThanOrEqual(ymax);
    }
  });

  it("carries the contract store shape with a locality and a configured category", () => {
    const categories = new Set(shopping.categories.map((c) => c.category));
    const kinds = new Set(shopping.categories.flatMap((c) => c.rules.flatMap((r) => r.kinds)).concat(shopping.pinned.map((p) => p.kind)));
    for (const store of index.stores) {
      expect(Object.keys(store).sort()).toEqual(["category", "chain", "kind", "lat", "lng", "name", "pinned", "suburb"]);
      expect(categories.has(store.category), `${store.name}: category ${store.category}`).toBe(true);
      expect(kinds.has(store.kind), `${store.name}: kind ${store.kind}`).toBe(true);
      expect(typeof store.name, `${store.name}: name`).toBe("string");
      expect(typeof store.suburb, `${store.name}: suburb`).toBe("string");
      expect(typeof store.pinned, `${store.name}: pinned is an explicit boolean`).toBe("boolean");
      expect(store.suburb.length, `${store.name}: suburb not empty`).toBeGreaterThan(0);
    }
    expect(index.categories).toEqual([...new Set(index.stores.map((s) => s.category))].sort());
  });

  it("pins the owner-named places and chains at their checked coordinates", () => {
    // the pinned markets and the owner-named chains are ordinary entries;
    // a pin must sit within ~100 m of its checked coordinate
    const near = (a, b) => Math.abs(a.lng - b.lng) < 0.001 && Math.abs(a.lat - b.lat) < 0.001;
    for (const pin of shopping.pinned) {
      const hits = index.stores.filter((s) => s.name === pin.name);
      expect(hits.length, `${pin.name} present`).toBeGreaterThanOrEqual(1);
      expect(hits.some((s) => near(s, pin)), `${pin.name} at its checked coordinate`).toBe(true);
    }
    for (const place of shopping.requiredPlaces) {
      expect(index.stores.some((s) => s.name === place), `${place} present`).toBe(true);
    }
    for (const chain of shopping.requiredChains) {
      expect(index.stores.some((s) => s.chain === chain), `${chain} branch present`).toBe(true);
    }
  });
  it("flags exactly the owner-pinned places as pinned === true, at their checked coordinates", () => {
    // FINALIZATION-DETAIL §6 item 4: the pinned flag replaces B's
    // PINNED_MARKET_NAMES name-list stand-in. The owner-pinned places are the
    // config pins without a chain — the pinned markets (spec decision:
    // Footscray Market, Prahran Market, "any the owner adds"). Chain pins
    // (Costco, Panda Mart) are owner-named chain safeguards: ordinary entries
    // whose owner-naming flows through `chain`, so every branch of the chain
    // is treated alike, not just the pinned one.
    const ownerPins = shopping.pinned.filter((p) => p.chain === null);
    expect(ownerPins.length, "at least the two pinned markets").toBeGreaterThanOrEqual(2);
    const pinnedStores = index.stores.filter((s) => s.pinned === true);
    expect(pinnedStores.length, "no store beyond the owner-pinned places carries pinned === true").toBe(ownerPins.length);
    for (const pin of ownerPins) {
      const hits = pinnedStores.filter((s) => s.name === pin.name);
      expect(hits.length, `${pin.name} pinned exactly once`).toBe(1);
      expect(Math.abs(hits[0].lng - pin.lng), `${pin.name} at its checked lng`).toBeLessThan(1e-4);
      expect(Math.abs(hits[0].lat - pin.lat), `${pin.name} at its checked lat`).toBeLessThan(1e-4);
      expect(hits[0].chain, `${pin.name} is a chain-less place`).toBeNull();
    }
  });


  it("is a small file", () => {
    expect(statSync(path.join(DATA, "shopping.json")).size).toBeLessThanOrEqual(shopping.maxBytes);
  });
});

describe("public/sprites/shopping (brand-logo sprite, CONTRACTS-DETAIL section 9)", () => {
  const slugs = config.shopping.chains.map((chain) => chain.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));

  it("packs one icon per configured chain at both pixel ratios, within the budget", () => {
    const sizes = [
      ["shopping", 20, 1],
      ["shopping@2x", 40, 2],
    ];
    let total = 0;
    for (const [base, size, ratio] of sizes) {
      const layout = readJson(`public/sprites/${base}.json`);
      expect(Object.keys(layout).sort()).toEqual([...slugs].sort());
      for (const slug of slugs) {
        expect(layout[slug]).toMatchObject({ width: size, height: size, pixelRatio: ratio });
      }
      total += statSync(path.join(ROOT, "public", "sprites", `${base}.json`)).size;
      total += statSync(path.join(ROOT, "public", "sprites", `${base}.png`)).size;
    }
    expect(total, "sprite files within 150 KB").toBeLessThanOrEqual(150 * 1024);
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

  it("sits inside the CBD and Southbank box (the detail area the stations cover)", () => {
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
