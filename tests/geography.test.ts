/**
 * Geographic data gates (Agent E) — orchestrator/CONTRACTS.md §1–§3 and
 * spec.md §6 against the files the site ships under public/data/.
 *
 * Every gate reads the shipped files and config/city.json (the single
 * canonical 31-LGA list) through tests/lib/geo.ts, independently of the
 * builder in scripts/data/**: the display-name rules, the membership,
 * the perimeter containment and the dissolve cross-check are all
 * re-derived here. A missing product FAILS the gate that needs it (no
 * skip): the suite is red on a branch whose data has not landed, by
 * design (CONTRACTS §1 "no stand-in exists for the new files").
 *
 * Tolerances (declared once, see docs/QA-REPORT.md):
 *  - PERIMETER_TOLERANCE_M: clipped localities share the perimeter edge,
 *    and display simplification of separately-simplified products moves
 *    shared edges by a few tens of metres; 100 m absorbs that numerical
 *    and simplification noise while any real regional leak (kilometres)
 *    still fails.
 *  - AREA_TOLERANCE: the metro perimeter must equal the 31-LGA union;
 *    0.5 % for the area sum, 1 % for the mapshaper re-dissolve (both
 *    inputs are display-simplified).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { DATA } from "../src/core/contracts";
import {
  ROOT,
  areaM2,
  bboxOf,
  bboxOfPositions,
  displayLgaName,
  displayLocalityName,
  hasKeyMatching,
  interiorPoint,
  isInsideOrNear,
  isHttpsUrl,
  isIsoDate,
  localitySlug,
  pointInGeometry,
  distanceToBoundaryM,
  readJsonFile,
  verticesOf,
} from "./lib/geo";

type Geometry = { type: string; coordinates: unknown };
type Feature<P = Record<string, unknown>> = { type: "Feature"; properties: P; geometry: Geometry };
type Collection<P = Record<string, unknown>> = { type: "FeatureCollection"; features: Feature<P>[] };
type Localities = Collection<{ suburbId: string; name: string; inner: boolean; [key: string]: unknown }>;
type Lgas = Collection<Record<string, unknown>>;
type Metro = Collection<Record<string, unknown>>;

/** Data paths are site URLs; the shipped files live under public/. */
const file = (url: string) => `public${url}`;

const config = readJsonFile<{ metro: { lgaNames?: string[]; [key: string]: unknown }; [key: string]: unknown }>(
  "config/city.json",
);
const canonical = config.metro.lgaNames ?? [];

/** CONTRACTS §2 — the list pinned in the contract, re-stated so a config edit cannot silently redefine coverage. */
const CONTRACT_31 = [
  "BANYULE", "BAYSIDE", "BOROONDARA", "BRIMBANK", "CARDINIA", "CASEY", "DAREBIN", "FRANKSTON",
  "GLEN EIRA", "GREATER DANDENONG", "HOBSONS BAY", "HUME", "KINGSTON", "KNOX", "MANNINGHAM",
  "MARIBYRNONG", "MAROONDAH", "MELBOURNE", "MELTON", "MERRI-BEK", "MONASH", "MOONEE VALLEY",
  "MORNINGTON PENINSULA", "NILLUMBIK", "PORT PHILLIP", "STONNINGTON", "WHITEHORSE",
  "WHITTLESEA", "WYNDHAM", "YARRA", "YARRA RANGES",
];

const PERIMETER_TOLERANCE_M = 100;
const KB = 1024;
const MIB = 1024 * 1024;

/**
 * Fringe regression localities (spec.md §6.2) that the live Vicmap Admin
 * locality layer holds as bounded localities — Vicnames ids recorded in
 * orchestrator/BASELINE.md §6 (source audit, 2026-12-29). Each sits in a
 * metropolitan LGA, so each must survive the clip with its source
 * identity intact.
 */
const FRINGE_REGRESSION: [id: string, vicnamesId: number][] = [
  ["warburton", 103224],
  ["powelltown", 102550],
  ["flinders", 101180],
  ["cape-schanck", 100655],
  ["portsea", 102547],
  ["sorrento", 102777],
  ["healesville", 101443],
  ["yarra-junction", 103475],
  ["gembrook", 101234],
  ["cockatoo", 100796],
  ["whittlesea", 103320],
  ["beveridge", 100375],
  ["harkaway", 101423],
  ["narre-warren-north", 102297],
];

