// Geographic regression gates (Agent A, spec.md §6.1–§6.3). No network: they read
// the shipped products in public/data/, config/city.json and the build's own
// metadata.json / qa-report.json, and re-derive the key facts from the geometry
// so a bad build cannot certify itself. Run with `npm test` (vitest).
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { areaM2, centroidOfPolygon, pointInPolygons } from "./lib/shared.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DATA = path.join(ROOT, "public", "data");
const readJson = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
const config = readJson("config/city.json");
const suburbs = readJson("public/data/suburbs.geojson");
const lgas = readJson("public/data/lgas.geojson");
const metro = readJson("public/data/metro-boundary.geojson");
const regional = readJson("public/data/regional-context-lgas.geojson");
const metadata = readJson("public/data/metadata.json");
const qa = readJson("public/data/qa-report.json");
const byId = new Map(suburbs.features.map((f) => [f.properties.suburbId, f]));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const boundaryRings = metro.features[0].geometry.type === "Polygon" ? metro.features[0].geometry.coordinates : metro.features[0].geometry.coordinates.flat();
const boundaryArea = areaM2(metro.features[0].geometry);
const lgaAreaSum = lgas.features.reduce((s, f) => s + areaM2(f.geometry), 0);
const bbox = (fc) => {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  const walk = (c) => {
    if (typeof c[0] === "number") {
      if (c[0] < xmin) xmin = c[0];
      if (c[0] > xmax) xmax = c[0];
      if (c[1] < ymin) ymin = c[1];
      if (c[1] > ymax) ymax = c[1];
    } else c.forEach(walk);
  };
  for (const f of fc.features) walk(f.geometry.coordinates);
  return [xmin, ymin, xmax, ymax];
};
/** distance (m) from a WGS84 point to the nearest boundary segment, local scale */
const distanceToBoundaryM = (p) => {
  const mLat = 110574, mLon = 111320 * Math.cos((p[1] * Math.PI) / 180);
  let best = Infinity;
  for (const ring of boundaryRings) {
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
      const dx = (bx - ax) * mLon, dy = (by - ay) * mLat, px = (p[0] - ax) * mLon, py = (p[1] - ay) * mLat;
      const l2 = dx * dx + dy * dy;
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / l2));
      best = Math.min(best, Math.hypot(px - t * dx, py - t * dy));
    }
  }
  return best;
};
/** rings of the largest part: [[outerRing]] */
const largestPart = (geometry) => {
  const outers = geometry.type === "Polygon" ? [geometry.coordinates[0]] : geometry.coordinates.map((p) => p[0]);
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a); };
  return [outers.sort((a, b) => area(b) - area(a))[0]];
};

describe("config: the 31-LGA coverage model, retired knobs gone (spec §2, §4.1–§4.3)", () => {
  it("keeps exactly the canonical 31 names and nothing else under metro", () => {
    const canonical = ["BANYULE", "BAYSIDE", "BOROONDARA", "BRIMBANK", "CARDINIA", "CASEY", "DAREBIN", "FRANKSTON", "GLEN EIRA", "GREATER DANDENONG", "HOBSONS BAY", "HUME", "KINGSTON", "KNOX", "MANNINGHAM", "MARIBYRNONG", "MAROONDAH", "MELBOURNE", "MELTON", "MERRI-BEK", "MONASH", "MOONEE VALLEY", "MORNINGTON PENINSULA", "NILLUMBIK", "PORT PHILLIP", "STONNINGTON", "WHITEHORSE", "WHITTLESEA", "WYNDHAM", "YARRA", "YARRA RANGES"];
    expect([...config.metro.lgaNames].sort()).toEqual(canonical);
    expect(config.metro.lgaNames).toHaveLength(31);
    expect(Object.keys(config.metro)).toEqual(["lgaNames"]);
    expect(config.metro.lgaNames).not.toContain("MITCHELL");
  });

  it("has no fixed envelope, no blanket area cutoff and no growth-area source", () => {
    expect("bboxWgs84" in config.metro).toBe(false);
    expect("dropBelowAreaM2" in config).toBe(false);
    expect("urbanGrowthArea" in config.sources).toBe(false);
    expect(config.geography.sliverMinWidthM).toBeLessThanOrEqual(10);
    expect(config.geography.regionalMarginDeg.lon).toBeGreaterThan(0);
  });
});

