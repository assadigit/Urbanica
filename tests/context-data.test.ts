/**
 * Context data gates (Agent E) — orchestrator/CONTRACTS.md §4 for Agent
 * D's three products under public/data/. Context products never alter
 * the metropolitan perimeter, the LGAs or the localities; every feature
 * carries provenance; anything unverifiable is omitted rather than
 * guessed. These gates check the shipped files only (schema, enums,
 * https sources, retrieval dates, unique ids, coverage containment).
 *
 * `central-precincts.geojson` is optional by contract (§4.3) and is the
 * one file whose absence is acceptable; the other two are required and
 * their absence fails the gate.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA } from "../src/core/contracts";
import {
  type Geometry,
  type Position,
  ROOT,
  areaM2,
  exists,
  interiorPoint,
  isInsideOrNear,
  isIsoDate,
  isSlug,
  isHttpsUrl,
  readJsonFile,
} from "./lib/geo";

type Feature<P = Record<string, unknown>> = { type: "Feature"; properties: P; geometry: Geometry };
type Collection<P = Record<string, unknown>> = { type: "FeatureCollection"; features: Feature<P>[] };

const file = (url: string) => `public${url}`;

/** The latest acceptable retrieval date: UTC today plus one day, so a source retrieved on a local date ahead of UTC is not rejected. */
const TODAY = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
/** The project's source work started in 2026; an earlier "retrieval" would be invented. */
const EARLIEST_RETRIEVAL = "2026-01-01";

/** A centre may be digitised; a kilometre absorbs digitising noise but not a regional placement. */
const CENTRE_TOLERANCE_M = 1_000;
const PERIMETER_TOLERANCE_M = 100;

const asCollection = <P>(value: unknown, label: string): Collection<P> => {
  expect(value, `${label} must be a GeoJSON FeatureCollection`).toMatchObject({ type: "FeatureCollection" });
  const features = (value as { features: unknown[] }).features;
  expect(Array.isArray(features), `${label} features must be an array`).toBe(true);
  return { type: "FeatureCollection", features: features as Feature<P>[] };
};

/** The dissolved perimeter — needed to prove context sits inside metropolitan coverage. */
const metroBoundary = (): Geometry => {
  const metro = asCollection(readJsonFile(file(DATA.metroBoundary)), "metro-boundary.geojson");
  return metro.features[0].geometry;
};

const expectRetrievalDate = (value: unknown, label: string) => {
  expect(isIsoDate(value), `${label} retrievedOn is a real YYYY-MM-DD date (got ${JSON.stringify(value)})`).toBe(true);
  if (!isIsoDate(value)) return;
  expect(value >= EARLIEST_RETRIEVAL, `${label} retrievedOn not before ${EARLIEST_RETRIEVAL}`).toBe(true);
  expect(value <= TODAY, `${label} retrievedOn not in the future (later than ${TODAY})`).toBe(true);
};

/** A real date at day or month precision (the Plan for Victoria is cited as "2025-03"). */
const isIsoDateOrMonth = (value: unknown): value is string =>
  isIsoDate(value) || (typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));

