import { describe, expect, it } from "vitest";
import { loadMapData, type MapData } from "./data";
import {
        sampleParks,
        sampleStreets,
        sampleSuburbs,
        sampleWater,
} from "./sample";

describe("sample stand-in data", () => {
        it("gives every suburb the contract properties", () => {
                for (const feature of sampleSuburbs.features) {
                        expect(typeof feature.properties?.suburbId).toBe("string");
                        expect(typeof feature.properties?.name).toBe("string");
                        expect(typeof feature.properties?.inner).toBe("boolean");
                }
        });

        it("flags some suburbs inner and some outer", () => {
                const flags = sampleSuburbs.features.map((f) => f.properties?.inner);
                expect(flags).toContain(true);
                expect(flags).toContain(false);
        });

        it("includes polygons for water and parks, lines for streets", () => {
                expect(
                        sampleWater.features.some((f) => f.geometry?.type === "Polygon"),
                ).toBe(true);
                expect(
                        sampleWater.features.some((f) => f.geometry?.type === "LineString"),
                ).toBe(true);
                expect(
                        sampleParks.features.every((f) => f.geometry?.type === "Polygon"),
                ).toBe(true);
                expect(
                        sampleStreets.features.every((f) => f.geometry?.type === "LineString"),
                ).toBe(true);
        });
});

describe("loadMapData", () => {
        it("falls back to the samples when public/data is absent", async () => {
                const original = globalThis.fetch;
                globalThis.fetch = (async () =>
                        new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const data: MapData = await loadMapData();
                        expect(data.standIn).toEqual({
                                suburbs: true,
                                water: true,
                                parks: true,
                                streets: true,
                        });
                        expect(data.suburbs.features.length).toBeGreaterThan(0);
                        expect(data.streetTiles).toBeNull();
                        expect(data.streets?.features.length).toBeGreaterThan(0);
                } finally {
                        globalThis.fetch = original;
                }
        });

        it("falls back to the samples when the SPA fallback answers HTML for every /data path", async () => {
                const original = globalThis.fetch;
                globalThis.fetch = (async () =>
                        new Response("<!doctype html><html><body>app</body></html>", {
                                status: 200,
                                headers: { "Content-Type": "text/html" },
                        })) as typeof fetch;
                try {
                        const data = await loadMapData();
                        expect(data.standIn).toEqual({
                                suburbs: true,
                                water: true,
                                parks: true,
                                streets: true,
                        });
                        expect(data.streetTiles).toBeNull();
                } finally {
                        globalThis.fetch = original;
                }
        });

        it("uses B's vector street tiles when metadata.json is usable", async () => {
                const original = globalThis.fetch;
                const metadata = {
                        layer: "streets",
                        bounds: [144.9405, -37.8358, 144.9758, -37.8015],
                        label: "CBD and Southbank",
                        minzoom: 13,
                        maxzoom: 16,
                        tiles: 102,
                        bytes: 795767,
                        generated: "2026-12-28T12:28:32.081Z",
                        source: "OpenStreetMap (ODbL)",
                };
                globalThis.fetch = (async (url: RequestInfo | URL) =>
                        url.toString().endsWith("/data/streets/metadata.json")
                                ? new Response(JSON.stringify(metadata), {
                                                status: 200,
                                                headers: { "Content-Type": "application/json" },
                                        })
                                : new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const data = await loadMapData();
                        expect(data.standIn.streets).toBe(false);
                        expect(data.streets).toBeNull();
                        expect(data.streetTiles).toEqual({
                                template: "/data/streets/{z}/{x}/{y}.pbf",
                                sourceLayer: "streets",
                                bounds: [144.9405, -37.8358, 144.9758, -37.8015],
                                minzoom: 13,
                                maxzoom: 16,
                        });
                } finally {
                        globalThis.fetch = original;
                }
        });

        it("defaults tile zooms when metadata.json omits them", async () => {
                const original = globalThis.fetch;
                globalThis.fetch = (async (url: RequestInfo | URL) =>
                        url.toString().endsWith("/data/streets/metadata.json")
                                ? new Response(
                                                JSON.stringify({
                                                        layer: "streets",
                                                        bounds: [144.94, -37.83, 144.97, -37.8],
                                                }),
                                                { status: 200 },
                                        )
                                : new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const data = await loadMapData();
                        expect(data.streetTiles?.minzoom).toBe(13);
                        expect(data.streetTiles?.maxzoom).toBe(16);
                } finally {
                        globalThis.fetch = original;
                }
        });

        it.each([
                ["degenerate bounds", { layer: "streets", bounds: [1, 2, 1, 4] }],
                ["missing layer", { bounds: [1, 2, 3, 4] }],
                ["bounds not numbers", { layer: "streets", bounds: ["a", 2, 3, 4] }],
        ])("rejects unusable street metadata (%s) and keeps the stand-in", async (_name, bad) => {
                const original = globalThis.fetch;
                globalThis.fetch = (async (url: RequestInfo | URL) =>
                        url.toString().endsWith("/data/streets/metadata.json")
                                ? new Response(JSON.stringify(bad), { status: 200 })
                                : new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const data = await loadMapData();
                        expect(data.standIn.streets).toBe(true);
                        expect(data.streetTiles).toBeNull();
                        expect(data.streets?.features.length).toBeGreaterThan(0);
                } finally {
                        globalThis.fetch = original;
                }
        });

        it("rejects suburb files without contract properties", async () => {
                const original = globalThis.fetch;
                const badSuburbs = {
                        type: "FeatureCollection",
                        features: [
                                {
                                        type: "Feature",
                                        properties: { name: "No id here" },
                                        geometry: {
                                                type: "Polygon",
                                                coordinates: [
                                                        [
                                                                [0, 0],
                                                                [1, 0],
                                                                [1, 1],
                                                                [0, 0],
                                                        ],
                                                ],
                                        },
                                },
                        ],
                };
                globalThis.fetch = (async (url: RequestInfo | URL) =>
                        url.toString().endsWith("suburbs.geojson")
                                ? new Response(JSON.stringify(badSuburbs), {
                                                status: 200,
                                                headers: { "Content-Type": "application/json" },
                                        })
                                : new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const data = await loadMapData();
                        expect(data.standIn.suburbs).toBe(true);
                } finally {
                        globalThis.fetch = original;
                }
        });
});
