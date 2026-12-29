import { beforeEach, describe, expect, it } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { DATA, type TransitMode } from "../core/contracts";
import { emptyHierarchy, loadDetail, loadHierarchy, loadMapData, loadOpening, loadTransitLines, TRANSIT_MIN_ZOOM, transitDue, type MapData } from "./data";
import { fixtureCentralCity, fixtureCentralPrecincts, fixtureLgas, fixtureMetroBoundary, fixtureRegionalContext } from "./fixtures";
import { sampleParks, sampleSuburbs, sampleWater } from "./sample";

// the shared core loader caches successful parses for the whole app;
// every case here stubs fetch differently, so start each one clean
beforeEach(() => {
	__resetDataLoaderForTests();
});

const fetchNotFound = (): typeof globalThis.fetch =>
	(async () => new Response("not found", { status: 404 })) as typeof fetch;
const respond = (body: unknown) => async () =>
	new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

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
		expect(sampleWater.features.some((f) => f.geometry?.type === "Polygon")).toBe(true);
		expect(sampleParks.features.every((f) => f.geometry?.type === "Polygon")).toBe(true);
	});
});

describe("loadMapData", () => {
	it("falls back to the samples when public/data is absent", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = fetchNotFound();
		try {
			const data: MapData = await loadMapData();
			expect(data.standIn).toEqual({ suburbs: true, water: true, parks: true });
			expect(data.suburbs?.features.length).toBeGreaterThan(0);
			// fail-closed: no detail set, no transit, nothing substituted
			expect(data.detailTiles).toBeNull();
			expect(data.transit).toEqual({ train: null, tram: null, bus: null });
		} finally {
			globalThis.fetch = original;
		}
	});

	it("falls back to the samples when the SPA fallback answers HTML for every /data path", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async () =>
			new Response("<!doctype html><html><body>app</body></html>", { status: 200, headers: { "Content-Type": "text/html" } })) as typeof fetch;
		try {
			const data = await loadMapData();
			expect(data.standIn).toEqual({ suburbs: true, water: true, parks: true });
			expect(data.detailTiles).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});

	it("rejects suburb files without contract properties", async () => {
		const original = globalThis.fetch;
		const badSuburbs = { type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "No id here" }, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }] };
		globalThis.fetch = (async (url: RequestInfo | URL) =>
			url.toString().endsWith("suburbs.geojson") ? respond(badSuburbs)() : new Response("not found", { status: 404 })) as typeof fetch;
		try {
			expect((await loadMapData()).standIn.suburbs).toBe(true);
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
				return new Response(JSON.stringify(sampleSuburbs), { status: 200 });
			}
			return new Response("not found", { status: 404 });
		}) as typeof fetch;
		try {
			const [first, second] = await Promise.all([loadOpening(), loadMapData()]);
			expect(calls).toBe(1);
			expect(first.suburbs).toBe(second.suburbs);
		} finally {
			globalThis.fetch = original;
		}
	});
});

describe("phased loading (opening first, detail behind)", () => {
	it("loadOpening returns only the suburbs and its stand-in flag", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = fetchNotFound();
		try {
			const opening = await loadOpening();
			expect(opening.standIn).toBe(true);
			expect(Object.keys(opening)).toEqual(["suburbs", "standIn"]);
		} finally {
			globalThis.fetch = original;
		}
	});

	it("loadDetail returns water and parks and no detail set while detail.json is missing", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = fetchNotFound();
		try {
			const detail = await loadDetail();
			expect(detail.standIn).toEqual({ water: true, parks: true });
			expect(detail.water.features.length).toBeGreaterThan(0);
			expect(detail.detailTiles).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});
});

/** The committed fixture's public/data/detail.json, reduced to the keys the map reads. */
const detailMeta = {
	bounds: [144.77783, -37.85751, 145.0415, -37.73597],
	minzoom: 14,
	maxzoom: 15,
	layers: ["water", "parks", "waterway", "roads", "rail", "stops", "landmarks", "shopping"],
	tiles: 13,
	fixture: true,
};
const serveMeta = (body: unknown, status = 200, type = "application/json") => async (url: RequestInfo | URL) =>
	url.toString().endsWith(DATA.detailMeta)
		? new Response(JSON.stringify(body), { status, headers: { "Content-Type": type } })
		: new Response("not found", { status: 404 });

