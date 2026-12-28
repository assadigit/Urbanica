import { beforeEach, describe, expect, it } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import {
	emptyHierarchy,
	loadDetail,
	loadHierarchy,
	loadMapData,
	loadOpening,
	type MapData,
} from "./data";
import {
	fixtureCentralCity,
	fixtureCentralPrecincts,
	fixtureLgas,
	fixtureMetroBoundary,
	fixtureRegionalContext,
	fixtureStrategicCentres,
} from "./fixtures";
import {
        sampleParks,
        sampleStreets,
        sampleSuburbs,
        sampleWater,
} from "./sample";

// the shared core loader caches successful parses for the whole app;
// every case here stubs fetch differently, so start each one clean
beforeEach(() => {
        __resetDataLoaderForTests();
});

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
                                stations: true,
                        });
                        expect(data.suburbs?.features.length).toBeGreaterThan(0);
                        expect(data.streetTiles).toBeNull();
                        expect(data.streets?.features.length).toBeGreaterThan(0);
                        // no stations file: an empty collection, not a crash
                        expect(data.stations).not.toBeNull();
                        expect(data.stations?.features.length).toBe(0);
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
                                stations: true,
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

        it("shares the suburbs download through the core loader (REQUEST C-2)", async () => {
                const original = globalThis.fetch;
                let calls = 0;
                globalThis.fetch = (async (url: RequestInfo | URL) => {
                        if (url.toString().endsWith("suburbs.geojson")) {
                                calls += 1;
                                return new Response(JSON.stringify(sampleSuburbs), {
                                        status: 200,
                                });
                        }
                        return new Response("not found", { status: 404 });
                }) as typeof fetch;
                try {
                        const [first, second] = await Promise.all([
                                loadOpening(),
                                loadMapData(),
                        ]);
                        expect(calls).toBe(1);
                        expect(first.suburbs).toBe(second.suburbs);
                } finally {
                        globalThis.fetch = original;
                }
        });
});

describe("phased loading (opening first, detail behind)", () => {
        const fetchNotFound = (): typeof globalThis.fetch =>
                (async () => new Response("not found", { status: 404 })) as typeof fetch;

        it("loadOpening returns only the suburbs and its stand-in flag", async () => {
                const original = globalThis.fetch;
                globalThis.fetch = fetchNotFound();
                try {
                        const opening = await loadOpening();
                        expect(opening.standIn).toBe(true);
                        expect(opening.suburbs.features.length).toBeGreaterThan(0);
                        expect(Object.keys(opening)).toEqual(["suburbs", "standIn"]);
                } finally {
                        globalThis.fetch = original;
                }
        });

        it("loadDetail returns water, parks, streets and stations", async () => {
                const original = globalThis.fetch;
                globalThis.fetch = fetchNotFound();
                try {
                        const detail = await loadDetail();
                        expect(detail.standIn).toEqual({
                                water: true,
                                parks: true,
                                streets: true,
                                stations: true,
                        });
                        expect(detail.water.features.length).toBeGreaterThan(0);
                        expect(detail.parks.features.length).toBeGreaterThan(0);
                        expect(detail.stations.features.length).toBe(0);
                } finally {
                        globalThis.fetch = original;
                }
        });

        it("loads B's stations file and keeps it when valid", async () => {
                const original = globalThis.fetch;
                const stations = {
                        type: "FeatureCollection",
                        features: [
                                {
                                        type: "Feature",
                                        properties: { name: "Flinders Street", class: "station" },
                                        geometry: { type: "Point", coordinates: [144.96648, -37.81842] },
                                },
                                {
                                        type: "Feature",
                                        properties: { name: "Southern Cross", class: "station" },
                                        geometry: { type: "Point", coordinates: [144.95248, -37.81842] },
                                },
                        ],
                };
                globalThis.fetch = (async (url: RequestInfo | URL) =>
                        url.toString().endsWith("/data/stations.geojson")
                                ? new Response(JSON.stringify(stations), {
                                                status: 200,
                                                headers: { "Content-Type": "application/geo+json" },
                                        })
                                : new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const detail = await loadDetail();
                        expect(detail.standIn.stations).toBe(false);
                        expect(detail.stations?.features.length).toBe(2);
                } finally {
                        globalThis.fetch = original;
                }
        });

        it.each([
                [
                        "non-point geometry",
                        {
                                type: "FeatureCollection",
                                features: [
                                        {
                                                type: "Feature",
                                                properties: { name: "Not a point" },
                                                geometry: {
                                                        type: "Polygon",
                                                        coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]],
                                                },
                                        },
                                ],
                        },
                ],
                [
                        "missing name",
                        {
                                type: "FeatureCollection",
                                features: [
                                        {
                                                type: "Feature",
                                                properties: {},
                                                geometry: { type: "Point", coordinates: [1, 2] },
                                        },
                                ],
                        },
                ],
        ])("rejects unusable stations (%s) and keeps the stand-in empty", async (_name, bad) => {
                const original = globalThis.fetch;
                globalThis.fetch = (async (url: RequestInfo | URL) =>
                        url.toString().endsWith("/data/stations.geojson")
                                ? new Response(JSON.stringify(bad), { status: 200 })
                                : new Response("not found", { status: 404 })) as typeof fetch;
                try {
                        const detail = await loadDetail();
                        expect(detail.standIn.stations).toBe(true);
                        expect(detail.stations?.features.length).toBe(0);
                } finally {
                        globalThis.fetch = original;
                }
        });
});