describe("lgas.geojson — exactly the 31 complete official polygons (spec §6.1)", () => {
  it("has 31 features, one per canonical name, with unique lgaIds", () => {
    expect(lgas.features).toHaveLength(31);
    expect(lgas.features.map((f) => f.properties.sourceName).sort()).toEqual([...config.metro.lgaNames].sort());
    const ids = lgas.features.map((f) => f.properties.lgaId);
    expect(new Set(ids).size).toBe(31);
    for (const f of lgas.features) {
      expect(f.properties.lgaId).toBe(`lga-${f.properties.lgaCode}`);
      expect(f.properties.lgaCode).toMatch(/^\d{3}$/);
      expect(f.properties.absCode).toMatch(/^\d{5}$/);
      expect(f.properties.pfi).toBeTruthy();
      expect(["Polygon", "MultiPolygon"]).toContain(f.geometry.type);
      expect(f.geometry.coordinates.length).toBeGreaterThan(0);
    }
  });

  it("applies the CONTRACTS §3.2 display-name rule (Merri-bek, Yarra Ranges, Melbourne City)", () => {
    const bySource = new Map(lgas.features.map((f) => [f.properties.sourceName, f.properties]));
    expect(bySource.get("MERRI-BEK").name).toBe("Merri-bek");
    expect(bySource.get("MERRI-BEK").officialName).toBe("Merri-bek City");
    expect(bySource.get("YARRA RANGES").name).toBe("Yarra Ranges");
    expect(bySource.get("YARRA RANGES").officialName).toBe("Yarra Ranges Shire");
    expect(bySource.get("GREATER DANDENONG").name).toBe("Greater Dandenong");
    expect(bySource.get("MELBOURNE").name).toBe("Melbourne");
    expect(bySource.get("MELBOURNE").officialName).toBe("Melbourne City");
    expect(bySource.get("MELBOURNE").lgaCode).toBe("343");
  });
});

