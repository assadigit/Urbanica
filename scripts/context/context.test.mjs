// Context dataset tests (Agent D lane, scripts/context/). No network, no build: the
// gates what public/data/strategic-centres.geojson (and, when present,
// central-city-context.geojson) must satisfy under orchestrator/CONTRACTS.md §4 and
// spec.md §6.6. Runs with `npm test` (vitest).
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DATA = path.join(ROOT, "public", "data");
const load = (file) => JSON.parse(readFileSync(path.join(DATA, file), "utf8"));
const has = (file) => existsSync(path.join(DATA, file));

// Centres named by the current strategic list (Plan for Victoria, legend table), verified
// against the written plan on 2026-12-28 UTC — see docs/CONTEXT-SOURCES.md. Feature names
// drop the plan's parenthetical qualifiers ("(future)", "(Suburban Rail Loop East Precinct)");
// the status carries the future/existing distinction.
const stripQualifier = (s) => s.replace(/ \((future|Suburban Rail Loop East Precinct)\)$/, "");
const PFV_EXISTING = ["Box Hill (Suburban Rail Loop East Precinct)", "Broadmeadows", "Dandenong", "Epping", "Footscray", "Fountain Gate-Narre Warren", "Frankston", "Ringwood", "Sunshine"].map(stripQualifier);
const PFV_FUTURE = ["Cloverton", "Cobblebank"];
const PFV_NAMES = new Set([...PFV_EXISTING, ...PFV_FUTURE, "Melbourne central city"]);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s) => ISO_DATE.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const roundedTo1e5 = (v) => typeof v === "number" && Number.isFinite(v) && Number(v.toFixed(5)) === v;