/** Regional exclusions (BASELINE §6): bounded localities wholly outside the 31 LGAs. */
const REGIONAL_EXCLUSIONS = ["wallan", "kilmore", "seymour"];

const asCollection = <P>(value: unknown, label: string): Collection<P> => {
  expect(value, `${label} must be a GeoJSON FeatureCollection`).toMatchObject({ type: "FeatureCollection" });
  const features = (value as { features: unknown[] }).features;
  expect(Array.isArray(features), `${label} features must be an array`).toBe(true);
  return { type: "FeatureCollection", features: features as Feature<P>[] };
};

const isPolygonal = (geometry: Geometry) => geometry.type === "Polygon" || geometry.type === "MultiPolygon";

const sizeOf = (url: string) => statSync(file(url)).size;

describe("config/city.json — the canonical coverage model (CONTRACTS §2)", () => {
  it("lists exactly the contract's 31 LGAs, once each, including Merri-bek and never Mitchell", () => {
    expect(canonical).toHaveLength(31);
    expect(new Set(canonical).size).toBe(31);
    expect([...canonical].sort()).toEqual([...CONTRACT_31].sort());
    expect(canonical).toContain("MERRI-BEK");
    expect(canonical).not.toContain("MITCHELL");
  });

  it("no longer carries the legacy coverage knobs (fixed bbox, Mitchell-in-UGB, blanket area drop, UGA source)", () => {
    expect(config.metro, "metro.extraLgasInsideUrbanGrowthBoundary").not.toHaveProperty("extraLgasInsideUrbanGrowthBoundary");
    expect(config.metro, "metro.bboxWgs84 — query bounds derive from the LGA geometry (CONTRACTS §2, spec §4.2)").not.toHaveProperty("bboxWgs84");
    expect(config, "dropBelowAreaM2 — no blanket size threshold (CONTRACTS §2, spec §4.3)").not.toHaveProperty("dropBelowAreaM2");
    const sources = (config.sources ?? {}) as Record<string, unknown>;
    expect(Object.keys(sources), "sources.urbanGrowthArea").not.toContain("urbanGrowthArea");
  });
});

