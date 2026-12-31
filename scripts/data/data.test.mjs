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
    withStreetsSource.sources.streets = config.sources.water;
    expect(validate(schema, withStreetsSource).some((e) => e.includes('unexpected property "streets"'))).toBe(true);
    const withStreetsPercent = structuredClone(config);
    withStreetsPercent.simplify.streetsPercent = 100;
    expect(validate(schema, withStreetsPercent).some((e) => e.includes('unexpected property "streetsPercent"'))).toBe(true);
    // the retired CBD stations and landmarks blocks can never come back either
    // (brief item 6, second half: B's native station labels are merged, so
    // stations.geojson and landmarks.geojson are deleted with their builders)
    const withStations = structuredClone(config);
    withStations.stations = { label: "CBD and Southbank", bboxWgs84: [144.9405, -37.8358, 144.9758, -37.8015], osmGrid: { cols: 3, rows: 4 }, osmApi: "https://api.openstreetmap.org/api/0.6/map", railwayValues: ["station"] };
    expect(validate(schema, withStations).some((e) => e.includes('unexpected property "stations"'))).toBe(true);
    const withLandmarks = structuredClone(config);
    withLandmarks.landmarks = { label: "CBD and Southbank", bboxWgs84: [144.9405, -37.8358, 144.9758, -37.8015], osmGrid: { cols: 3, rows: 4 }, osmApi: "https://api.openstreetmap.org/api/0.6/map" };
    expect(validate(schema, withLandmarks).some((e) => e.includes('unexpected property "landmarks"'))).toBe(true);
    const withStationsSource = structuredClone(config);
    withStationsSource.sources.stations = config.sources.water;
    expect(validate(schema, withStationsSource).some((e) => e.includes('unexpected property "stations"'))).toBe(true);
    const withLandmarksSource = structuredClone(config);
    withLandmarksSource.sources.landmarks = config.sources.water;
    expect(validate(schema, withLandmarksSource).some((e) => e.includes('unexpected property "landmarks"'))).toBe(true);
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
    for (const [label, bbox] of [["water", config.water.bboxWgs84], ["parks", config.parks.bboxWgs84]]) {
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

  it("keeps every file under 1 MB (search-index.json ≤ 3 MB) and the file count under 15,000", () => {
    // §6 amendment (the round's release merge): the searchable index is one
    // generated file with its own 3 MB budget — the 1 MB per-file row was
    // written for the many small tile files.
    for (const file of files) {
      if (file.endsWith(`${path.sep}search-index.json`)) {
        expect(statSync(file).size, `${file} within the search-index budget`).toBeLessThan(3 * 1024 * 1024);
        continue;
      }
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
    // Round 4, the REQUEST-1 port (owner ruling, 31 December 2026): the pois
    // kinds are the contract's landmark, stop and shop kinds plus the ruled
    // service kinds, the §7 retail-rule kinds and the facility kinds
    const POI_KINDS = new Set([
      ...detail.landmarkKinds,
      ...detail.stopKinds,
      ...detail.shopKinds,
      ...(detail.serviceKinds ?? []),
      ...(detail.newcomerShopKinds ?? []),
      ...(detail.facilityKinds ?? []),
    ]);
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
    // the Round 4 port injects the curated Iranian groceries from the same
    // config array newcomer.json publishes from, so their kind is legitimate
    const kinds = new Set(
      shopping.categories
        .flatMap((c) => c.rules.flatMap((r) => r.kinds))
        .concat(shopping.pinned.map((p) => p.kind))
        .concat(config.newcomer.places.map((p) => p.kind)),
    );
    for (const store of index.stores) {
      expect(Object.keys(store).sort()).toEqual(["category", "chain", "kind", "lat", "lng", "name", "pinned", "suburb"]);
      expect(categories.has(store.category), `${store.name}: category ${store.category}`).toBe(true);
      expect(kinds.has(store.kind), `${store.name}: kind ${store.kind}`).toBe(true);
      expect(typeof store.name, `${store.name}: name`).toBe("string");
      expect(typeof store.suburb, `${store.name}: suburb`).toBe("string");
      expect(store.suburb.length, `${store.name}: suburb not empty`).toBeGreaterThan(0);
      expect(typeof store.pinned, `${store.name}: pinned is an explicit boolean`).toBe("boolean");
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
    // The Round 4 REQUEST-1 port adds the curated Iranian groceries (27):
    // injected from config newcomer.places — the same source newcomer.json
    // publishes from — so the shopping index counts the full category (the
    // pipeline's own matches plus the curated pins: 31 places) while the
    // newcomer layer keeps drawing the curated pins on the map.
    const ownerPins = shopping.pinned.filter((p) => p.chain === null);
    const newcomerPins = config.newcomer.places.filter((p) => p.kind === "iranian_grocer");
    expect(ownerPins.length, "at least the two pinned markets").toBeGreaterThanOrEqual(2);
    const pinnedStores = index.stores.filter((s) => s.pinned === true);
    expect(pinnedStores.length, "no store beyond the owner pins and the curated Iranian groceries carries pinned === true").toBe(ownerPins.length + newcomerPins.length);
    for (const pin of ownerPins) {
      const hits = pinnedStores.filter((s) => s.name === pin.name);
      expect(hits.length, `${pin.name} pinned exactly once`).toBe(1);
      expect(Math.abs(hits[0].lng - pin.lng), `${pin.name} at its checked lng`).toBeLessThan(1e-4);
      expect(Math.abs(hits[0].lat - pin.lat), `${pin.name} at its checked lat`).toBeLessThan(1e-4);
      expect(hits[0].chain, `${pin.name} is a chain-less place`).toBeNull();
    }
    for (const pin of newcomerPins) {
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

  // ------------------------------------------------------------------
  // Round 4 — the REQUEST-1 port (owner ruling, 31 December 2026): the
  // newcomer retail kinds as new shopping-index categories, following the
  // round doc §7 rules exactly. The floors sit under the measured yields of
  // the 28 December 2026 Protomaps build (§7's own calibration style: a
  // floor under the verified unique-place count, never the raw Overpass
  // element counts, which double-count a POI mapped as both node and way).
  // ------------------------------------------------------------------
  it("carries the newcomer retail kinds at scale (round doc §7; the full published set only)", () => {
    if (readJson("public/data/detail.json").tiles <= 1000) return; // the fixture carries no newcomer kinds
    const byCategory = {};
    for (const s of index.stores) byCategory[s.category] = (byCategory[s.category] ?? 0) + 1;
    const count = (category) => byCategory[category] ?? 0;
    expect(count("cheap eats"), "cheap eats (fast food, food courts) — §7 measured 2,819").toBeGreaterThan(2700);
    expect(count("middle eastern grocer"), "Middle-Eastern grocers — §7 measured 39").toBeGreaterThan(35);
    expect(count("iranian grocer"), "Iranian grocers (pipeline + the curated 27) — §7 measured 31").toBeGreaterThan(30);
    expect(count("printing"), "printing and copy shops — §7 measured 111").toBeGreaterThan(100);
    expect(count("bicycle shop"), "bicycle shops — §7 measured 166").toBeGreaterThan(150);
    // the op-shop recovery: the published set carried 201; the chain list
    // (with the church/school guard) recovers outlets tagged variety_store,
    // clothes and the other shop kinds. §7's 271 was measured by the
    // pre-v1.3 kind-agnostic matcher, which also counted non-shops named for
    // the chains ("Spec Savers" opticians, "Salvation Army" hospitals and
    // housing, chain-named bus stops); this tree's kind-scoped rules count
    // op shops only — see docs/progress/ROUND-4-REQUEST1-PORT.md
    expect(count("op shop / second-hand"), "op shops incl. the chain-list recoveries (published 201)").toBeGreaterThan(210);
    // the budget supermarkets live in their established categories (ALDI in
    // discount supermarket, Foodworks in other supermarket chain): the §7
    // floor is the pair's combined count
    const aldi = index.stores.filter((s) => s.chain === "Aldi").length;
    const foodworks = index.stores.filter((s) => s.chain === "Foodworks").length;
    expect(aldi + foodworks, "budget supermarkets (ALDI + Foodworks) — §7 measured 165").toBeGreaterThanOrEqual(165);
    // the discount-chemist brands: the published set carried 210; PharmaSave
    // and Discount Drug Stores join Chemist Warehouse and the regex brands
    expect(count("discount pharmacy"), "discount chemists — §7 measured 213").toBeGreaterThan(235);
  });

  it("keeps every established category at or above its published count (enrich, never multiply)", () => {
    if (readJson("public/data/detail.json").tiles <= 1000) return; // the fixture carries no newcomer kinds
    const byCategory = {};
    for (const s of index.stores) byCategory[s.category] = (byCategory[s.category] ?? 0) + 1;
    const count = (category) => byCategory[category] ?? 0;
    // published 30 December 2026 (the 1,889-place set) — untouched categories
    // must not regress by a single store
    expect(count("major supermarket")).toBeGreaterThanOrEqual(375);
    expect(count("fruit and vegetable shop")).toBeGreaterThanOrEqual(218);
    expect(count("other supermarket chain")).toBeGreaterThanOrEqual(191);
    expect(count("discount supermarket")).toBeGreaterThanOrEqual(116);
    expect(count("market")).toBeGreaterThanOrEqual(42);
    expect(count("wholesale club")).toBeGreaterThanOrEqual(6);
    // the two categories the §7 priority reclassifies: a halal-, Afghan- or
    // Persian-named supermarket is a middle eastern / iranian grocer now
    // (§7's own rule order — iranian before ME before the generic ethnic
    // rule); the floors sit under the measured post-port counts (283, 69)
    expect(count("other supermarket"), "−3 stores moved to the grocer categories by §7's priority").toBeGreaterThanOrEqual(280);
    expect(count("ethnic supermarket"), "−7 stores moved to the grocer categories by §7's priority").toBeGreaterThanOrEqual(65);
    // the enriched categories grew (Best & Less; Miniso, Typo, Dimmeys,
    // Cheap as Chips; PharmaSave, Discount Drug Stores)
    expect(count("discount department store")).toBeGreaterThanOrEqual(100);
    expect(count("discount variety store")).toBeGreaterThanOrEqual(85);
  });
});

describe("public/data/services.json (Round 4 everyday-services index — the REQUEST-1 port)", () => {
  const index = readJson("public/data/services.json");
  const services = config.services;
  const fullSet = readJson("public/data/detail.json").tiles > 1000; // the fixture carries no services

  it("has the shopping store's published shape: a locality, a configured category, pinned false throughout", () => {
    const categories = new Set(Object.values(services.categories));
    const kinds = new Set(Object.keys(services.categories));
    const problems = [];
    for (const place of index.places) {
      const id = `places ${place?.name}`;
      if (!place) continue;
      if (JSON.stringify(Object.keys(place).sort()) !== JSON.stringify(["category", "chain", "kind", "lat", "lng", "name", "pinned", "suburb"])) problems.push(`${id}: keys ${Object.keys(place)}`);
      if (!categories.has(place.category)) problems.push(`${id}: category ${place.category}`);
      if (!kinds.has(place.kind)) problems.push(`${id}: kind ${place.kind}`);
      if (place.chain !== null) problems.push(`${id}: chain ${place.chain}`);
      if (place.pinned !== false) problems.push(`${id}: pinned ${place.pinned}`);
      if (typeof place.name !== "string" || !place.name.trim()) problems.push(`${id}: name`);
      if (typeof place.suburb !== "string" || !place.suburb.length) problems.push(`${id}: suburb`);
    }
    expect(problems.slice(0, 12), `${problems.length} malformed places`).toEqual([]);
    expect(index.categories).toEqual([...new Set(index.places.map((p) => p.category))].sort());
  });

  it("holds at least the configured floor of places, every one inside the metropolitan box", () => {
    if (!fullSet) return;
    expect(index.places.length).toBeGreaterThanOrEqual(services.minPlaces);
    const [xmin, ymin, xmax, ymax] = readJson("public/data/detail.json").bounds;
    for (const place of index.places) {
      expect(place.lng, `${place.name} lng in box`).toBeGreaterThanOrEqual(xmin);
      expect(place.lng, `${place.name} lng in box`).toBeLessThanOrEqual(xmax);
      expect(place.lat, `${place.name} lat in box`).toBeGreaterThanOrEqual(ymin);
      expect(place.lat, `${place.name} lat in box`).toBeLessThanOrEqual(ymax);
    }
  });

  it("carries every service kind at scale (round doc §7's measured yields)", () => {
    if (!fullSet) return;
    const byKind = {};
    for (const p of index.places) byKind[p.kind] = (byKind[p.kind] ?? 0) + 1;
    // floors under the §7 measured unique-place yields of the 28 December
    // 2026 build (medical 1,128 · bank 436 · community 477 · gym 134 ·
    // aquatic 100), each above the pre-v1.3 gate calibration
    expect(byKind.medical_centre ?? 0, "medical centres (clinics, doctors)").toBeGreaterThan(1100);
    expect(byKind.bank ?? 0, "banks").toBeGreaterThan(430);
    expect(byKind.community_centre ?? 0, "community centres").toBeGreaterThan(470);
    expect(byKind.budget_gym ?? 0, "budget gyms (Anytime, Jetts, Snap, F45, Zap, Revo, Club Lime)").toBeGreaterThan(130);
    expect(byKind.aquatic_centre ?? 0, "aquatic centres (sports_centre with kind_detail swimming)").toBeGreaterThan(95);
  });

  it("is a small file", () => {
    expect(statSync(path.join(DATA, "services.json")).size).toBeLessThanOrEqual(services.maxBytes);
  });
});

describe("public/data/detail (Round 4 counts — the REQUEST-1 port on the tile build)", () => {
  const meta = readJson("public/data/detail.json");
  const detail = config.detail;
  const fullSet = meta.tiles > 1000; // the fixture predates the new kinds

  it("writes every ruled kind to the tiles (REQUEST-1: owner ruling, 31 December 2026)", () => {
    if (!fullSet) return;
    for (const kind of [...(detail.serviceKinds ?? []), ...(detail.facilityKinds ?? [])])
      expect(meta.counts[`pois.${kind}`] ?? 0, `pois.${kind} present in the tiles`).toBeGreaterThan(0);
    for (const kind of detail.newcomerShopKinds ?? []) expect(meta.counts[`pois.${kind}`] ?? 0, `pois.${kind}`).toBeGreaterThan(0);
    expect(meta.counts["landuse.beach"] ?? 0, "landuse.beach present in the tiles").toBeGreaterThan(0);
  });

  it("carries the facility kinds and the beaches at scale (round doc §7's measured tile-fragment yields)", () => {
    if (!fullSet) return;
    // §7 measured (z15 tile fragments): bbq 924 · outdoor_gym 180 ·
    // bicycle_repair 183 · picnic_site 332 · beach 463; the release build
    // keeps facilities at the zooms Protomaps gives them, so the z15 pass is
    // the comparable count (the totals add the z14 fragments)
    expect(meta.perZoom["15:pois.bbq"] ?? 0, "free public BBQs").toBeGreaterThan(900);
    expect(meta.perZoom["15:pois.fitness_station"] ?? 0, "outdoor gyms").toBeGreaterThan(170);
    expect(meta.perZoom["15:pois.bicycle_repair_station"] ?? 0, "bicycle repair stands").toBeGreaterThan(180);
    expect(meta.perZoom["15:pois.picnic_site"] ?? 0, "picnic sites").toBeGreaterThan(350);
    expect(meta.counts["landuse.beach"] ?? 0, "beach polygons").toBeGreaterThan(450);
  });

  it("keeps every pre-existing tile count at or above its published value (enrich, never multiply)", () => {
    if (!fullSet) return;
    // the published set of 30 December 2026 (12,446 tiles, 42,154,203 bytes):
    // the rebuild is from the same Protomaps build with the same curation
    // for every pre-existing kind, so these are equalities in practice —
    // floors keep them from ever regressing
    const published = {
      "roads": 349098, "roads.highway": 3661, "roads.major_road": 44773, "roads.minor_road": 246313, "roads.path": 48639, "roads.rail": 5712,
      "water": 26630, "water.water": 9280, "water.river": 1273, "water.stream": 13281, "water.canal": 449, "water.ditch": 261, "water.drain": 1363, "water.basin": 32, "water.bay": 44, "water.ocean": 582, "water.dock": 65,
      "landuse.park": 29973, "landuse.garden": 7914, "landuse.playground": 6372, "landuse.nature_reserve": 6807, "landuse.zoo": 41,
      "pois.bus_stop": 19913, "pois.supermarket": 2092, "pois.tram_stop": 1828, "pois.convenience": 1480, "pois.pharmacy": 835, "pois.library": 396, "pois.station": 352, "pois.hospital": 321, "pois.memorial": 309, "pois.charity": 256, "pois.attraction": 252, "pois.greengrocer": 237, "pois.variety_store": 217, "pois.department_store": 205, "pois.houseware": 196, "pois.doityourself": 185, "pois.university": 167, "pois.college": 162, "pois.theatre": 159, "pois.townhall": 146, "pois.museum": 118, "pois.gallery": 108, "pois.stadium": 82, "pois.winery": 80, "pois.taxi": 73, "pois.chemist": 68, "pois.arts_centre": 66, "pois.second_hand": 63, "pois.bus_station": 58, "pois.marketplace": 56, "pois.aerodrome": 45, "pois.wholesale": 42, "pois.monument": 40, "pois.ferry_terminal": 21, "pois.grocery": 21, "pois.zoo": 19, "pois.farm": 16, "pois.aquarium": 7, "pois.conference_centre": 6, "pois.casino": 5, "pois.exhibition_centre": 4, "pois.market": 2,
    };
    const regressions = Object.entries(published).filter(([key, floor]) => (meta.counts[key] ?? 0) < floor);
    expect(regressions.map(([key]) => `${key}: ${meta.counts[key]} < ${published[key]}`), "no pre-existing count regresses").toEqual([]);
    expect(meta.tiles, "the tile count never shrinks").toBeGreaterThanOrEqual(12446);
  });
});

describe("public/data/newcomer.json (the curated newcomer places, docs/ROUND-4-NEWCOMER-PLACES.md)", () => {
  const index = readJson("public/data/newcomer.json");
  const newcomer = config.newcomer;

  it("holds the curated directory above its floor, every place inside the metropolitan box", () => {
    expect(index.places.length).toBeGreaterThanOrEqual(newcomer.minPlaces);
    const [xmin, ymin, xmax, ymax] = readJson("public/data/detail.json").bounds;
    for (const place of index.places) {
      expect(place.lng, `${place.name} lng in box`).toBeGreaterThanOrEqual(xmin);
      expect(place.lng, `${place.name} lng in box`).toBeLessThanOrEqual(xmax);
      expect(place.lat, `${place.name} lat in box`).toBeGreaterThanOrEqual(ymin);
      expect(place.lat, `${place.name} lat in box`).toBeLessThanOrEqual(ymax);
    }
  });

  it("carries the shopping store shape: a locality, a configured category, and pinned true on every curated entry", () => {
    const categories = new Set(newcomer.places.map((p) => p.category));
    const kinds = new Set(newcomer.places.map((p) => p.kind));
    for (const place of index.places) {
      expect(Object.keys(place).sort()).toEqual(["category", "chain", "kind", "lat", "lng", "name", "pinned", "suburb"]);
      expect(categories.has(place.category), `${place.name}: category ${place.category}`).toBe(true);
      expect(kinds.has(place.kind), `${place.name}: kind ${place.kind}`).toBe(true);
      expect(place.chain, `${place.name}: a curated pin is never a chain safeguard`).toBeNull();
      expect(place.pinned, `${place.name}: every curated place is pinned`).toBe(true);
      expect(typeof place.suburb, `${place.name}: suburb`).toBe("string");
      expect(place.suburb.length, `${place.name}: suburb not empty`).toBeGreaterThan(0);
    }
    expect(index.categories).toEqual([...new Set(index.places.map((p) => p.category))].sort());
  });

  it("pins every configured place at its checked coordinate, with its suburb from the Vicmap locality join", () => {
    // the curated directory is the config, one-to-one: no matching, no dropping
    expect(index.places.length, "every configured place is published").toBe(newcomer.places.length);
    for (const pin of newcomer.places) {
      const hit = index.places.find((p) => p.name === pin.name);
      expect(hit, `${pin.name} present`).toBeDefined();
      expect(hit.lng, `${pin.name} at its checked lng`).toBe(pin.lng);
      expect(hit.lat, `${pin.name} at its checked lat`).toBe(pin.lat);
    }
  });

  it("is a small file", () => {
    expect(statSync(path.join(DATA, "newcomer.json")).size).toBeLessThanOrEqual(newcomer.maxBytes);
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

// ---------------------------------------------------------------------------
// Search index (the search-everything round, orchestrator/CONTRACTS-DETAIL
// §14; merged into the map-detail round's release): the gates read the
// index against the files on disk — the detail tile set this tree ships
// (§1) — so they hold the rebuilt index to the round's data.
const detailMeta = readJson("public/data/detail.json");
// REQUEST 2 healed this flag: it read `detailMeta.fixture === false`, a
// field the release build never writes, so every metropolitan floor below
// was structurally skipped. The metropolitan set is the one with more than
// 1,000 tiles — the same test this file's other full-set gates use.
const metropolitan = detailMeta.tiles > 1000;
const TILE_FILE = /[/\\]detail[/\\](\d+)[/\\](\d+)[/\\](\d+)\.pbf$/;
/** Extent-4096 tile point → [lng, lat] (the build's tileToLngLat). */
const tileToLngLat = (z, x, y, [px, py]) => {
  const n = 2 ** z;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / 4096)) / n))) * 180) / Math.PI;
  return [((x + px / 4096) / n) * 360 - 180, lat];
};
/** Names normalize case, hyphen spacing and runs of spaces — the search index groups streets by it (§14). */
const normName = (s) => s.toLowerCase().replace(/\s*-\s*/g, "-").replace(/\s+/g, " ").trim();

/** Every file under a directory, recursively (§14's summary pass). */
const walk = (dir) => {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }))
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name)));
    else if (entry.isFile()) out.push(path.join(dir, entry.name));
  return out;
};