describe("central-city-context.geojson (CONTRACTS §4.1 — optional this round)", () => {
  /**
   * Two acceptable states, both asserted in full; neither is a skip.
   *  - Shipped (since 2026-12-29): an indicative extent derived from OpenStreetMap
   *    street centrelines between the bounding streets named by Plan Melbourne
   *    (docs/CONTEXT-SOURCES.md §4). The display name is the owner-approved short
   *    label ("CBD"); the honesty spec §8.6 asks for lives in sourceName,
   *    geometryStatus, schemeClause, derivationMethod and positionalUncertaintyM.
   *  - Not shipped: the callout anchors to the strategic-centres feature with
   *    placeType "central_city" (a sourced locality anchor, never a boundary
   *    claim) and the limitation is written down.
   */
  const present = exists(file(DATA.centralCityContext));
  const collection = () =>
    asCollection<Record<string, unknown>>(readJsonFile(file(DATA.centralCityContext)), "central-city-context.geojson");

  it(present ? "ships one or more Polygon features with the full §4.1 provenance set" : "is not shipped: the documented point-anchor fallback holds", () => {
    if (!present) {
      const sources = readFileSync(path.join(ROOT, "docs/CONTEXT-SOURCES.md"), "utf8");
      expect(sources, "docs/CONTEXT-SOURCES.md records the blocked outline").toMatch(/Hoddle Grid[^\n]*BLOCKED|BLOCKED[^\n]*Hoddle Grid/i);
      expect(sources, "and names the file it did not write").toContain("central-city-context.geojson");
      const centres = asCollection<Record<string, unknown>>(readJsonFile(file(DATA.strategicCentres)), "strategic-centres.geojson");
      const anchors = centres.features.filter((f) => f.properties.placeType === "central_city");
      expect(anchors, "exactly one central_city anchor").toHaveLength(1);
      expect(anchors[0].properties.status).toBe("existing");
      expect(typeof anchors[0].properties.coordinateMethod, "the anchor states how its point was obtained").toBe("string");
      expect(typeof anchors[0].properties.positionalUncertaintyM, "the anchor states its positional uncertainty").toBe("number");
      return;
    }
    const { features } = collection();
    expect(features.length).toBeGreaterThanOrEqual(1);
    for (const feature of features) {
      const p = feature.properties;
      const label = String(p.contextId ?? "?");
      expect(feature.geometry.type, `${label} is a Polygon`).toBe("Polygon");
      expect(isSlug(p.contextId), `${label} contextId is a slug`).toBe(true);
      expect(typeof p.name, `${label} name (the callout text)`).toBe("string");
      expect((p.name as string).length, `${label} name non-empty`).toBeGreaterThan(0);
      expect(typeof p.sourceName, `${label} sourceName`).toBe("string");
      expect(typeof p.publisher, `${label} publisher`).toBe("string");
      expect(isHttpsUrl(p.sourceUrl), `${label} sourceUrl is https`).toBe(true);
      for (const optional of ["schemeClause", "mapVersion"]) {
        if (p[optional] !== undefined) expect(typeof p[optional], `${label} ${optional}`).toBe("string");
      }
      expectRetrievalDate(p.retrievedOn, label);
      expect(["official_source", "indicative_derived"], `${label} geometryStatus enum`).toContain(p.geometryStatus);
      if (p.geometryStatus === "indicative_derived") {
        expect(typeof p.derivationMethod, `${label} derivationMethod when derived`).toBe("string");
        expect(typeof p.positionalUncertaintyM, `${label} positionalUncertaintyM when derived`).toBe("number");
      }
    }
  });

  const centralCityAnchor = () => {
    const centres = asCollection<Record<string, unknown>>(readJsonFile(file(DATA.strategicCentres)), "strategic-centres.geojson");
    const anchors = centres.features.filter((f) => f.properties.placeType === "central_city");
    expect(anchors, "exactly one central_city anchor").toHaveLength(1);
    return anchors[0];
  };

  it(present ? "names its geometry honestly: official source vs indicative derived extent" : "is not shipped: the point anchor is named as an anchor, never as a boundary", () => {
    if (!present) {
      const name = String(centralCityAnchor().properties.name);
      expect(name.length, "the anchor has a name").toBeGreaterThan(0);
      expect(name, "a locality anchor must not claim the Hoddle Grid, a CBD core or any boundary").not.toMatch(/hoddle grid|cbd core|boundary|statutory|gazetted|indicative/i);
      return;
    }
    for (const feature of collection().features) {
      const p = feature.properties;
      const label = String(p.contextId);
      const name = p.name as string;
      const sourceName = String(p.sourceName);
      if (p.geometryStatus === "indicative_derived") {
        // the label may be the owner-approved short name ("CBD"); the derived
        // status must then be said in the provenance the legend and the
        // credits draw on (spec §8.6 — never present an approximation as official)
        expect(sourceName.toLowerCase(), `${label} a derived extent says so in sourceName`).toMatch(/indicative/);
        expect(name.toLowerCase(), `${label} a derived extent is never called official in its label`).not.toMatch(/official|statutory|gazetted/);
        expect(String(p.derivationMethod).toLowerCase(), `${label} the derivation states that it is not a statutory boundary`).toMatch(/not a statutory|not statutory/);
      } else {
        expect(name.toLowerCase(), `${label} official geometry is never called indicative`).not.toMatch(/indicative/);
        expect(name.toLowerCase(), `${label} official geometry is never called statutory or gazetted`).not.toMatch(/statutory|gazetted/);
      }
      if (/hoddle grid/i.test(name)) {
        expect(p.geometryStatus, `${label} "Hoddle Grid" names the scheme's Hoddle Grid Plan geometry`).toBe("official_source");
      }
    }
  });

  it(present ? "is not the whole City of Melbourne LGA, and sits inside metropolitan coverage (spec §6.6)" : "is not shipped: the point anchor sits inside the Melbourne LGA and the metropolitan perimeter", () => {
    const lgas = asCollection<Record<string, unknown>>(readJsonFile(file(DATA.lgas)), "lgas.geojson");
    const melbourne = lgas.features.find((f) => f.properties.sourceName === "MELBOURNE");
    expect(melbourne, "MELBOURNE LGA in lgas.geojson").toBeDefined();
    if (!melbourne) return;
    const melbourneArea = areaM2(melbourne.geometry);
    const boundary = metroBoundary();
    if (!present) {
      const anchor = centralCityAnchor();
      expect(anchor.geometry.type, "the anchor is a Point").toBe("Point");
      const point = anchor.geometry.coordinates as Position;
      expect(isInsideOrNear(point, melbourne.geometry, PERIMETER_TOLERANCE_M), "the central-city anchor is inside the City of Melbourne LGA").toBe(true);
      expect(isInsideOrNear(point, boundary, PERIMETER_TOLERANCE_M), "and inside the metropolitan perimeter").toBe(true);
      return;
    }
    for (const feature of collection().features) {
      const label = String(feature.properties.contextId);
      const area = areaM2(feature.geometry);
      expect(area, `${label} area`).toBeGreaterThan(0);
      expect(area / melbourneArea, `${label} must not use the whole City of Melbourne LGA as a CBD proxy`).toBeLessThan(0.5);
      const point = interiorPoint(feature.geometry);
      expect(point, `${label} has an interior point`).not.toBeNull();
      if (point) expect(isInsideOrNear(point, boundary, PERIMETER_TOLERANCE_M), `${label} inside the metropolitan perimeter`).toBe(true);
    }
  });
});