describe("lgas.geojson — the 31 complete official LGA polygons (CONTRACTS §3.2)", () => {
  let lgas: Lgas;
  beforeAll(() => {
    lgas = asCollection(readJsonFile(file(DATA.lgas)), "lgas.geojson");
  });

  it("has exactly one feature per canonical name, no more, no less", () => {
    expect(lgas.features).toHaveLength(31);
    const sourceNames = lgas.features.map((f) => f.properties.sourceName);
    expect(new Set(sourceNames).size, "no LGA may be duplicated").toBe(31);
    expect([...sourceNames].sort()).toEqual([...canonical].sort());
  });

  it("gives every LGA a valid non-empty Polygon or MultiPolygon (spec §6.3.1)", () => {
    for (const feature of lgas.features) {
      const label = String(feature.properties.sourceName);
      expect(isPolygonal(feature.geometry), `${label} geometry type`).toBe(true);
      const vertices = verticesOf(feature.geometry);
      expect(vertices.length, `${label} must have coordinates`).toBeGreaterThan(3);
      for (const [lng, lat] of vertices) {
        expect(Number.isFinite(lng) && Number.isFinite(lat), `${label} has finite coordinates`).toBe(true);
        expect(lng, `${label} longitude in Victoria`).toBeGreaterThan(140);
        expect(lng, `${label} longitude in Victoria`).toBeLessThan(150);
        expect(lat, `${label} latitude in Victoria`).toBeGreaterThan(-40);
        expect(lat, `${label} latitude in Victoria`).toBeLessThan(-34);
      }
      expect(areaM2(feature.geometry), `${label} area`).toBeGreaterThan(1_000_000);
    }
  });

  it("carries the LgaProps identity: lgaId = lga-<lgaCode>, ABS code, pfi, ufi", () => {
    const lgaIds = new Set<string>();
    const codes = new Set<string>();
    for (const feature of lgas.features) {
      const p = feature.properties;
      const label = String(p.sourceName);
      expect(typeof p.lgaCode, `${label} lgaCode`).toBe("string");
      expect(p.lgaCode, `${label} lgaCode is the three-digit Vicmap code`).toMatch(/^\d{3}$/);
      expect(p.lgaId, `${label} lgaId`).toBe(`lga-${p.lgaCode}`);
      expect(lgaIds.has(p.lgaId as string), `${label} lgaId unique`).toBe(false);
      lgaIds.add(p.lgaId as string);
      expect(codes.has(p.lgaCode), `${label} lgaCode unique`).toBe(false);
      codes.add(p.lgaCode);
      expect(typeof p.absCode, `${label} absCode`).toBe("string");
      expect(p.absCode, `${label} absCode`).toMatch(/^\d{5,7}$/);
      expect(typeof p.pfi, `${label} pfi`).toBe("string");
      expect(p.pfi, `${label} pfi non-empty`).not.toBe("");
      expect(p.ufi === null || typeof p.ufi === "number", `${label} ufi number|null`).toBe(true);
    }
    expect(lgaIds.has("lga-343"), "Melbourne is lga-343 (BASELINE §6)").toBe(true);
  });

  it("derives display names by the §3.2 rule (Merri-bek, Yarra Ranges, Melbourne) and official names with the suffix", () => {
    const bySource = new Map(lgas.features.map((f) => [f.properties.sourceName as string, f.properties]));
    for (const [source, p] of bySource) {
      expect(p.name, `${source} name`).toBe(displayLgaName(source));
      expect(typeof p.officialName, `${source} officialName`).toBe("string");
      expect(p.officialName, `${source} officialName starts with the display name`).toMatch(new RegExp(`^${escapeRegExp(p.name as string)} `));
      // hyphenated parts are not capitalised, words after whitespace are
      expect(p.officialName, `${source} officialName is title-cased by whitespace words`).not.toMatch(/(^|\s)[A-Z]{2,}/);
    }
    expect(bySource.get("MERRI-BEK")?.name).toBe("Merri-bek");
    expect(bySource.get("MERRI-BEK")?.officialName).toBe("Merri-bek City");
    expect(bySource.get("YARRA RANGES")?.name).toBe("Yarra Ranges");
    expect(bySource.get("YARRA RANGES")?.officialName).toBe("Yarra Ranges Shire");
    expect(bySource.get("MELBOURNE")?.name).toBe("Melbourne");
    expect(bySource.get("MELBOURNE")?.officialName).toBe("Melbourne City");
    expect(bySource.get("GREATER DANDENONG")?.name).toBe("Greater Dandenong");
  });
});

