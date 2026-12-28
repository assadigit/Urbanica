import { describe, expect, it } from "vitest";
import { TILES, rentData, suburbContent } from "./contracts";

const placeholder = { status: "placeholder" } as const;
const placeholderTiles = () =>
  Object.fromEntries(TILES.map((tile) => [tile, placeholder]));

describe("suburbContent contract", () => {
  it("accepts a suburb with every field as placeholder", () => {
    const content = {
      suburbId: "carlton",
      guideLine: placeholder,
      tiles: placeholderTiles(),
    };
    expect(suburbContent.safeParse(content).success).toBe(true);
  });

  it("accepts draft and verified fields that carry value, source and date", () => {
    const content = {
      suburbId: "melbourne",
      guideLine: {
        status: "verified",
        value: "Grid streets, lanes, finance and government",
        source: "https://example.com/melbourne",
        date: "2026-12-01",
      },
      tiles: { ...placeholderTiles(), transport: { status: "draft", value: "Trams loop the grid", source: "https://example.com/trams", date: "2026-12-02" } },
    };
    expect(suburbContent.safeParse(content).success).toBe(true);
  });

  it("rejects a draft or verified field without source and date", () => {
    const content = {
      suburbId: "carlton",
      guideLine: { status: "draft", value: "Cafes and terraces" },
      tiles: placeholderTiles(),
    };
    expect(suburbContent.safeParse(content).success).toBe(false);
  });

  it("rejects a guide line longer than 15 words", () => {
    const sixteenWords = Array.from({ length: 16 }, (_, i) => `word${i}`).join(" ");
    const content = {
      suburbId: "carlton",
      guideLine: { status: "draft", value: sixteenWords, source: "https://example.com", date: "2026-12-01" },
      tiles: placeholderTiles(),
    };
    expect(suburbContent.safeParse(content).success).toBe(false);
  });

  it("rejects a tile longer than 4 words", () => {
    const content = {
      suburbId: "carlton",
      guideLine: placeholder,
      tiles: { ...placeholderTiles(), lifestyle: { status: "draft", value: "One two three four five", source: "https://example.com", date: "2026-12-01" } },
    };
    expect(suburbContent.safeParse(content).success).toBe(false);
  });

  it("rejects a source that is not a URL and a date that is not an ISO date", () => {
    const badSource = {
      suburbId: "carlton",
      guideLine: { status: "draft", value: "Cafes and terraces", source: "not-a-url", date: "2026-12-01" },
      tiles: placeholderTiles(),
    };
    const badDate = {
      suburbId: "carlton",
      guideLine: { status: "draft", value: "Cafes and terraces", source: "https://example.com", date: "01/12/2026" },
      tiles: placeholderTiles(),
    };
    expect(suburbContent.safeParse(badSource).success).toBe(false);
    expect(suburbContent.safeParse(badDate).success).toBe(false);
  });

  it("rejects an unknown status and a missing tile", () => {
    const unknownStatus = {
      suburbId: "carlton",
      guideLine: { status: "final", value: "Cafes and terraces", source: "https://example.com", date: "2026-12-01" },
      tiles: placeholderTiles(),
    };
    const tiles = placeholderTiles();
    delete tiles.transport;
    const missingTile = { suburbId: "carlton", guideLine: placeholder, tiles };
    expect(suburbContent.safeParse(unknownStatus).success).toBe(false);
    expect(suburbContent.safeParse(missingTile).success).toBe(false);
  });
});

/** The shape of docs/PLAN.md §4.1 — the fixture is that example, verbatim. */
const rentFixture = {
  date: "2026-06-30",
  measure: "all-dwellings",
  source: "https://www.dffh.vic.gov.au/moving-annual-median-rent-suburb-and-town-june-quarter-2026",
  publisher: "Homes Victoria, Victorian Government",
  licence: "CC BY 4.0",
  generated: "2026-12-29T04:00:00.000Z",
  suburbs: { carlton: { median: 520, count: 611 } },
} as const;

describe("rentData contract", () => {
  it("accepts the §4.1 example", () => {
    expect(rentData.safeParse(rentFixture).success).toBe(true);
  });

  it("accepts the 2-bedroom-flat measure and a suburb without count", () => {
    const parsed = rentData.safeParse({
      ...rentFixture,
      measure: "2-bedroom-flat",
      suburbs: { "st-kilda": { median: 480 } },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.suburbs["st-kilda"].count).toBeUndefined();
  });

  it("rejects a measure outside the two report columns", () => {
    expect(rentData.safeParse({ ...rentFixture, measure: "median" }).success).toBe(false);
  });

  it("rejects a zero or negative median — a missing value is never written as zero", () => {
    expect(rentData.safeParse({ ...rentFixture, suburbs: { carlton: { median: 0, count: 611 } } }).success).toBe(false);
    expect(rentData.safeParse({ ...rentFixture, suburbs: { carlton: { median: -520 } } }).success).toBe(false);
  });

  it("rejects a zero or negative count", () => {
    expect(rentData.safeParse({ ...rentFixture, suburbs: { carlton: { median: 520, count: 0 } } }).success).toBe(false);
    expect(rentData.safeParse({ ...rentFixture, suburbs: { carlton: { median: 520, count: -1 } } }).success).toBe(false);
  });

  it("rejects a non-https source, a non-ISO date and a non-ISO generated stamp", () => {
    expect(rentData.safeParse({ ...rentFixture, source: "http://www.dffh.vic.gov.au/report" }).success).toBe(false);
    expect(rentData.safeParse({ ...rentFixture, date: "June 2026" }).success).toBe(false);
    expect(rentData.safeParse({ ...rentFixture, generated: "2026-12-29 04:00" }).success).toBe(false);
  });

  it("rejects a missing publisher, licence or suburbs record", () => {
    for (const key of ["publisher", "licence", "suburbs"] as const) {
      const broken = { ...rentFixture } as Record<string, unknown>;
      delete broken[key];
      expect(rentData.safeParse(broken).success).toBe(false);
    }
  });
});
