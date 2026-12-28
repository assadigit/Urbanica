import { describe, expect, it } from "vitest";
import { TILES, suburbContent } from "./contracts";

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