describe("metro-boundary.geojson — the derived 31-LGA perimeter (CONTRACTS §3.3)", () => {
  let metro: Metro;
  let lgas: Lgas;
  beforeAll(() => {
    metro = asCollection(readJsonFile(file(DATA.metroBoundary)), "metro-boundary.geojson");
    lgas = asCollection(readJsonFile(file(DATA.lgas)), "lgas.geojson");
  });

  it("is exactly one feature identified as metro-31-lga with lgaCount 31", () => {
    expect(metro.features).toHaveLength(1);
    const p = metro.features[0].properties;
    expect(p.id).toBe("metro-31-lga");
    expect(p.lgaCount).toBe(31);
    expect(typeof p.label, "label").toBe("string");
    expect(p.label).toMatch(/Metropolitan Melbourne/);
    expect(typeof p.derivedFrom, "derivedFrom").toBe("string");
    expect(p.derivedFrom, "derivedFrom names the LGA source").toMatch(/LGA/);
    expect(isPolygonal(metro.features[0].geometry)).toBe(true);
  });

  it("is the union of the 31 LGAs: area, bbox and containment (spec §6.3.2)", () => {
    const boundary = metro.features[0].geometry;
    const lgaArea = lgas.features.reduce((sum, f) => sum + areaM2(f.geometry), 0);
    const metroArea = areaM2(boundary);
    expect(Math.abs(metroArea - lgaArea) / lgaArea, "perimeter area vs the sum of the 31 LGAs").toBeLessThan(0.005);

    const lgaBbox = bboxOfPositions(lgas.features.flatMap((f) => verticesOf(f.geometry)));
    const metroBbox = bboxOf(boundary);
    for (let i = 0; i < 4; i++) {
      expect(Math.abs(metroBbox[i] - lgaBbox[i]), `bbox[${i}] within 10 m`).toBeLessThan(1e-4);
    }

    for (const feature of lgas.features) {
      const label = String(feature.properties.sourceName);
      const outside = verticesOf(feature.geometry).filter((v) => !isInsideOrNear(v, boundary, PERIMETER_TOLERANCE_M));
      expect(outside, `${label}: every vertex inside or on the perimeter`).toHaveLength(0);
    }
  });

  it("equals an independent mapshaper dissolve of lgas.geojson within 1 % (spec §6.4)", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "urbanica-e-dissolve-"));
    try {
      writeFileSync(path.join(dir, "lgas.geojson"), JSON.stringify(lgas));
      writeFileSync(path.join(dir, "shipped.geojson"), JSON.stringify(metro));
      const cli = path.join(ROOT, "node_modules", ".bin", "mapshaper");
      /** mapshaper writes a GeometryCollection once no fields remain; read either shape. */
      const shapesOf = (file: string): Geometry[] => {
        const json = JSON.parse(readFileSync(path.join(dir, file), "utf8")) as
          | Collection
          | { type: "GeometryCollection"; geometries: Geometry[] };
        return json.type === "FeatureCollection" ? json.features.map((f) => f.geometry) : json.geometries;
      };
      const run = (args: string[], out: string) => {
        execFileSync(process.execPath, [cli, ...args, "-o", out, "format=geojson"], { cwd: dir, stdio: "pipe" });
        return shapesOf(out);
      };
      // reference dissolve from the shipped LGAs, then the part of it inside the shipped perimeter
      const reference = run(["lgas.geojson", "-dissolve"], "reference.geojson");
      const intersection = run(
        ["reference.geojson", "shipped.geojson", "combine-files", "-target", "reference", "-clip", "source=shipped.geojson"],
        "intersection.geojson",
      );
      const total = (geometries: Geometry[]) => geometries.reduce((sum, geometry) => sum + areaM2(geometry), 0);
      const refArea = total(reference);
      const shared = total(intersection);
      const shipped = areaM2(metro.features[0].geometry);
      expect(refArea, "reference dissolve has area").toBeGreaterThan(0);
      expect(1 - shared / refArea, "reference outside the shipped perimeter").toBeLessThan(0.01);
      expect(1 - shared / shipped, "shipped perimeter outside the reference").toBeLessThan(0.01);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("regional-context-lgas.geojson — adjoining non-metro LGAs (CONTRACTS §3.4)", () => {
  let regional: Lgas;
  beforeAll(() => {
    regional = asCollection(readJsonFile(file(DATA.regionalContextLgas)), "regional-context-lgas.geojson");
  });

  it("uses the same LgaProps schema and never repeats an active LGA", () => {
    const ids = new Set<string>();
    for (const feature of regional.features) {
      const p = feature.properties;
      const label = String(p.sourceName);
      expect(canonical, `${label} is not an active LGA`).not.toContain(p.sourceName);
      expect(p.lgaId, `${label} lgaId`).toBe(`lga-${p.lgaCode}`);
      expect(ids.has(p.lgaId as string), `${label} unique`).toBe(false);
      ids.add(p.lgaId as string);
      expect(p.name, `${label} display name`).toBe(displayLgaName(label));
      expect(typeof p.officialName, `${label} officialName`).toBe("string");
      expect(typeof p.absCode, `${label} absCode`).toBe("string");
      expect(typeof p.pfi, `${label} pfi`).toBe("string");
      expect(isPolygonal(feature.geometry), `${label} polygonal`).toBe(true);
    }
  });

  it("is context only: no regional polygon reaches inside the metropolitan perimeter (spec §6.3.3)", () => {
    const metro = asCollection(readJsonFile(file(DATA.metroBoundary)), "metro-boundary.geojson");
    const boundary = metro.features[0].geometry;
    for (const feature of regional.features) {
      const label = String(feature.properties.sourceName);
      // regional LGAs share the perimeter edge, so "on the boundary" is
      // fine; a vertex strictly inside (deeper than the tolerance) is not
      const inside = verticesOf(feature.geometry).filter(
        (vertex) => pointInGeometry(vertex, boundary) && distanceToBoundaryM(vertex, boundary) > PERIMETER_TOLERANCE_M,
      );
      expect(inside.length, `${label}: ${inside.length} vertices inside active coverage (first ${inside[0]?.map((n) => n.toFixed(5)).join(",")})`).toBe(0);
    }
  }, 120_000);
});

describe("suburbs.geojson — bounded localities clipped to the 31 LGAs (CONTRACTS §3.1)", () => {
  let suburbs: Localities;
  beforeAll(() => {
    suburbs = asCollection(readJsonFile(file(DATA.suburbs)), "suburbs.geojson");
  });

  it("carries the unchanged suburbId/name/inner and the Vicmap source identity on every locality", () => {
    for (const feature of suburbs.features) {
      const p = feature.properties;
      const label = String(p.suburbId);
      expect(isPolygonal(feature.geometry), `${label} polygonal`).toBe(true);
      expect(typeof p.inner, `${label} inner`).toBe("boolean");
      expect(typeof p.localityName, `${label} localityName (Vicmap locality_name)`).toBe("string");
      expect(p.localityName, `${label} localityName exactly as published (upper case)`).toBe((p.localityName as string).toUpperCase());
      expect(p.name, `${label} name is the title-cased locality_name`).toBe(displayLocalityName(p.localityName as string));
      const base = localitySlug(p.localityName as string);
      expect(p.suburbId, `${label} suburbId derives from locality_name (optionally -2, -3… for duplicates)`).toMatch(new RegExp(`^${escapeRegExp(base)}(-[2-9][0-9]*)?$`));
      expect(p.gazettedName === null || typeof p.gazettedName === "string", `${label} gazettedName string|null`).toBe(true);
      expect(p.vicnamesId === null || Number.isInteger(p.vicnamesId), `${label} vicnamesId integer|null`).toBe(true);
      expect(p.pfi === null || typeof p.pfi === "string", `${label} pfi string|null`).toBe(true);
      expect(p.ufi === null || Number.isInteger(p.ufi), `${label} ufi integer|null`).toBe(true);
      // the identity must be real on the shipped file: Vicmap gives pfi + vicnames to every bounded locality
      expect(p.pfi, `${label} pfi present`).not.toBe(null);
      expect(p.vicnamesId, `${label} vicnamesId present`).not.toBe(null);
    }
  });

  it("has unique suburbIds and the two full-page suburbs", () => {
    const ids = suburbs.features.map((f) => f.properties.suburbId);
    expect(new Set(ids).size, "suburbId unique").toBe(ids.length);
    expect(ids).toContain("melbourne");
    expect(ids).toContain("carlton");
    expect(ids.length, "metropolitan Melbourne has hundreds of bounded localities").toBeGreaterThan(300);
  });

  it("keeps the fringe regression localities with their Vicnames identity (spec §6.2, BASELINE §6)", () => {
    const byId = new Map(suburbs.features.map((f) => [f.properties.suburbId, f.properties]));
    for (const [id, vicnamesId] of FRINGE_REGRESSION) {
      const p = byId.get(id);
      expect(p, `${id} must survive the clip (legacy build dropped it through the fixed bbox)`).toBeDefined();
      if (!p) continue;
      expect(p.vicnamesId, `${id} vicnamesId`).toBe(vicnamesId);
    }
  });

  it("excludes the regional localities (Mitchell / Macedon Ranges / Strathbogie)", () => {
    const ids = new Set(suburbs.features.map((f) => f.properties.suburbId));
    for (const id of REGIONAL_EXCLUSIONS) expect(ids.has(id), `${id} is outside active coverage`).toBe(false);
  });

  it("lies inside the metropolitan perimeter: every vertex and every interior point (spec §6.3.4)", () => {
    const metro = asCollection(readJsonFile(file(DATA.metroBoundary)), "metro-boundary.geojson");
    const boundary = metro.features[0].geometry;
    const metroBbox = bboxOf(boundary);
    const tolerance = 1e-3; // ~100 m in degrees
    for (const feature of suburbs.features) {
      const label = String(feature.properties.suburbId);
      const vertices = verticesOf(feature.geometry);
      const [minX, minY, maxX, maxY] = bboxOfPositions(vertices);
      expect(minX, `${label} west of the perimeter bbox`).toBeGreaterThanOrEqual(metroBbox[0] - tolerance);
      expect(minY, `${label} south of the perimeter bbox`).toBeGreaterThanOrEqual(metroBbox[1] - tolerance);
      expect(maxX, `${label} east of the perimeter bbox`).toBeLessThanOrEqual(metroBbox[2] + tolerance);
      expect(maxY, `${label} north of the perimeter bbox`).toBeLessThanOrEqual(metroBbox[3] + tolerance);
      const outside = vertices.filter((v) => !isInsideOrNear(v, boundary, PERIMETER_TOLERANCE_M));
      expect(outside.length, `${label}: ${outside.length} vertices outside the perimeter (first ${outside[0]?.map((n) => n.toFixed(5)).join(",")})`).toBe(0);
      const point = interiorPoint(feature.geometry);
      expect(point, `${label} has an interior point`).not.toBeNull();
      if (point) {
        expect(isInsideOrNear(point, boundary, PERIMETER_TOLERANCE_M), `${label} interior point inside the perimeter`).toBe(true);
      }
    }
  }, 120_000);
});

describe("metadata.json — build provenance (CONTRACTS §3.5)", () => {
  let metadata: Record<string, unknown>;
  beforeAll(() => {
    metadata = readJsonFile(file(DATA.metadata));
  });

  it("has the required top-level keys with the contract's values", () => {
    expect(metadata.boundaryDefinitionId).toBe("metro-31-lga-v1");
    expect(metadata.lgaCount).toBe(31);
    expect(Array.isArray(metadata.lgaNames), "lgaNames is an array").toBe(true);
    expect([...(metadata.lgaNames as string[])].sort(), "lgaNames is the canonical list").toEqual([...canonical].sort());
    const generatedAt = metadata.generatedAt;
    expect(typeof generatedAt, "generatedAt is ISO 8601 UTC").toBe("string");
    expect(String(generatedAt)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(Number.isNaN(Date.parse(String(generatedAt))), "generatedAt parses").toBe(false);
    expect(typeof metadata.buildCommit, "buildCommit").toBe("string");
    expect(metadata.buildCommit, "buildCommit looks like a git SHA").toMatch(/^[0-9a-f]{7,40}$/);
    expect(metadata.scriptVersions, "scriptVersions is an object").toBeTypeOf("object");
    expect(metadata.processing, "processing is an object").toBeTypeOf("object");
    expect(hasKeyMatching(metadata.processing, /dissolve/i), "processing describes the dissolve").toBe(true);
    expect(hasKeyMatching(metadata.processing, /clip/i), "processing describes the clip").toBe(true);
    expect(hasKeyMatching(metadata.processing, /simplif/i), "processing describes simplification").toBe(true);
    const counts = metadata.counts as Record<string, unknown>;
    expect(counts, "counts is an object").toBeTypeOf("object");
    for (const [key, value] of Object.entries(counts)) expect(typeof value, `counts.${key}`).toBe("number");
    expect((metadata.qa as { status?: unknown })?.status, "qa.status").toBe("pass");
  });

  /**
   * Key names are Agent A's as shipped (public/data/metadata.json,
   * canonical per the orchestrator, session 2); every information item
   * CONTRACTS §3.5 lists is required under one of them.
   */
  it("records every source layer with publisher, URLs, licence, retrieval and counts", () => {
    const sources = metadata.sources;
    expect(sources, "sources is present").toBeTypeOf("object");
    const entries = Object.values(sources as Record<string, Record<string, unknown>>);
    expect(entries.length, "at least the LGA and locality layers").toBeGreaterThanOrEqual(2);
    const lga = entries.find((entry) => entry.layerId === 9);
    const locality = entries.find((entry) => entry.layerId === 11);
    expect(lga, "the LGA_POLYGON (layer 9) source entry").toBeDefined();
    expect(locality, "the LOCALITY_POLYGON (layer 11) source entry").toBeDefined();
    if (!lga || !locality) return;
    for (const entry of entries) {
      const label = String(entry.layerId);
      for (const key of ["publisher", "datasetTitle", "layerId", "layerName", "serviceUrl", "catalogUrl", "licence", "retrievedAt", "sourceLastEditDate", "featureCountQueried", "featureCountReceived"]) {
        expect(entry[key], `source layer ${label}: ${key}`).toBeDefined();
      }
      expect(isHttpsUrl(entry.serviceUrl), `layer ${label} serviceUrl is https`).toBe(true);
      expect(isHttpsUrl(entry.catalogUrl), `layer ${label} catalogUrl is https`).toBe(true);
      expect(String(entry.retrievedAt)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
      expect(String(entry.sourceLastEditDate)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(Number.isInteger(entry.featureCountQueried) && Number.isInteger(entry.featureCountReceived), `layer ${label} feature counts are integers`).toBe(true);
      // the pagination proof: every requested feature arrived once, under the service's page size
      expect(entry.featureCountReceived, `layer ${label} received what it queried`).toBe(entry.featureCountQueried);
      expect(entry.uniqueObjectIds, `layer ${label} no duplicate OBJECTIDs`).toBe(entry.featureCountReceived);
      expect(Number(entry.pages) * Number(entry.maxRecordCount), `layer ${label} pages × maxRecordCount cover the result`).toBeGreaterThanOrEqual(Number(entry.featureCountReceived));
    }
    expect(lga.featureCountReceived, "31 LGA features received from the source").toBe(31);
    expect(lga.datasetTitle, "the LGA entry names the LGA_POLYGON layer").toMatch(/LGA_POLYGON/);
    expect(locality.datasetTitle, "the locality entry names the LOCALITY_POLYGON layer").toMatch(/LOCALITY_POLYGON/);
    // the locality query is bounded by the dissolved perimeter (CONTRACTS §3.7), so it
    // returns the metro's candidates, not the layer's 2,973 statewide features
    expect(locality.featureCountReceived, "locality candidates in the metro envelope").toBeGreaterThan(500);
  });

  it("reports the dissolved bbox, matching the shipped perimeter", () => {
    const bbox = metadata.bbox as unknown;
    expect(Array.isArray(bbox), "bbox is [xmin, ymin, xmax, ymax]").toBe(true);
    expect(bbox).toHaveLength(4);
    const [xmin, ymin, xmax, ymax] = bbox as number[];
    expect(xmin).toBeLessThan(xmax);
    expect(ymin).toBeLessThan(ymax);
    const metro = asCollection(readJsonFile(file(DATA.metroBoundary)), "metro-boundary.geojson");
    const shipped = bboxOf(metro.features[0].geometry);
    for (let i = 0; i < 4; i++) expect(Math.abs(shipped[i] - (bbox as number[])[i]), `bbox[${i}]`).toBeLessThan(1e-4);
  });
});

describe("qa-report.json — geographic QA report (CONTRACTS §3.6)", () => {
  let report: Record<string, unknown>;
  beforeAll(() => {
    report = readJsonFile(file("/data/qa-report.json"));
  });

  it("exists only with an overall pass and carries every required section", () => {
    expect(report.status, "overall status").toBe("pass");
    expect(Object.keys(report).length, "a report, not a stub").toBeGreaterThanOrEqual(5);
    const sections: [label: string, pattern: RegExp][] = [
      ["LGA expected/actual matches", /lga/i],
      ["per-source counts", /queried|received|unique|count/i],
      ["excluded or repaired features", /excluded|repaired|repair|exclusion/i],
      ["fringe regression results", /fringe/i],
      ["independent dissolve comparison", /independent|dissolve|symmetric|reference/i],
    ];
    for (const [label, pattern] of sections) {
      expect(hasKeyMatching(report, pattern), `the report has a section for ${label}`).toBe(true);
    }
    const text = JSON.stringify(report);
    for (const id of ["warburton", "flinders"]) {
      expect(text.toLowerCase(), `fringe regression mentions ${id}`).toContain(id);
    }
    expect(text, "the independent comparison reports a boundary displacement").toMatch(/displacement/i);
  });
  it("reports retrieval dates that are real ISO dates", () => {
    const dates = JSON.stringify(report).match(/\d{4}-\d{2}-\d{2}/g) ?? [];
    for (const date of new Set(dates)) expect(isIsoDate(date), `${date} is a real date`).toBe(true);
  });
});

describe("file size budgets (CONTRACTS §1)", () => {
  const budgets: [url: string, limit: number][] = [
    [DATA.lgas, 400 * KB],
    [DATA.metroBoundary, 150 * KB],
    [DATA.regionalContextLgas, 400 * KB],
    [DATA.suburbs, 1 * MIB],
  ];
  for (const [url, limit] of budgets) {
    it(`${url} stays under ${Math.round(limit / KB)} KB`, () => {
      expect(sizeOf(url)).toBeLessThanOrEqual(limit);
    });
  }
});

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
