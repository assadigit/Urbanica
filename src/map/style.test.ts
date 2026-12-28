import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { stationsSourceId } from "../layers/stations";
import { suburbsSourceId } from "../layers/suburbs";
import { loadMapData, type MapData, type StreetTiles } from "./data";
import { sampleStreets, sampleSuburbs, sampleWater } from "./sample";
import { buildStyle, layerOrder } from "./style";
import { theme } from "./theme";

const stations: FeatureCollection = {
        type: "FeatureCollection",
        features: [
            {
                type: "Feature",
                properties: { name: "Flinders Street", class: "station" },
                geometry: { type: "Point", coordinates: [144.96648, -37.81842] },
            },
        ],
};

const data: MapData = {
        suburbs: sampleSuburbs,
        water: sampleWater,
        parks: {
                type: "FeatureCollection",
                features: [],
        } satisfies FeatureCollection,
        streets: sampleStreets,
        streetTiles: null,
        stations,
        standIn: {
                suburbs: true,
                water: true,
                parks: true,
                streets: true,
                stations: true,
        },
};

const tiles: StreetTiles = {
        template: "/data/streets/{z}/{x}/{y}.pbf",
        sourceLayer: "streets",
        bounds: [144.9405, -37.8358, 144.9758, -37.8015],
        minzoom: 13,
        maxzoom: 16,
};

describe("buildStyle", () => {
        const style = buildStyle(data);

        it("has the five GeoJSON sources and no tiles or glyphs (sample mode)", () => {
                expect(Object.keys(style.sources ?? {}).sort()).toEqual([
                        "parks",
                        "stations",
                        "streets",
                        "suburbs",
                        "water",
                ]);
                for (const source of Object.values(style.sources ?? {})) {
                        expect(source.type).toBe("geojson");
                }
                expect(style.glyphs).toBeUndefined();
        });

        it("promotes suburbId so feature-state can key on it", () => {
                const source = style.sources?.[suburbsSourceId];
                expect(source).toBeDefined();
                expect(source?.type === "geojson" && source.promoteId).toBe("suburbId");
        });

        it("keeps the drawing order: land, water, parks, tints, streets, stations, blue outline", () => {
                expect(layerOrder().indexOf("suburbs-outline")).toBeLessThan(
                        layerOrder().indexOf("water-fill"),
                );
                expect(layerOrder().indexOf("parks-fill")).toBeLessThan(
                        layerOrder().indexOf("suburbs-hover"),
                );
                expect(layerOrder().indexOf("suburbs-selected")).toBeLessThan(
                        layerOrder().indexOf("streets-casing"),
                );
                expect(layerOrder().indexOf("streets-line")).toBeLessThan(
                        layerOrder().indexOf("stations-dot"),
                );
                expect(layerOrder().at(-1)).toBe("suburbs-selected-outline");
                expect(style.layers.map((layer) => layer.id)).toEqual(layerOrder());
        });

        it("hides street detail until zoom 14 (the opening view stays calm)", () => {
                const street = style.layers.find((layer) => layer.id === "streets-line");
                expect(street?.minzoom).toBe(14);
        });

        it("shows station dots from zoom 14 together with the streets", () => {
                const dot = style.layers.find((layer) => layer.id === "stations-dot");
                expect(dot?.minzoom).toBe(14);
                expect(dot?.type).toBe("circle");
        });

        it("uses the spec accent for the selection outline", () => {
                const outline = style.layers.find(
                        (layer) => layer.id === "suburbs-selected-outline",
                );
                expect(
                        outline?.type === "line" && outline.paint && "line-color" in outline.paint
                                ? outline.paint["line-color"]
                                : undefined,
                ).toBe(theme.accent);
        });
});

describe("buildStyle with B's street tiles", () => {
        const style = buildStyle({ ...data, streets: null, streetTiles: tiles });

        it("swaps the street source for a bounded vector source", () => {
                const source = style.sources?.streets;
                expect(source?.type).toBe("vector");
                if (source?.type !== "vector") return;
                expect(source.tiles).toEqual(["/data/streets/{z}/{x}/{y}.pbf"]);
                // bounds must be on the source so no tile outside the CBD box
                // is ever requested (the SPA fallback answers 200 HTML)
                expect(source.bounds).toEqual([
                        144.9405, -37.8358, 144.9758, -37.8015,
                ]);
                expect(source.minzoom).toBe(13);
                expect(source.maxzoom).toBe(16);
        });

        it("puts the source layer on the street line layers only", () => {
                for (const id of ["streets-casing", "streets-line"]) {
                        const layer = style.layers.find((l) => l.id === id);
                        expect(
                                layer?.type === "line" && layer["source-layer"],
                        ).toBe("streets");
                }
                const withoutSourceLayer = style.layers.filter(
                        (layer) => (layer as { source?: string }).source !== "streets",
                );
                expect(withoutSourceLayer.length).toBeGreaterThan(0);
                for (const layer of withoutSourceLayer) {
                        expect((layer as { "source-layer"?: string })["source-layer"]).toBeUndefined();
                }
        });

        it("keeps the same drawing order in tile mode", () => {
                expect(style.layers.map((layer) => layer.id)).toEqual(
                        layerOrder("streets"),
                );
        });
});

describe("buildStyle while the detail phase is still in flight", () => {
        const openingOnly: MapData = {
                suburbs: sampleSuburbs,
                water: null,
                parks: null,
                streets: null,
                streetTiles: null,
                stations: null,
                standIn: {
                        suburbs: false,
                        water: false,
                        parks: false,
                        streets: false,
                        stations: false,
                },
        };

        it("omits the detail sources and layers until their data arrives", () => {
                const style = buildStyle(openingOnly);
                expect(Object.keys(style.sources ?? {}).sort()).toEqual([
                        "streets",
                        "suburbs",
                ]);
                expect(style.layers.map((layer) => layer.id)).not.toContain(
                        "water-fill",
                );
                expect(style.layers.map((layer) => layer.id)).not.toContain(
                        "parks-fill",
                );
                expect(style.layers.map((layer) => layer.id)).not.toContain(
                        "stations-dot",
                );
                // the street source stays present (empty GeoJSON) so the later
                // vector swap is a plain source diff
                expect(style.sources?.streets?.type).toBe("geojson");
                expect(style.layers.at(-1)?.id).toBe("suburbs-selected-outline");
        });

        it("adds the detail layers once the same style gets full data", () => {
                const before = buildStyle(openingOnly).layers.map((l) => l.id);
                const after = buildStyle(data).layers.map((l) => l.id);
                // every opening layer survives the diff (pure additions only)
                for (const id of before) {
                        expect(after).toContain(id);
                }
                expect(after).toContain("water-fill");
                expect(after).toContain("parks-fill");
                expect(after).toContain("stations-dot");
                expect(after.length).toBeGreaterThan(before.length);
        });
});

describe("style loads with the async loader too", () => {
        it("builds from loadMapData output", async () => {
                const original = globalThis.fetch;
                globalThis.fetch = (async () =>
                        new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const loaded = await loadMapData();
                        const style = buildStyle(loaded);
                        expect(style.layers.length).toBeGreaterThan(5);
                        // stations are the stand-in empty collection here
                        expect(style.sources?.[stationsSourceId]).toBeDefined();
                } finally {
                        globalThis.fetch = original;
                }
        });
});
