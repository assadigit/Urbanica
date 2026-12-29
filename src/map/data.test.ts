import { beforeEach, describe, expect, it } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import {
	emptyHierarchy,
	loadDetail,
	loadHierarchy,
	loadDetailTiles,
	loadMapData,
	loadOpening,
	loadShopping,
	loadTransitBus,
	loadTransitTrain,
	loadTransitTram,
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
import { sampleParks, sampleSuburbs, sampleWater } from "./sample";

// vitest runs this file in node; @types/node is not installed (package.json
// is orchestrator-owned), so the module's shape is declared here
// @ts-expect-error — no type definitions for "node:fs" in this project
import { readFileSync } from "node:fs";

/** The round's committed fixture (tests/fixtures/detail-tiles, contract §8). */
const FIXTURE = new URL("../../tests/fixtures/detail-tiles/", import.meta.url);
const readFixture = (path: string): string =>
	readFileSync(new URL(path, FIXTURE), "utf8");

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

	it("includes polygons for water and parks", () => {
		expect(
			sampleWater.features.some((f) => f.geometry?.type === "Polygon"),
		).toBe(true);
		expect(
			sampleWater.features.some((f) => f.geometry?.type === "LineString"),
		).toBe(true);
		expect(
			sampleParks.features.every((f) => f.geometry?.type === "Polygon"),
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
			});
			expect(data.suburbs?.features.length).toBeGreaterThan(0);
			// the detail tile set, the transit files and the shopping index
			// are fail-closed: no stand-in exists for any (contract §4)
			expect(data.detailTiles).toBeNull();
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
			});
			expect(data.detailTiles).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});

	it("loadMapData leaves the tile metadata to the camera watcher even when detail.json is served", async () => {
		// the metadata is LAZY since the opening-view gate (spec §7.4):
		// loadDetailTiles fetches it from zoom 13 (src/map/DetailLoader.tsx),
		// so a valid file on the wire must not reach loadMapData's result
		const original = globalThis.fetch;
		const requested: string[] = [];
		globalThis.fetch = (async (url: RequestInfo | URL) => {
			requested.push(url.toString());
			return url.toString().endsWith("/data/detail.json")
				? new Response(readFixture("detail.json"), {
						status: 200,
						headers: { "Content-Type": "application/json" },
					})
				: new Response("not found", { status: 404 });
		}) as typeof fetch;
		try {
			const data = await loadMapData();
			expect(data.detailTiles).toBeNull();
			expect(
				requested.some((url) => url.endsWith("/data/detail.json")),
				"loadMapData must not fetch detail.json — the lazy loader owns it",
			).toBe(false);
			// …and the lazy loader itself parses the same file
			expect(await loadDetailTiles()).toEqual({
				bounds: [144.8877, -37.9355, 144.9866, -37.7881],
				minzoom: 14,
				maxzoom: 15,
			});
		} finally {
			globalThis.fetch = original;
		}
	});

	const fixtureDetailJson = (): Record<string, unknown> =>
		JSON.parse(readFixture("detail.json")) as Record<string, unknown>;
	const withoutTileCount = (): Record<string, unknown> => {
		const rest = { ...fixtureDetailJson() };
		delete rest.tiles;
		return rest;
	};

	it.each([
		["wrong minzoom", { ...fixtureDetailJson(), minzoom: 13 }],
		["missing tile count", withoutTileCount()],
		["degenerate bounds", { ...fixtureDetailJson(), bounds: [1, 2, 1, 4] }],
	])("rejects unusable detail metadata (%s): no detail layers", async (_name, bad) => {
		const original = globalThis.fetch;
		globalThis.fetch = (async (url: RequestInfo | URL) =>
			url.toString().endsWith("/data/detail.json")
				? new Response(JSON.stringify(bad), { status: 200 })
				: new Response("not found", { status: 404 })) as typeof fetch;
		try {
			expect(await loadDetailTiles()).toBeNull();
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

describe("the transit line files (CONTRACTS-DETAIL §3) against the fixture", () => {
	/** Serves the fixture's three cut-outs at their real /data paths. */
	const serveFixtureTransit = (): typeof fetch =>
		(async (url: RequestInfo | URL) => {
			const path = url.toString();
			for (const kind of ["train", "tram", "bus"] as const)
				if (path.endsWith(`/data/transit/${kind}-lines.geojson`))
					return new Response(readFixture(`transit/${kind}-lines.geojson`), {
						status: 200,
						headers: { "Content-Type": "application/geo+json" },
					});
			return new Response("not found", { status: 404 });
		}) as typeof fetch;

	it("loads all three fixture cut-outs", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = serveFixtureTransit();
		try {
			const [train, tram, bus] = await Promise.all([
				loadTransitTrain(),
				loadTransitTram(),
				loadTransitBus(),
			]);
			expect(train?.features).toHaveLength(30);
			expect(tram?.features).toHaveLength(24);
			expect(bus?.features).toHaveLength(75);
		} finally {
			globalThis.fetch = original;
		}
	});

	it("keeps the operator on train lines (the V/Line dash rule reads it)", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = serveFixtureTransit();
		try {
			const train = await loadTransitTrain();
			const operators = new Set(
				train?.features.map((f) => f.properties?.operator),
			);
			expect([...operators].sort()).toEqual(["Metro", "V/Line"]);
		} finally {
			globalThis.fetch = original;
		}
	});

	it.each([
		["a train line without operator", "train", (bad: unknown) => JSON.parse(
			JSON.stringify(bad, (key, value) => (key === "operator" ? undefined : value)),
		)],
	] as const)(
		"rejects %s: the whole file stays off (fail-closed)",
		async (_name, kind, spoil) => {
			const original = globalThis.fetch;
			const good = JSON.parse(readFixture(`transit/${kind}-lines.geojson`));
			globalThis.fetch = (async (url: RequestInfo | URL) =>
				url.toString().endsWith(`/data/transit/${kind}-lines.geojson`)
					? new Response(JSON.stringify(spoil(good)), { status: 200 })
					: new Response("not found", { status: 404 })) as typeof fetch;
			try {
				expect(await loadTransitTrain()).toBeNull();
			} finally {
				globalThis.fetch = original;
			}
		},
	);

	it.each([
		["a colour without the #rrggbb shape", { colour: "green" }],
		["a missing name", { name: undefined }],
	])("rejects a tram file with %s", async (_name, spoil) => {
		const original = globalThis.fetch;
		const good = JSON.parse(readFixture("transit/tram-lines.geojson"));
		const bad = {
			...good,
			features: good.features.map((f: { properties: object }) => ({
				...f,
				properties: { ...f.properties, ...spoil },
			})),
		};
		globalThis.fetch = (async (url: RequestInfo | URL) =>
			url.toString().endsWith("/data/transit/tram-lines.geojson")
				? new Response(JSON.stringify(bad), { status: 200 })
				: new Response("not found", { status: 404 })) as typeof fetch;
		try {
			expect(await loadTransitTram()).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});

	it("rejects a point-geometry bus file and an HTML answer alike", async () => {
		const original = globalThis.fetch;
		const good = JSON.parse(readFixture("transit/bus-lines.geojson")) as {
			features: object[];
		};
		const bad = {
			...good,
			features: good.features.map((f, index: number) =>
				index === 0
					? { ...f, geometry: { type: "Point", coordinates: [1, 2] } }
					: f,
			),
		};
		let serveBad = true;
		globalThis.fetch = (async (url: RequestInfo | URL) => {
			if (!url.toString().endsWith("/data/transit/bus-lines.geojson"))
				return new Response("not found", { status: 404 });
			if (serveBad)
				return new Response(JSON.stringify(bad), { status: 200 });
			return new Response("<html>fallback</html>", {
				status: 200,
				headers: { "Content-Type": "text/html" },
			});
		}) as typeof fetch;
		try {
			expect(await loadTransitBus()).toBeNull();
			serveBad = false;
			expect(await loadTransitBus()).toBeNull();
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

	it("loadDetail returns the scenery only — no detail-set bytes at all", async () => {
		const original = globalThis.fetch;
		const requested: string[] = [];
		globalThis.fetch = (async (url: RequestInfo | URL) => {
			requested.push(url.toString());
			return new Response("not found", { status: 404 });
		}) as typeof fetch;
		try {
			const detail = await loadDetail();
			expect(detail.standIn).toEqual({
				water: true,
				parks: true,
			});
			expect(detail.water.features.length).toBeGreaterThan(0);
			expect(detail.parks.features.length).toBeGreaterThan(0);
			// the detail set is lazy (spec §7.4): the opening phases must not
			// touch detail.json, the line files, shopping.json or the sprite
			expect(
				requested.filter((url) =>
					/data\/detail|data\/transit|shopping/.test(url),
				),
			).toEqual([]);
		} finally {
			globalThis.fetch = original;
		}
	});
});

describe("loadShopping (lazy from zoom 14.6, src/map/DetailLoader.tsx)", () => {
	it("flattens the fixture's shopping index into classed points", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async (url: RequestInfo | URL) =>
			url.toString().endsWith("/data/shopping.json")
				? new Response(readFixture("shopping.json"), {
						status: 200,
						headers: { "Content-Type": "application/json" },
					})
				: new Response("not found", { status: 404 })) as typeof fetch;
		try {
			const shopping = await loadShopping();
			expect(shopping).not.toBeNull();
			expect(shopping?.features.length).toBe(281);
			const classes = new Set(
				shopping?.features.map((f) => f.properties?.class),
			);
			// the fixture holds owner-named chains (Costco), pinned and
			// ordinary markets, greengrocers, supermarkets and op shops
			expect(classes.has("owner")).toBe(true);
			expect(classes.has("market")).toBe(true);
			expect(classes.has("supermarket")).toBe(true);
			expect(classes.has("opShop")).toBe(true);
			// the pinned Footscray Market is owner-named (contract §2)
			const footscray = shopping?.features.find(
				(f) => f.properties?.name === "Footscray Market",
			);
			expect(footscray?.properties?.class).toBe("owner");
			// chains carry their sprite slug, independents do not
			const costco = shopping?.features.find(
				(f) => f.properties?.chain === "Costco",
			);
			expect(costco?.properties?.logo).toBe("costco");
			const independent = shopping?.features.find(
				(f) => f.properties?.chain === null,
			);
			expect(independent?.properties?.logo).toBeUndefined();
		} finally {
			globalThis.fetch = original;
		}
	});

	it.each([
		["a store without a name", { name: undefined }],
		["a store with a bad longitude", { lng: "east" }],
	])("rejects a shopping index with %s (fail-closed)", async (_name, spoil) => {
		const original = globalThis.fetch;
		const good = JSON.parse(readFixture("shopping.json"));
		const bad = {
			...good,
			stores: good.stores.map((store: object, index: number) =>
				index === 0 ? { ...store, ...spoil } : store,
			),
		};
		globalThis.fetch = (async (url: RequestInfo | URL) =>
			url.toString().endsWith("/data/shopping.json")
				? new Response(JSON.stringify(bad), { status: 200 })
				: new Response("not found", { status: 404 })) as typeof fetch;
		try {
			expect(await loadShopping()).toBeNull();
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