describe("strategic-centres.geojson (CONTRACTS §4.2)", () => {
  const collection = () =>
    asCollection<Record<string, unknown>>(readJsonFile(file(DATA.strategicCentres)), "strategic-centres.geojson");

  it("is a list of Point features — never catchment polygons — with the full provenance set", () => {
    const { features } = collection();
    expect(features.length).toBeGreaterThanOrEqual(1);
    const ids = new Set<string>();
    for (const feature of features) {
      const p = feature.properties;
      const label = String(p.centreId ?? "?");
      expect(feature.geometry.type, `${label} is a Point (no catchment polygons)`).toBe("Point");
      const [lng, lat] = feature.geometry.coordinates as Position;
      expect(Number.isFinite(lng) && Number.isFinite(lat), `${label} finite coordinates`).toBe(true);
      expect(lng, `${label} longitude in metropolitan Melbourne`).toBeGreaterThan(144.2);
      expect(lng, `${label} longitude in metropolitan Melbourne`).toBeLessThan(145.8);
      expect(lat, `${label} latitude in metropolitan Melbourne`).toBeGreaterThan(-38.6);
      expect(lat, `${label} latitude in metropolitan Melbourne`).toBeLessThan(-37.2);
      expect(isSlug(p.centreId), `${label} centreId is a slug`).toBe(true);
      expect(ids.has(p.centreId as string), `${label} centreId unique`).toBe(false);
      ids.add(p.centreId as string);
      expect(typeof p.name, `${label} name`).toBe("string");
      expect((p.name as string).length, `${label} name non-empty`).toBeGreaterThan(0);
      expect(["metropolitan_activity_centre", "central_city"], `${label} placeType enum`).toContain(p.placeType);
      expect(["existing", "future"], `${label} status enum`).toContain(p.status);
      expect(typeof p.source, `${label} source (document title and version)`).toBe("string");
      expect((p.source as string).length, `${label} source non-empty`).toBeGreaterThan(0);
      expect(isHttpsUrl(p.sourceUrl), `${label} sourceUrl is https`).toBe(true);
      // §4.2 fixes no format for sourceDate; a publication month ("2025-03") is honest precision
      if (p.sourceDate !== undefined) expect(isIsoDateOrMonth(p.sourceDate), `${label} sourceDate is a real YYYY-MM or YYYY-MM-DD date`).toBe(true);
      expectRetrievalDate(p.retrievedOn, label);
      expect(typeof p.coordinateMethod, `${label} coordinateMethod`).toBe("string");
      expect((p.coordinateMethod as string).length, `${label} coordinateMethod non-empty`).toBeGreaterThan(0);
      if (p.positionalUncertaintyM !== undefined) {
        expect(typeof p.positionalUncertaintyM, `${label} positionalUncertaintyM`).toBe("number");
        expect(p.positionalUncertaintyM as number, `${label} positionalUncertaintyM ≥ 0`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("has a central city and at least 8 existing centres (the overview shows ≥ 8 markers, CONTRACTS §7)", () => {
    const { features } = collection();
    const existing = features.filter((f) => f.properties.status === "existing");
    expect(existing.length, "existing centres").toBeGreaterThanOrEqual(8);
    expect(features.some((f) => f.properties.placeType === "central_city"), "a central_city feature").toBe(true);
    expect(features.some((f) => f.properties.placeType === "metropolitan_activity_centre"), "a metropolitan_activity_centre feature").toBe(true);
  });

  it("places every existing centre inside the metropolitan perimeter (spec §6.6)", () => {
    const boundary = metroBoundary();
    const { features } = collection();
    for (const feature of features) {
      const p = feature.properties;
      if (p.status !== "existing") continue;
      const label = String(p.centreId);
      expect(isInsideOrNear(feature.geometry.coordinates as Position, boundary, CENTRE_TOLERANCE_M), `${label} (${p.name}) inside the metropolitan perimeter`).toBe(true);
    }
  });
});

describe("central-precincts.geojson (CONTRACTS §4.3, optional)", () => {
  it("when shipped, holds only sourced central-city local areas / precincts with designation", () => {
    let json: unknown;
    try {
      json = readJsonFile(file(DATA.centralPrecincts));
    } catch (error) {
      // the contract allows the file to be absent ("If no precinct
      // qualifies, the file is not written") — the only accepted skip
      expect(String((error as Error).message)).toContain("is missing");
      return;
    }
    const { features } = asCollection<Record<string, unknown>>(json, "central-precincts.geojson");
    const ids = new Set<string>();
    const boundary = metroBoundary();
    for (const feature of features) {
      const p = feature.properties;
      const label = String(p.precinctId ?? "?");
      expect(["Polygon", "Point"], `${label} geometry type`).toContain(feature.geometry.type);
      expect(isSlug(p.precinctId), `${label} precinctId is a slug`).toBe(true);
      expect(ids.has(p.precinctId as string), `${label} precinctId unique`).toBe(false);
      ids.add(p.precinctId as string);
      expect(typeof p.name, `${label} name`).toBe("string");
      expect(["local_area", "urban_renewal_area", "activity_centre", "other"], `${label} placeType enum`).toContain(p.placeType);
      expect(typeof p.designation, `${label} designation (the designating plan and its status)`).toBe("string");
      expect(typeof p.source, `${label} source`).toBe("string");
      expect(isHttpsUrl(p.sourceUrl), `${label} sourceUrl is https`).toBe(true);
      if (p.sourceDate !== undefined) expect(isIsoDate(p.sourceDate), `${label} sourceDate`).toBe(true);
      expectRetrievalDate(p.retrievedOn, label);
      expect(["official_source", "indicative_derived"], `${label} geometryStatus enum`).toContain(p.geometryStatus);
      if (p.geometryStatus === "indicative_derived") {
        expect(typeof p.derivationMethod, `${label} derivationMethod when derived`).toBe("string");
        expect(typeof p.positionalUncertaintyM, `${label} positionalUncertaintyM when derived`).toBe("number");
      }
      const point = feature.geometry.type === "Point" ? (feature.geometry.coordinates as Position) : interiorPoint(feature.geometry);
      if (point) expect(isInsideOrNear(point, boundary, PERIMETER_TOLERANCE_M), `${label} inside the metropolitan perimeter`).toBe(true);
    }
  });
});