// ---- coverage geometry: prefer Agent A's LGA / perimeter files when they exist on the
// branch; otherwise fall back to the bounded localities of suburbs.geojson (noted in the
// docs: locality polygons are clipped to the 31-LGA coverage, so a point inside one of them
// is inside the coverage). ----
function coverageGeometries() {
  for (const file of ["metro-boundary.geojson", "lgas.geojson"]) {
    if (has(file)) return { file, geometries: load(file).features.map((f) => f.geometry) };
  }
  return { file: "suburbs.geojson", geometries: load("suburbs.geojson").features.map((f) => f.geometry) };
}
function inRing(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inGeometry(g, x, y) {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return polys.some((rings) => inRing(rings[0], x, y) && !rings.slice(1).some((h) => inRing(h, x, y)));
}
const inCoverage = ([x, y]) => coverageGeometries().geometries.some((c) => inGeometry(c, x, y));

describe("public/data/strategic-centres.geojson", () => {
  const fc = has("strategic-centres.geojson") ? load("strategic-centres.geojson") : null;

  it("exists, is a FeatureCollection of points under 60 KB", () => {
    expect(fc).not.toBeNull();
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features.length).toBeGreaterThan(0);
    for (const f of fc.features) expect(f.geometry?.type).toBe("Point");
    expect(statSync(path.join(DATA, "strategic-centres.geojson")).size).toBeLessThanOrEqual(60 * 1024);
  });

  it("coordinates are WGS84 lon/lat rounded to 1e-5 and inside metropolitan Melbourne", () => {
    for (const f of fc.features) {
      const [lon, lat] = f.geometry.coordinates;
      expect(roundedTo1e5(lon)).toBe(true);
      expect(roundedTo1e5(lat)).toBe(true);
      expect(lon).toBeGreaterThan(144.3);
      expect(lon).toBeLessThan(146.2);
      expect(lat).toBeGreaterThan(-39.2);
      expect(lat).toBeLessThan(-37.1);
    }
  });

  it("every feature carries the §4.2 properties with valid values", () => {
    for (const f of fc.features) {
      const p = f.properties;
      expect(typeof p.centreId).toBe("string");
      expect(p.centreId).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(typeof p.name).toBe("string");
      expect(p.name.length).toBeGreaterThan(0);
      expect(["central_city", "metropolitan_activity_centre"]).toContain(p.placeType);
      expect(["existing", "future"]).toContain(p.status);
      expect(typeof p.source).toBe("string");
      expect(p.source.length).toBeGreaterThan(10);
      expect(p.sourceUrl).toMatch(/^https:\/\//);
      expect(validDate(p.retrievedOn)).toBe(true);
      expect(typeof p.coordinateMethod).toBe("string");
      expect(p.coordinateMethod.length).toBeGreaterThan(20);
      expect(typeof p.positionalUncertaintyM).toBe("number");
      expect(p.positionalUncertaintyM).toBeGreaterThan(0);
      expect(p.positionalUncertaintyM).toBeLessThanOrEqual(5000);
    }
  });

  it("ids are unique and every feature is named by the current official list", () => {
    const ids = fc.features.map((f) => f.properties.centreId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of fc.features) expect(PFV_NAMES.has(f.properties.name)).toBe(true);
  });

  it("status matches the official list: future centres are 'future', everything else 'existing'", () => {
    for (const f of fc.features) {
      const p = f.properties;
      if (PFV_FUTURE.includes(p.name)) expect(p.status).toBe("future");
      else expect(p.status).toBe("existing");
      if (p.name === "Melbourne central city") expect(p.placeType).toBe("central_city");
      else expect(p.placeType).toBe("metropolitan_activity_centre");
    }
    // the existing/future split of the published set is visible in the data
    expect(fc.features.some((f) => f.properties.status === "existing")).toBe(true);
  });

  it("every point (existing and future) lies inside the 31-LGA metropolitan coverage", () => {
    const cov = coverageGeometries();
    expect(cov.file).toMatch(/^(metro-boundary|lgas|suburbs)\.geojson$/);
    for (const f of fc.features) expect(inCoverage(f.geometry.coordinates)).toBe(true);
  });

  it("each feature records its coordinate basis and a proportionate uncertainty", () => {
    for (const f of fc.features) {
      const p = f.properties;
      expect(p.coordinateMethod).toMatch(/Point-on-surface/);
      expect(p.coordinateMethod).toMatch(/not an adopted|not a centre boundary/);
      expect(typeof p.basisFeatures).toBe("string");
      expect(p.basisFeatures).toMatch(/Vicmap (Admin LOCALITY_POLYGON|Planning PLAN_ZONE) pfi \d+/);
      // locality anchors are coarser than activity-centre-zone anchors; never above the
      // half-diagonal of the largest gazetted locality used (Broadmeadows ≈ 2.9 km)
      expect(p.positionalUncertaintyM).toBeLessThanOrEqual(4000);
    }
  });

  it("no catchment or centre polygons are published", () => {
    for (const f of fc.features) expect(f.geometry.type).toBe("Point");
    expect(has("central-centre-catchments.geojson")).toBe(false);
  });
});

describe("public/data/central-city-context.geojson (published only when a verified source exists)", () => {
  const present = has("central-city-context.geojson");

  it.skipIf(!present)("is a Polygon feature set with official/indicative status, not the Melbourne LGA", () => {
    const fc = load("central-city-context.geojson");
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features.length).toBeGreaterThan(0);
    const lgaBbox = (() => {
      const lgas = has("lgas.geojson") ? load("lgas.geojson") : null;
      if (!lgas) return null;
      const m = lgas.features.find((f) => f.properties.sourceName === "MELBOURNE");
      let b = [Infinity, Infinity, -Infinity, -Infinity];
      const walk = (c) => {
        if (typeof c[0] === "number") {
          b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])];
        } else c.forEach(walk);
      };
      walk(m.geometry.coordinates);
      return b;
    })();
    for (const f of fc.features) {
      expect(f.geometry.type).toBe("Polygon");
      const p = f.properties;
      expect(typeof p.contextId).toBe("string");
      expect(typeof p.name).toBe("string");
      expect(typeof p.sourceUrl).toBe("string");
      expect(p.sourceUrl).toMatch(/^https:\/\//);
      expect(validDate(p.retrievedOn)).toBe(true);
      expect(["official_source", "indicative_derived"]).toContain(p.geometryStatus);
      if (p.geometryStatus === "indicative_derived") {
        expect(typeof p.derivationMethod).toBe("string");
        expect(typeof p.positionalUncertaintyM).toBe("number");
      }
      // independent of coverage: every vertex is inside the coverage, and the polygon is
      // far smaller than the whole City of Melbourne LGA (never an LGA proxy)
      for (const [x, y] of f.geometry.coordinates[0]) {
        expect(roundedTo1e5(x)).toBe(true);
        expect(inCoverage([x, y])).toBe(true);
      }
      if (lgaBbox) {
        const xs = f.geometry.coordinates[0].map((c) => c[0]), ys = f.geometry.coordinates[0].map((c) => c[1]);
        const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
        expect(w).toBeLessThan((lgaBbox[2] - lgaBbox[0]) / 2);
        expect(h).toBeLessThan((lgaBbox[3] - lgaBbox[1]) / 2);
      }
    }
    expect(statSync(path.join(DATA, "central-city-context.geojson")).size).toBeLessThanOrEqual(60 * 1024);
  });

  it.skipIf(present)("is omitted and documented as blocked when no verified geometry could be obtained", () => {
    const doc = readFileSync(path.join(ROOT, "docs", "CONTEXT-SOURCES.md"), "utf8");
    expect(doc).toMatch(/Hoddle Grid[\s\S]{0,400}BLOCKED/i);
  });
});