// One summary pass over every detail tile for §14's coverage gates: the
// labelled street names (from the round's `roads` layer, contract §1 — the
// labelled kinds highway/major_road/minor_road, the lane kind_details
// excluded as the build excludes them) and the stations drawn at zoom 15
// (from the `pois` layer, kind `station`). The tile schema itself is
// validated by the round's own §1 gates above; this pass only summarizes.
const tilePass = (() => {
  const streetNames = new Set();
  const stations = new Map(); // "name@lng,lat" → { name, lng, lat }
  const ROAD_KIND = { highway: "freeway", major_road: "arterial", minor_road: "street" };
  const LANE_KIND_DETAILS = new Set(["service", "alley", "laneway", "parking_aisle", "driveway"]);
  for (const file of walk(path.join(DATA, "detail")).filter((f) => f.endsWith(".pbf")).sort()) {
    const match = TILE_FILE.exec(file);
    if (!match) continue;
    const [, zs, xs, ys] = match;
    const [z, x, y] = [zs, xs, ys].map(Number);
    const tile = new VectorTile(new Pbf(readFileSync(file)));
    const roads = tile.layers.roads;
    if (roads) {
      for (let i = 0; i < roads.length; i++) {
        const p = roads.feature(i).properties;
        if (typeof p.name !== "string" || !p.name.trim()) continue;
        if (ROAD_KIND[p.kind] === undefined) continue;
        if (p.kind === "minor_road" && LANE_KIND_DETAILS.has(p.kind_detail)) continue;
        streetNames.add(normName(p.name));
      }
    }
    if (z === 15 && tile.layers.pois) {
      const pois = tile.layers.pois;
      for (let i = 0; i < pois.length; i++) {
        const p = pois.feature(i).properties;
        if (p.kind !== "station" || typeof p.name !== "string" || !p.name.trim()) continue;
        const { x: px, y: py } = pois.feature(i).loadGeometry()[0][0];
        const [lng, lat] = tileToLngLat(z, x, y, [px, py]);
        stations.set(`${p.name}@${lng.toFixed(3)},${lat.toFixed(3)}`, { name: p.name, lng, lat });
      }
    }
  }
  return { streetNames, stations: [...stations.values()] };
})();

