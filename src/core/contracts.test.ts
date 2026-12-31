import { describe, expect, it } from "vitest";
import { TILES, detailTilesMeta, rentData, shoppingIndex, suburbContent, transitMeta } from "./contracts";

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

/** The shape of orchestrator/CONTRACTS-DETAIL.md §1 — the example mirrors the
 * fixture copy in tests/fixtures/detail-tiles/detail.json. */
const detailFixture = {
  bounds: [144.444, -38.5, 146.193, -37.402],
  minzoom: 14,
  maxzoom: 15,
  layers: ["roads", "pois", "water", "landuse"],
  tiles: 24,
  bytes: 262144,
  largestTileBytes: 40960,
  generated: "2026-12-29T12:00:00.000Z",
  source: {
    name: "OpenStreetMap via the Protomaps daily build",
    url: "https://build.protomaps.com/20261228.pmtiles",
    dataDate: "2026-12-28",
    licence: "Open Database Licence 1.0",
  },
  buildScript: "scripts/data/build-detail-tiles.mjs",
} as const;

describe("detailTilesMeta contract (map-detail round)", () => {
  it("accepts the contract's example", () => {
    expect(detailTilesMeta.safeParse(detailFixture).success).toBe(true);
  });

  it("rejects any zoom other than 14 and 15", () => {
    expect(detailTilesMeta.safeParse({ ...detailFixture, minzoom: 13 }).success).toBe(false);
    expect(detailTilesMeta.safeParse({ ...detailFixture, maxzoom: 16 }).success).toBe(false);
  });

  it("rejects a four-number bounds, a missing buildScript and a non-ISO stamp", () => {
    expect(detailTilesMeta.safeParse({ ...detailFixture, bounds: [144.4, -38.5, 146.1] }).success).toBe(false);
    const noScript = { ...detailFixture } as Record<string, unknown>;
    delete noScript.buildScript;
    expect(detailTilesMeta.safeParse(noScript).success).toBe(false);
    expect(detailTilesMeta.safeParse({ ...detailFixture, generated: "29 December 2026" }).success).toBe(false);
  });

  it("rejects disordered bounds — west must be less than east, south less than north (B REQUEST §7.4)", () => {
    expect(detailTilesMeta.safeParse({ ...detailFixture, bounds: [146.1, -38.5, 144.4, -37.4] }).success).toBe(false);
    expect(detailTilesMeta.safeParse({ ...detailFixture, bounds: [144.4, -37.4, 146.1, -38.5] }).success).toBe(false);
  });

  it("rejects source metadata without name, url, dataDate or licence", () => {
    for (const key of ["name", "url", "dataDate", "licence"] as const) {
      const source = { ...detailFixture.source } as Record<string, unknown>;
      delete source[key];
      expect(detailTilesMeta.safeParse({ ...detailFixture, source }).success).toBe(false);
    }
  });
});

describe("transitMeta contract (map-detail round)", () => {
  const transitFixture = {
    generated: "2026-12-29T12:00:00.000Z",
    gtfsRelease: "14 November 2026",
    licence: "CC BY 4.0",
    counts: { train: 18, tram: 24, bus: 540 },
  } as const;

  it("accepts the contract's example", () => {
    expect(transitMeta.safeParse(transitFixture).success).toBe(true);
  });

  it("rejects a missing release, licence or mode count", () => {
    for (const key of ["gtfsRelease", "licence", "counts"] as const) {
      const broken = { ...transitFixture } as Record<string, unknown>;
      delete broken[key];
      expect(transitMeta.safeParse(broken).success).toBe(false);
    }
    expect(transitMeta.safeParse({ ...transitFixture, counts: { train: 18, tram: 24 } }).success).toBe(false);
  });
});

describe("shoppingIndex contract (map-detail round)", () => {
  const indexFixture = {
    generated: "2026-12-29T12:00:00.000Z",
    categories: ["market", "major supermarket"],
    stores: [
      { category: "market", chain: null, name: "Footscray Market", kind: "market", lng: 144.90208, lat: -37.80059, suburb: "FOOTSCRAY" },
      { category: "major supermarket", chain: "Coles", name: "Coles", kind: "supermarket", lng: 144.56576, lat: -37.68568, suburb: "MELTON WEST" },
    ],
  } as const;

  it("accepts the contract's example, with a null chain for independents", () => {
    expect(shoppingIndex.safeParse(indexFixture).success).toBe(true);
  });

  it("rejects a store without coordinates or a name", () => {
    const noLng = indexFixture.stores.map((s) => ({ ...s })) as Array<Record<string, unknown>>;
    delete noLng[0].lng;
    expect(shoppingIndex.safeParse({ ...indexFixture, stores: noLng }).success).toBe(false);
    const noName = indexFixture.stores.map((s) => ({ ...s })) as Array<Record<string, unknown>>;
    delete noName[1].name;
    expect(shoppingIndex.safeParse({ ...indexFixture, stores: noName }).success).toBe(false);
  });

  it("rejects an index without categories or the generated stamp", () => {
    for (const key of ["generated", "categories", "stores"] as const) {
      const broken = { ...indexFixture } as Record<string, unknown>;
      delete broken[key];
      expect(shoppingIndex.safeParse(broken).success).toBe(false);
    }
  });
});