describe("fail-closed geographic datasets (CONTRACTS §1)", () => {
	const respond = (body: unknown) => async () =>
		new Response(JSON.stringify(body), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});

	it("leaves every hierarchy slot null when the files are missing", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async () => new Response("not found", { status: 404 })) as typeof fetch;
		try {
			const hierarchy = await loadHierarchy();
			expect(hierarchy).toEqual(emptyHierarchy());
			expect((await loadDetail()).regionalContext).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});

	it("keeps valid files and never substitutes for malformed ones", async () => {
		const original = globalThis.fetch;
		const badLgas = { ...fixtureLgas, features: [{ type: "Feature", properties: { lgaId: "x" }, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }] };
		globalThis.fetch = (async (url: RequestInfo | URL) => {
			const path = url.toString();
			if (path.endsWith("/data/lgas.geojson")) return respond(badLgas)();
			if (path.endsWith("/data/metro-boundary.geojson")) return respond(fixtureMetroBoundary)();
			if (path.endsWith("/data/strategic-centres.geojson")) return respond(fixtureStrategicCentres)();
			return new Response("not found", { status: 404 });
		}) as typeof fetch;
		try {
			const hierarchy = await loadHierarchy();
			expect(hierarchy.lgas).toBeNull();
			expect(hierarchy.metroBoundary?.features).toHaveLength(1);
			expect(hierarchy.strategicCentres?.features).toHaveLength(11);
			expect(hierarchy.centralCity).toBeNull();
			expect(hierarchy.centralPrecincts).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});

	it("accepts the synthetic fixtures as shape-conformant and rejects a two-feature perimeter", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async (url: RequestInfo | URL) => {
			const path = url.toString();
			const map: Record<string, unknown> = {
				"/data/lgas.geojson": fixtureLgas,
				"/data/metro-boundary.geojson": { ...fixtureMetroBoundary, features: [...fixtureMetroBoundary.features, ...fixtureMetroBoundary.features] },
				"/data/central-city-context.geojson": fixtureCentralCity,
				"/data/central-precincts.geojson": fixtureCentralPrecincts,
				"/data/regional-context-lgas.geojson": fixtureRegionalContext,
			};
			for (const [suffix, body] of Object.entries(map))
				if (path.endsWith(suffix)) return respond(body)();
			return new Response("not found", { status: 404 });
		}) as typeof fetch;
		try {
			const hierarchy = await loadHierarchy();
			expect(hierarchy.lgas?.features).toHaveLength(31);
			expect(hierarchy.metroBoundary).toBeNull();
			expect(hierarchy.centralCity?.features).toHaveLength(1);
			expect(hierarchy.centralPrecincts?.features).toHaveLength(4);
			expect((await loadDetail()).regionalContext?.features).toHaveLength(12);
		} finally {
			globalThis.fetch = original;
		}
	});
});