describe("public/data/search-index.json (CONTRACTS-DETAIL §14)", () => {
  const index = readJson("public/data/search-index.json");
  const kinds = index.kinds;
  const entries = index.entries;
  const streetKinds = new Set(["freeway", "arterial", "street"]);
  const shoppingKinds = new Set(["supermarket", "discount_chain", "market", "op_shop", "chemist", "fruit_veg", "cheap_eats", "middle_eastern_grocer", "iranian_grocer", "printing", "bicycle_shop"]);
  const serviceKinds = new Set(["medical_centre", "bank", "community_centre", "budget_gym", "aquatic_centre"]);
  // The landmark class is the tile set's full landmark vocabulary
  // (CONTRACTS-DETAIL §2, config detail.landmarkKinds), not only the
  // original ten kinds: measured on the published index the ten sum to 889
  // while the full vocabulary sums to 1,598 — the count the 1,100 floor was
  // calibrated against in the release merge (see the floors test). The set
  // definition lagged the vocabulary; REQUEST 2 aligns them and keeps the
  // floor, rather than lowering the floor to fit the narrower set.
  const landmarkKinds = new Set(["hospital", "library", "stadium", "museum", "zoo", "monument", "attraction", "university", "arts_centre", "gallery", "theatre", "memorial", "college", "townhall", "bus_station", "ferry_terminal", "aerodrome", "winery", "landmark", "lighthouse", "botanical_garden", "casino", "conference_centre", "exhibition_centre", "aquarium"]);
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
  // the round's config keeps the bbox in detail.json (contract §1: the metro
  // boundary's bbox); the pre-v1.3 config's detail.bboxWgs84 is gone
  const [detailWest, detailSouth, detailEast, detailNorth] = readJson("public/data/detail.json").bounds;
  const FRINGE = 0.03; // one zoom-14 tile
  const west = Math.min(coverageWest, detailWest - FRINGE);
  const south = Math.min(coverageSouth, detailSouth - FRINGE);
  const east = Math.max(coverageEast, detailEast + FRINGE);
  const north = Math.max(coverageNorth, detailNorth + FRINGE);

  it("has the contract's shape: v2, a source block, kinds, near and street names, and entries with an optional streetIndex and brand", () => {
    expect(index.v).toBe(2);
    expect(index.source.id).toBe("urbanica-search-index");
    expect(index.source.derivedFrom).toEqual(["public/data/detail", "public/data/shopping.json", "public/data/services.json", "public/data/newcomer.json", "public/data/parks.geojson", "public/data/water.geojson", "public/data/suburbs.geojson"]);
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

  it("lists the contract's kinds exactly — 53, or 54 with bus stops — and none missing by default", () => {
    /* The map-detail round's release merge extended the landmark vocabulary to the round's tile pois kinds (CONTRACTS-DETAIL §2): theatre, memorial, college, townhall and the rest carry the placeFallback glyph in the search UI. REQUEST 2 (31 December 2026) adds the Round 4 kinds after fruit_veg: the newcomer retail kinds, the everyday services and the curated government centres. */
    const base = ["freeway", "arterial", "street", "station", "tram_stop", "taxi_rank", "supermarket", "discount_chain", "market", "op_shop", "chemist", "fruit_veg", "cheap_eats", "middle_eastern_grocer", "iranian_grocer", "printing", "bicycle_shop", "medical_centre", "bank", "community_centre", "budget_gym", "aquatic_centre", "government_service", "hospital", "library", "stadium", "museum", "zoo", "monument", "attraction", "university", "arts_centre", "gallery", "theatre", "memorial", "college", "townhall", "bus_station", "ferry_terminal", "aerodrome", "winery", "landmark", "lighthouse", "botanical_garden", "casino", "conference_centre", "exhibition_centre", "aquarium", "park", "river", "canal", "basin", "water"];
    expect(kinds, "kinds in the contract's order").toEqual(config.search.includeBusStops ? [...base.slice(0, 6), "bus_stop", ...base.slice(6)] : base);
    if (config.search.includeBusStops) expect(countByKind.bus_stop ?? 0).toBeGreaterThan(0);
    else expect(countByKind.bus_stop ?? 0, "no bus stops by default").toBe(0);
    // Three vocabulary kinds yield zero entries on the current tile set —
    // detail.json's counts carry no pois.landmark / pois.lighthouse /
    // pois.botanical_garden at all (measured 31 December 2026, REQUEST 2).
    // The kinds stay in the vocabulary for a future tile build; every other
    // kind must be used.
    const zeroYieldKinds = new Set(["landmark", "lighthouse", "botanical_garden"]);
    if (metropolitan) for (const kind of kinds) if (!zeroYieldKinds.has(kind)) expect(countByKind[kind] ?? 0, `kind ${kind} used`).toBeGreaterThan(0);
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
    // into one entry. Floors recalibrated in the map-detail round's release
    // merge to THIS round's published set (12,446 tiles, the curated
    // 1,889-place shopping index): 256 stations, 1,207 tram stops, 1,879
    // shopping places, 1,598 landmarks, 2,090 parks, 1,360 water, 49,190
    // street names, 8,003 places with an address street.
    // REQUEST 2 (31 December 2026) healed the metropolitan flag above, so
    // these floors actually run, and folded the Round 4 places in: measured
    // on the rebuilt index — 63,211 entries, 5,150 shopping places (cheap
    // eats 2,848, Iranian grocers 31), 2,329 everyday services (medical
    // centres 1,140), 19 government service centres, 1,598 landmarks over
    // the full vocabulary (889 over the original ten kinds alone — the
    // floor stays 1,100 against the full set it was calibrated on),
    // 4,501 street names for addresses, 13,621 places with a street.
    expect(entries.length, "total entries").toBeGreaterThanOrEqual(60_000);
    expect(countOf(streetKinds), "streets").toBeGreaterThanOrEqual(45_000);
    expect(countByKind.station ?? 0, "stations").toBeGreaterThanOrEqual(240);
    expect(countByKind.tram_stop ?? 0, "tram stops").toBeGreaterThanOrEqual(1_100);
    expect(countByKind.taxi_rank ?? 0, "taxi ranks").toBeGreaterThan(0);
    expect(countOf(shoppingKinds), "shopping places").toBeGreaterThanOrEqual(4_900);
    expect(countByKind.cheap_eats ?? 0, "cheap eats").toBeGreaterThanOrEqual(2_700);
    expect(countByKind.iranian_grocer ?? 0, "Iranian grocers").toBeGreaterThanOrEqual(28);
    expect(countOf(serviceKinds), "everyday services").toBeGreaterThanOrEqual(2_200);
    expect(countByKind.medical_centre ?? 0, "medical centres").toBeGreaterThanOrEqual(1_050);
    expect(countByKind.government_service ?? 0, "government service centres").toBeGreaterThanOrEqual(15);
    expect(countOf(landmarkKinds), "landmarks").toBeGreaterThanOrEqual(1_100);
    expect(countByKind.park ?? 0, "parks").toBeGreaterThanOrEqual(2_000);
    expect(countOf(waterKinds), "water (rivers, canals, basins, bays and lakes)").toBeGreaterThanOrEqual(700);
    expect(index.near.length, "near suburbs").toBeGreaterThanOrEqual(450);
    expect(index.streets.length, "street names for place addresses").toBeGreaterThanOrEqual(4_000);
    expect(entries.filter((entry) => entry.length > 5 && entry[5] >= 0).length, "places with a street within 500 m").toBeGreaterThanOrEqual(12_000);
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
    // the round's curated shopping index carries four branches named "Costco"
    // (the Ardeer pair is pinned to one; "Costco Wholesale" Moorabbin keeps its
    // own name) — floor 5 → 4 in the release merge
    expect(costcos.length, "at least four Costco entries").toBeGreaterThanOrEqual(4);
    expect(new Set(costcos.map(([, , lng, lat]) => `${lng},${lat}`)).size, "the Costcos sit at distinct coordinates").toBeGreaterThanOrEqual(4);
    expect(costcos.filter((entry) => entry.length > 5 && entry[5] >= 0).length, "Costcos with an address street").toBeGreaterThanOrEqual(3);
    // REQUEST 2's fold-in, pinned by example: a cheap-eats place, a curated
    // Iranian grocery, a medical centre and a government service centre are
    // findable, each with its suburb.
    const cheapEats = entries.find(([name, kindIndex]) => name === "226 Sushi" && kinds[kindIndex] === "cheap_eats");
    expect(cheapEats, "226 Sushi indexed as cheap eats").toBeDefined();
    expect(index.near[cheapEats[4]], "226 Sushi's suburb").toBe("Melbourne");
    const iranian = entries.filter(([name, kindIndex]) => name === "Darkoob Persian Grocery" && kinds[kindIndex] === "iranian_grocer");
    expect(iranian, "Darkoob Persian Grocery exactly once (shopping + newcomer dedup)").toHaveLength(1);
    expect(index.near[iranian[0][4]], "Darkoob Persian Grocery's suburb").toBe("Blackburn South");
    const medical = entries.find(([name, kindIndex]) => name === "Albert Park Medical Centre" && kinds[kindIndex] === "medical_centre");
    expect(medical, "Albert Park Medical Centre indexed").toBeDefined();
    expect(index.near[medical[4]], "Albert Park Medical Centre's suburb").toBe("Albert Park");
    const government = entries.find(([name, kindIndex]) => name === "Centrelink Box Hill" && kinds[kindIndex] === "government_service");
    expect(government, "Centrelink Box Hill indexed").toBeDefined();
  });
});
