// Walkability scoring tests: the pure component functions and the
// frozen bands/stars of scripts/data/build-walkability.mjs. The data
// file itself is gated in src/features/walkability.test.tsx.
import { describe, expect, it } from "vitest";
import {
  BANDS,
  SLIVER_SUBURB_MAX_M2,
  WEIGHTS,
  categoryScore,
  connectivityScore,
  densityScore,
  destinationsScore,
  gradeForScore,
  parkScore,
  polygonAreaM2,
  sliverShare,
  starsForScore,
  totalScore,
  transportStopScore,
} from "./build-walkability.mjs";

describe("walkability weights and bands", () => {
  it("component weights sum to 100 with destinations the largest", () => {
    expect(Object.values(WEIGHTS).reduce((s, v) => s + v, 0)).toBe(100);
    expect(WEIGHTS).toEqual({
      destinations: 45,
      connectivity: 20,
      transport: 15,
      density: 10,
      park: 10,
    });
  });

  it("bands are the frozen absolute grades", () => {
    expect(BANDS.map((b) => [b.min, b.grade])).toEqual([
      [80, "Exceptionally walkable"],
      [65, "Very walkable"],
      [50, "Walkable"],
      [35, "Limited walkability"],
      [0, "Car-reliant"],
    ]);
    expect(gradeForScore(100)).toBe("Exceptionally walkable");
    expect(gradeForScore(80)).toBe("Exceptionally walkable");
    expect(gradeForScore(79)).toBe("Very walkable");
    expect(gradeForScore(65)).toBe("Very walkable");
    expect(gradeForScore(64)).toBe("Walkable");
    expect(gradeForScore(50)).toBe("Walkable");
    expect(gradeForScore(49)).toBe("Limited walkability");
    expect(gradeForScore(35)).toBe("Limited walkability");
    expect(gradeForScore(34)).toBe("Car-reliant");
    expect(gradeForScore(0)).toBe("Car-reliant");
  });

  it("stars are the nearest half of score/20 and never contradict the grade", () => {
    // Band floors: 80 -> 4, 65 -> 3.5, 50 -> 2.5, 35 -> 2, 0 -> 0.5.
    // A higher grade always carries at least as many stars as the top
    // of the grade below (79 -> 4, 64 -> 3, 49 -> 2.5, 34 -> 1.5), so
    // the two never read against each other at a boundary.
    expect(starsForScore(100)).toBe(5);
    expect(starsForScore(95)).toBe(5);
    expect(starsForScore(94)).toBe(4.5);
    expect(starsForScore(80)).toBe(4);
    expect(starsForScore(79)).toBe(4);
    expect(starsForScore(65)).toBe(3.5);
    expect(starsForScore(64)).toBe(3);
    expect(starsForScore(50)).toBe(2.5);
    expect(starsForScore(49)).toBe(2.5);
    expect(starsForScore(35)).toBe(2);
    expect(starsForScore(34)).toBe(1.5);
    expect(starsForScore(15)).toBe(1);
    expect(starsForScore(5)).toBe(0.5);
    expect(starsForScore(0)).toBe(0.5);
    for (let score = 0; score < 100; score++)
      expect(starsForScore(score + 1)).toBeGreaterThanOrEqual(starsForScore(score));
  });
});