describe("metro-boundary.geojson — the derived perimeter equals the union of the 31 LGAs (spec §6.3.2, §6.3.10)", () => {
  it("is one feature with the contract properties", () => {
    expect(metro.features).toHaveLength(1);
    expect(metro.features[0].properties).toEqual({ id: "metro-31-lga", label: "Metropolitan Melbourne — 31 local government areas", derivedFrom: "Vicmap Admin — LGA_POLYGON (aligned to Property), dissolved", lgaCount: 31 });
    expect(["Polygon", "MultiPolygon"]).toContain(metro.features[0].geometry.type);
  });

  it("has the area of the 31 LGA polygons added together and their bounding box", () => {
    expect(Math.abs(boundaryArea - lgaAreaSum) / lgaAreaSum).toBeLessThan(1e-3);
    const a = bbox(metro), b = bbox(lgas);
    for (let i = 0; i < 4; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(1e-4);
  });

  it("is derived from LGA_POLYGON, not from locality polygons", () => {
    expect(metadata.processing.dissolve.source).toContain("LGA_POLYGON");
    expect(metadata.coverage.derived).toBe(true);
    expect(metadata.boundaryDefinitionId).toBe("metro-31-lga-v1");
    expect(metadata.lgaCount).toBe(31);
    expect(metadata.lgaNames).toEqual(config.metro.lgaNames);
    expect(metadata.qa.status).toBe("pass");
  });
});

describe("Mitchell and every other non-selected LGA are outside active coverage (spec §2.3, §6.3.3)", () => {
  const mitchell = regional.features.find((f) => f.properties.sourceName === "MITCHELL");
  const inside = (p, fc) => pointInPolygons(p, fc.features.map((f) => f.geometry));

  it("regional context carries Mitchell as complete context and no metro LGA", () => {
    expect(mitchell).toBeDefined();
    for (const f of regional.features) expect(config.metro.lgaNames).not.toContain(f.properties.sourceName);
    expect(regional.features.length).toBeGreaterThanOrEqual(10);
  });

  it("Wallan (Mitchell) is outside every active polygon; Kilmore and Seymour are not localities of the coverage", () => {
    const wallan = [144.938, -37.4125]; // Wallan town centre (Mitchell Shire)
    expect(inside(wallan, suburbs)).toBe(false);
    expect(inside(wallan, lgas)).toBe(false);
    expect(inside(wallan, metro)).toBe(false);
    expect(inside(wallan, { features: [mitchell] })).toBe(true);
    for (const id of ["wallan", "kilmore", "seymour"]) expect(byId.has(id), id).toBe(false);
  });

  it("Beveridge keeps only its City of Whittlesea part; its Mitchell part is clipped away", () => {
    const bev = byId.get("beveridge");
    expect(bev).toBeDefined();
    const entry = qa.partialLocalities.find((p) => p.locality_name === "BEVERIDGE");
    expect(entry.pctInside).toBeGreaterThan(30);
    expect(entry.pctInside).toBeLessThan(40);
    // the published (display) polygon's main part sits in the City of Whittlesea, not in Mitchell; display
    // edges may cross the perimeter by up to the simplification interval, so the vertex-exact proof is the
    // build gate (qa.exclusions.regionalOverlapInsideCoverageM2 is empty, asserted below)
    expect(pointInPolygons(centroidOfPolygon(largestPart(bev.geometry)), [mitchell.geometry])).toBe(false);
    expect(pointInPolygons(centroidOfPolygon(largestPart(bev.geometry)), lgas.features.filter((f) => f.properties.sourceName === "WHITTLESEA").map((f) => f.geometry))).toBe(true);
  });

  it("no published locality has its main part well inside a regional LGA (beyond simplification + rounding)", () => {
    const regionalGeoms = regional.features.map((f) => f.geometry);
    const offenders = suburbs.features
      .filter((f) => pointInPolygons(centroidOfPolygon(largestPart(f.geometry)), regionalGeoms) && distanceToBoundaryM(centroidOfPolygon(largestPart(f.geometry))) > 60)
      .map((f) => f.properties.suburbId);
    expect(offenders).toEqual([]);
  });
});

describe("every clipped locality is inside the coverage and accounted for (spec §6.3.4–§6.3.7)", () => {
  it("has no locality centroid outside the perimeter (beyond simplification + rounding)", () => {
    const outside = [];
    for (const f of suburbs.features) {
      const c = centroidOfPolygon(largestPart(f.geometry));
      if (!pointInPolygons(c, [metro.features[0].geometry]) && distanceToBoundaryM(c) > 60) outside.push(f.properties.suburbId);
    }
    expect(outside).toEqual([]);
  });

  it("accounts for every source locality intersecting the coverage: published + logged slivers", () => {
    expect(qa.counts.localitiesIntersectingCoverage).toBe(qa.counts.localitiesPublished + qa.counts.localitiesSliversLogged);
    expect(qa.counts.localitiesPublished).toBe(suburbs.features.length);
    for (const s of qa.excludedFeatures) {
      expect(s.effectiveWidthM).toBeLessThan(config.geography.sliverMinWidthM);
      expect(s.reason).toMatch(/numerical sliver/);
      expect(s.pfi).toBeTruthy();
      expect(typeof s.vicnames_id).toBe("number");
    }
    expect(metadata.processing.slivers.blanketMinimumArea).toBeNull();
    expect(qa.exclusions.regionalOverlapInsideCoverageM2).toEqual([]);
  });

  it("keeps small real localities (no blanket minimum area) and reports the partial ones", () => {
    const southWharf = byId.get("south-wharf");
    expect(southWharf).toBeDefined();
    expect(areaM2(southWharf.geometry)).toBeLessThan(300_000);
    const partials = new Map(qa.partialLocalities.map((p) => [p.locality_name, p]));
    expect(partials.get("LITTLE RIVER").pctInside).toBeGreaterThan(30);
    expect(partials.get("KINGLAKE WEST").pctInside).toBeGreaterThan(30);
    expect(partials.get("BEVERIDGE").clippedAreaM2).toBeGreaterThan(30e6);
  });

  it("has unique suburbIds, pfis and vicnamesIds", () => {
    for (const key of ["suburbId", "pfi", "vicnamesId"]) {
      const values = suburbs.features.map((f) => f.properties[key]);
      expect(new Set(values).size, key).toBe(values.length);
    }
  });

  it("carries the CONTRACTS §3.1 properties on every feature", () => {
    const keys = ["gazettedName", "inner", "localityName", "name", "pfi", "suburbId", "ufi", "vicnamesId"];
    for (const f of suburbs.features) {
      expect(Object.keys(f.properties).sort()).toEqual(keys);
      expect(f.properties.suburbId).toBe(slug(f.properties.localityName));
      expect(f.properties.localityName).toBe(f.properties.localityName.toUpperCase());
      expect(typeof f.properties.pfi).toBe("string");
      expect(typeof f.properties.vicnamesId).toBe("number");
    }
  });
});

describe("fringe regression (spec §6.2, BASELINE §6)", () => {
  it("has the eastern and southern fringe localities the retired envelope dropped", () => {
    for (const id of ["warburton", "powelltown", "flinders", "cape-schanck", "portsea", "healesville", "rye", "blairgowrie", "yarra-junction", "st-andrews-beach"]) {
      expect(byId.has(id), id).toBe(true);
    }
  });

  it("Gisborne (Macedon Ranges) is present only as the boundary discrepancy the source shows, never as a locality of the coverage", () => {
    const g = qa.partialLocalities.find((p) => p.locality_name === "GISBORNE");
    expect(g).toBeDefined();
    expect(g.pctInside).toBeLessThan(0.1);
    expect(g.clippedAreaM2).toBeLessThan(20_000);
    if (byId.has("gisborne")) expect(areaM2(byId.get("gisborne").geometry)).toBeLessThan(20_000);
  });
});

describe("build provenance and QA (spec §3.2, §6.4, §6.5)", () => {
  it("qa-report passes every gate and the independent dissolve agrees", () => {
    expect(qa.status).toBe("pass");
    expect(qa.gates.length).toBeGreaterThan(20);
    expect(qa.gates.filter((g) => g.status !== "pass")).toEqual([]);
    const ind = qa.independentDissolve;
    expect(ind.symmetricDifferencePct).toBeLessThanOrEqual(ind.tolerances.symDiffPct);
    expect(ind.maxBoundaryDisplacementM).toBeLessThanOrEqual(ind.tolerances.displacementM);
    expect(ind.reference.path).toContain("f=json");
    expect(ind.production.path).toContain("f=geojson");
  });

  it("records both source layers with counts, retrieval and edit dates", () => {
    for (const key of ["lgaMetro", "localities", "lgaRegionalContext", "lgaReference"]) {
      const s = metadata.sources[key];
      expect(s.featureCountQueried).toBe(s.featureCountReceived);
      expect(s.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(s.sourceLastEditDate).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(s.licence).toBe("CC BY 4.0");
      expect(s.publisher).toContain("Department of Transport and Planning");
    }
    expect(metadata.sources.localities.featureCountReceived).toBeGreaterThan(700);
    expect(metadata.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(metadata.buildCommit).toMatch(/^[0-9a-f]{40}/);
  });

  it("measured simplification stays within its tolerance", () => {
    for (const layer of ["suburbs", "lgas", "regionalContext"]) {
      const s = metadata.processing.simplify[layer];
      expect(s.maxBoundaryDisplacementM).toBeLessThanOrEqual(s.intervalM + 1);
      expect(Math.abs(s.areaChangePct)).toBeLessThan(0.1);
      expect(s.invalidGeometries).toBe(0);
    }
    expect(metadata.processing.simplify.metroBoundary.maxBoundaryDisplacementM).toBeLessThanOrEqual(metadata.processing.simplify.metroBoundary.toleranceM);
  });

  it("stays inside the CONTRACTS §1 size budgets", () => {
    const size = (f) => statSync(path.join(DATA, f)).size;
    expect(size("suburbs.geojson")).toBeLessThan(1024 * 1024);
    expect(size("lgas.geojson")).toBeLessThanOrEqual(400 * 1024);
    expect(size("metro-boundary.geojson")).toBeLessThanOrEqual(150 * 1024);
    expect(size("regional-context-lgas.geojson")).toBeLessThanOrEqual(400 * 1024);
  });
});

describe("content and inner flags keep working (CONTRACTS §3.1)", () => {
  it("every content file and rent key resolves to a published locality", () => {
    const ids = readdirSync(path.join(ROOT, "content")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    expect(ids.length).toBeGreaterThanOrEqual(35);
    expect(ids.filter((id) => !byId.has(id))).toEqual([]);
    for (const id of ["melbourne", "carlton"]) {
      expect(byId.get(id), id).toBeDefined();
      expect(byId.get(id).properties.inner).toBe(true);
    }
    expect(suburbs.features.filter((f) => f.properties.inner)).toHaveLength(35);
  });
});