describe("the detail set (CONTRACTS-DETAIL §1.1, §10)", () => {
	it("loads detail.json in phase 3 and shapes it for the source", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = serveMeta(detailMeta) as typeof fetch;
		try {
			expect((await loadDetail()).detailTiles).toEqual({
				template: "urbanica-tiles://detail/{z}/{x}/{y}.pbf",
				bounds: detailMeta.bounds,
				minzoom: 14,
				maxzoom: 15,
				layers: detailMeta.layers,
			});
		} finally {
			globalThis.fetch = original;
		}
	});

	it.each([
		["missing (404)", null, 404, "application/json"],
		["the SPA fallback's HTML", "<!doctype html>", 200, "text/html"],
		["not an object", [1, 2], 200, "application/json"],
		["bounds that span nothing", { ...detailMeta, bounds: [145, -37.8, 144.7, -37.7] }, 200, "application/json"],
		["bounds outside WGS84", { ...detailMeta, bounds: [144, -95, 145, -37] }, 200, "application/json"],
		["another minzoom", { ...detailMeta, minzoom: 13 }, 200, "application/json"],
		["another maxzoom", { ...detailMeta, maxzoom: 16 }, 200, "application/json"],
		["no layers", { ...detailMeta, layers: [] }, 200, "application/json"],
		["an unknown layer", { ...detailMeta, layers: [...detailMeta.layers, "contours"] }, 200, "application/json"],
		["a repeated layer", { ...detailMeta, layers: ["roads", "roads"] }, 200, "application/json"],
	])("fails closed for %s: null, no source and no layers", async (_name, body, status, type) => {
		const original = globalThis.fetch;
		globalThis.fetch = serveMeta(body, status, type) as typeof fetch;
		try {
			expect((await loadDetail()).detailTiles).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});

	it("keeps a set that lists fewer layers than the contract (each layer is gated on its own)", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = serveMeta({ ...detailMeta, layers: ["roads", "stops"] }) as typeof fetch;
		try {
			expect((await loadDetail()).detailTiles?.layers).toEqual(["roads", "stops"]);
		} finally {
			globalThis.fetch = original;
		}
	});
});

describe("lazy transit loading (CONTRACTS-DETAIL §6, §10)", () => {
	it("thresholds are the contract's", () => {
		expect(TRANSIT_MIN_ZOOM).toEqual({ train: 11, tram: 12.5, bus: 14.5 });
	});

	it.each([
		[9.6, true, []],
		[10.99, true, []],
		[11, true, ["train"]],
		[12, true, ["train"]],
		[12.5, true, ["train", "tram"]],
		[14.49, true, ["train", "tram"]],
		[14.5, true, ["train", "tram", "bus"]],
		[14.5 - 1e-9, true, ["train", "tram", "bus"]],
		[15, false, ["train", "tram"]],
		[12, false, ["train"]],
	])("at zoom %s with the switch %s the modes due are %j", (zoom, busRoutes, expected) => {
		expect(transitDue(zoom, busRoutes, new Set())).toEqual(expected);
	});

	it("never asks for a mode twice, and asks for buses once the switch comes on", () => {
		const requested = new Set<TransitMode>(["train", "tram"]);
		expect(transitDue(14.4, true, requested)).toEqual([]);
		expect(transitDue(15, false, requested)).toEqual([]);
		expect(transitDue(15, true, requested)).toEqual(["bus"]);
		expect(transitDue(15, true, new Set<TransitMode>(["train", "tram", "bus"]))).toEqual([]);
	});

	it("the opening view fetches no tile and no transit file", async () => {
		const original = globalThis.fetch;
		const urls: string[] = [];
		globalThis.fetch = (async (url: RequestInfo | URL) => {
			urls.push(url.toString());
			return new Response("not found", { status: 404 });
		}) as typeof fetch;
		try {
			await loadMapData();
		} finally {
			globalThis.fetch = original;
		}
		expect(urls.some((u) => u.includes("/data/detail/") || u.includes("/data/transit/"))).toBe(false);
		expect(urls.filter((u) => u.endsWith(DATA.detailMeta))).toHaveLength(1);
	});

	const trainFile = (feature: unknown) => ({ type: "FeatureCollection", features: [feature] });
	const vline = {
		type: "Feature",
		properties: { id: "train-vline-geelong", name: "Geelong", mode: "train", operator: "vline", routes: ["x"] },
		geometry: { type: "MultiLineString", coordinates: [[[144.9, -37.8], [144.96, -37.82]]] },
	};

	it("loads a mode's file and keeps it when it is valid", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async () => new Response(JSON.stringify(trainFile(vline)), { status: 200 })) as typeof fetch;
		try {
			expect((await loadTransitLines("train"))?.features).toHaveLength(1);
		} finally {
			globalThis.fetch = original;
		}
	});

	it.each([
		["missing", null],
		["not a collection", { type: "Feature", features: [] }],
		["empty", { type: "FeatureCollection", features: [] }],
		["another mode's line", trainFile({ ...vline, properties: { ...vline.properties, mode: "tram" } })],
		["a tram operator on a train", trainFile({ ...vline, properties: { ...vline.properties, operator: "ptv" } })],
		["a LineString geometry", trainFile({ ...vline, geometry: { type: "LineString", coordinates: [144.9, -37.8] } })],
	])("answers null for a file that is %s", async (_name, body) => {
		const original = globalThis.fetch;
		globalThis.fetch = (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;
		try {
			expect(await loadTransitLines("train")).toBeNull();
		} finally {
			globalThis.fetch = original;
		}
	});
});

describe("fail-closed geographic datasets (CONTRACTS §1)", () => {
	it("leaves every hierarchy slot null when the files are missing", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = fetchNotFound();
		try {
			expect(await loadHierarchy()).toEqual(emptyHierarchy());
			expect((await loadDetail()).regionalContext).toBeNull();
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
			for (const [suffix, body] of Object.entries(map)) if (path.endsWith(suffix)) return respond(body)();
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