describe("walkability component scoring", () => {
  it("category score rewards nearness first, then choice with diminishing returns", () => {
    expect(categoryScore(100, 5)).toBeGreaterThan(0.95);
    expect(categoryScore(300, 1)).toBeCloseTo(0.72 + 0.28 * (1 - Math.exp(-0.4)), 5);
    expect(categoryScore(800, 1)).toBeLessThan(categoryScore(300, 1));
    expect(categoryScore(1100, 0)).toBe(0);
    expect(categoryScore(Infinity, 0)).toBe(0);
    // The second and tenth shop add less than the first.
    const first = categoryScore(200, 1) - categoryScore(200, 0);
    const tenth = categoryScore(200, 10) - categoryScore(200, 9);
    expect(tenth).toBeLessThan(first / 5);
  });

  it("destinations score is 100 only with every category close and plentiful", () => {
    const near = Object.fromEntries(
      ["food", "cafe", "health", "school", "park", "community", "retail"].map((c) => [c, 100]));
    const many = Object.fromEntries(Object.keys(near).map((c) => [c, 10]));
    const none = Object.fromEntries(Object.keys(near).map((c) => [c, Infinity]));
    const zero = Object.fromEntries(Object.keys(near).map((c) => [c, 0]));
    expect(destinationsScore(near, many)).toBeGreaterThan(99);
    expect(destinationsScore(none, zero)).toBe(0);
  });

  it("connectivity needs intersections; a fine grid beats a sparse one", () => {
    expect(connectivityScore(0, 0)).toBe(0);
    // ~100 intersections/km² and 200 m blocks: near full.
    expect(connectivityScore(200, 40000)).toBeGreaterThan(90);
    // ~15/km² and 500 m blocks: low.
    expect(connectivityScore(30, 15000)).toBeLessThan(35);
    expect(connectivityScore(100, 25000)).toBeGreaterThan(connectivityScore(40, 25000));
  });

  it("transport values mode, frequency and distance in that order", () => {
    const train = transportStopScore("train", 6, 300);
    const tram = transportStopScore("tram", 6, 300);
    const bus = transportStopScore("bus", 6, 300);
    expect(train).toBeGreaterThan(tram);
    expect(tram).toBeGreaterThan(bus);
    expect(transportStopScore("tram", 12, 300)).toBeGreaterThan(transportStopScore("tram", 2, 300));
    expect(transportStopScore("tram", 6, 200)).toBeGreaterThan(transportStopScore("tram", 6, 900));
    expect(transportStopScore("bus", 6, 1200)).toBe(0);
    expect(transportStopScore("train", 6, 1700)).toBe(0);
    // An hourly bus at the door still counts for something.
    expect(transportStopScore("bus", 1, 100)).toBeGreaterThan(25);
  });

  it("density is a log scale from rural to apartment blocks", () => {
    expect(densityScore(0)).toBe(0);
    expect(densityScore(5)).toBeLessThan(5);
    expect(densityScore(25)).toBeGreaterThan(35);
    expect(densityScore(25)).toBeLessThan(60);
    expect(densityScore(150)).toBe(100);
    expect(densityScore(400)).toBe(100);
  });

  it("park access fades with network distance", () => {
    expect(parkScore(100)).toBe(100);
    expect(parkScore(400)).toBe(70);
    expect(parkScore(800)).toBe(40);
    expect(parkScore(1400)).toBe(0);
    expect(parkScore(Infinity)).toBe(0);
  });

  it("sliver suburbs get their exact SA1 area share, not a sampled zero", () => {
    // Gisborne's published polygon: 1.06 ha inside SA1 21002123220
    // (16.7727 km², 435 residents in 2021). The 12x12 sampling grid
    // steps over it; the exact share assigns about 0.3 residents —
    // honestly not rated, but not a measured zero either.
    const share = sliverShare(10_682, 16.7727);
    expect(share * 435).toBeGreaterThan(0);
    expect(share * 435).toBeLessThan(1);
    expect(sliverShare(0, 16.7727)).toBe(0);
    expect(sliverShare(10_682, 0)).toBe(0);
    expect(SLIVER_SUBURB_MAX_M2).toBeGreaterThan(10_682);
    // A 100 m x 100 m square near Gisborne measures about 1 ha.
    const dLat = 100 / 110_540;
    const dLng = 100 / 88_000;
    const square = {
      type: "Polygon",
      coordinates: [[
        [144.565, -37.553], [144.565 + dLng, -37.553],
        [144.565 + dLng, -37.553 + dLat], [144.565, -37.553 + dLat],
        [144.565, -37.553],
      ]],
    };
    expect(polygonAreaM2(square)).toBeGreaterThan(9_000);
    expect(polygonAreaM2(square)).toBeLessThan(11_000);
  });

  it("total is the weighted mean of the components", () => {
    const all = { destinations: 100, connectivity: 100, transport: 100, density: 100, park: 100 };
    expect(totalScore(all)).toBe(100);
    expect(totalScore({ ...all, destinations: 0 })).toBe(55);
    expect(totalScore({ destinations: 0, connectivity: 0, transport: 0, density: 0, park: 0 })).toBe(0);
  });
});
