// @vitest-environment jsdom
/**
 * The map-detail loaders of src/map/data.ts, fail-closed against the
 * fixture (CONTRACTS-DETAIL §1, §3, §8): detail.json validated by the
 * orchestrator's Zod schema, the transit line files by their §3 shape, the
 * shopping index with the sprite probed first — and every missing or
 * HTML-fallback answer resolving to null, exactly like the geographic
 * datasets.
 */
// @ts-expect-error — no type definitions for "node:fs" in this project (theme.test.ts does the same)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import {
	LAZY_LOAD_TOLERANCE,
	loadDetailTiles,
	loadShopping,
	loadShoppingSprite,
	loadTransitMode,
	shoppingDue,
	transitDue,
	type TransitMode,
} from "./data";

const FIXTURE = "tests/fixtures/detail-tiles";

const file = (path: string): string =>
	readFileSync(`${FIXTURE}/${path}`, "utf8");

/** serves the fixture's files at their /data and /sprites paths, 404 elsewhere */
const fixtureFetch = (extra: Record<string, string> = {}): typeof fetch =>
	(async (input: RequestInfo | URL) => {
		const url = input.toString();
		const table: Record<string, string> = {
			"/data/detail.json": file("detail.json"),
			"/data/transit/train-lines.geojson": file("transit/train-lines.geojson"),
			"/data/transit/tram-lines.geojson": file("transit/tram-lines.geojson"),
			"/data/transit/bus-lines.geojson": file("transit/bus-lines.geojson"),
			"/data/shopping.json": file("shopping.json"),
			"/sprites/shopping.json": file("sprites/shopping.json"),
			...extra,
		};
		const body = table[new URL(url, "https://fixture.local").pathname];
		return body === undefined
			? new Response("not found", { status: 404 })
			: new Response(body, { status: 200 });
	}) as typeof fetch;

const withFixture = async <T>(
	run: () => Promise<T>,
): Promise<T> => {
	const original = globalThis.fetch;
	globalThis.fetch = fixtureFetch();
	__resetDataLoaderForTests();
	try {
		return await run();
	} finally {
		globalThis.fetch = original;
		__resetDataLoaderForTests();
	}
};

describe("loadDetailTiles", () => {
	it("reads the fixture's metadata through the schema", async () => {
		const tiles = await withFixture(() => loadDetailTiles());
		expect(tiles).not.toBeNull();
		expect(tiles?.template).toBe("urbanica-tiles://{z}/{x}/{y}");
		expect(tiles?.bounds).toEqual([144.8877, -37.9355, 144.9866, -37.7881]);
		expect(tiles?.minzoom).toBe(14);
		expect(tiles?.maxzoom).toBe(15);
		expect(tiles?.layers).toEqual(["roads", "pois", "water", "landuse"]);
	});
	it("the SPA fallback's HTML answer is null, not a tile set", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async () =>
			new Response("<!doctype html><html>", {
				status: 200,
				headers: { "content-type": "text/html" },
			})) as typeof fetch;
		__resetDataLoaderForTests();
		try {
			expect(await loadDetailTiles()).toBeNull();
		} finally {
			globalThis.fetch = original;
			__resetDataLoaderForTests();
		}
	});
	it("a malformed file is null", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = fixtureFetch({ "/data/detail.json": '{"bounds":1}' });
		__resetDataLoaderForTests();
		try {
			expect(await loadDetailTiles()).toBeNull();
		} finally {
			globalThis.fetch = original;
			__resetDataLoaderForTests();
		}
	});
});

describe("loadTransitMode", () => {
	it("loads each mode's fixture cut-out", async () => {
		for (const mode of ["train", "tram", "bus"] as TransitMode[]) {
			const lines = await withFixture(() => loadTransitMode(mode));
			expect(lines?.features.length).toBeGreaterThan(0);
		}
	});
	it("a missing file is null", async () => {
		expect(await withFixture(() => loadTransitMode("train"))).not.toBeNull();
		const original = globalThis.fetch;
		globalThis.fetch = fixtureFetch({ "/data/transit/train-lines.geojson": "" });
		__resetDataLoaderForTests();
		try {
			expect(await loadTransitMode("train")).toBeNull();
		} finally {
			globalThis.fetch = original;
			__resetDataLoaderForTests();
		}
	});
	it("a train file without operators is null (§3 requires them)", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = fixtureFetch({
			"/data/transit/train-lines.geojson": JSON.stringify({
				type: "FeatureCollection",
				features: [
					{
						type: "Feature",
						properties: { id: "t", name: "A", colour: "#0b5cab" },
						geometry: {
							type: "MultiLineString",
							coordinates: [[[145, -37.8], [145.01, -37.81]]],
						},
					},
				],
			}),
		});
		__resetDataLoaderForTests();
		try {
			expect(await loadTransitMode("train")).toBeNull();
		} finally {
			globalThis.fetch = original;
			__resetDataLoaderForTests();
		}
	});
});

describe("the shopping source", () => {
	it("probes the sprite, then builds the features against its icons", async () => {
		const sprite = await withFixture(() => loadShoppingSprite());
		expect(sprite).not.toBeNull();
		expect(sprite?.url).toBe(`${window.location.origin}/sprites/shopping`);
		const shopping = await withFixture(() => loadShopping(sprite));
		expect(shopping?.features.length).toBe(281);
		const withSprite = shopping?.features.filter((f) => f.properties.sprite);
		expect(withSprite?.length).toBeGreaterThan(20);
		for (const feature of withSprite ?? [])
			expect(typeof feature.properties.sprite).toBe("string");
		expect(shopping?.spriteUrl).toBe(sprite?.url);
	});
	it("a missing sprite keeps the style sprite-less and the dots class-only", async () => {
		const sprite = await withFixture(() => loadShoppingSprite());
		expect(sprite).not.toBeNull();
		const original = globalThis.fetch;
		globalThis.fetch = fixtureFetch({ "/sprites/shopping.json": "" });
		__resetDataLoaderForTests();
		try {
			const none = await loadShoppingSprite();
			expect(none).toBeNull();
			const shopping = await loadShopping(null);
			expect(shopping?.spriteUrl).toBeNull();
			expect(
				shopping?.features.every((f) => !f.properties.sprite),
			).toBe(true);
		} finally {
			globalThis.fetch = original;
			__resetDataLoaderForTests();
		}
	});
	it("a malformed index is null", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = fixtureFetch({ "/data/shopping.json": "[]" });
		__resetDataLoaderForTests();
		try {
			expect(await loadShopping(null)).toBeNull();
		} finally {
			globalThis.fetch = original;
			__resetDataLoaderForTests();
		}
	});
});

describe("the lazy-loading rules (§9)", () => {
	const all = { transit: true, bus: true, shopping: true } as const;
	it("load each mode half a zoom before it draws", () => {
		expect(LAZY_LOAD_TOLERANCE).toBe(0.5);
		expect(transitDue(10.4, all, new Set())).toEqual([]);
		expect(transitDue(10.5, all, new Set())).toEqual(["train"]);
		expect(transitDue(12, all, new Set(["train"]))).toEqual(["tram"]);
		expect(transitDue(14, all, new Set(["train", "tram"]))).toEqual(["bus"]);
	});
	it("never load transit while the group is off, or bus while the sub-toggle is off", () => {
		expect(transitDue(16, { transit: false, bus: true }, new Set())).toEqual([]);
		expect(
			transitDue(16, { transit: true, bus: false }, new Set()),
		).toEqual(["train", "tram"]);
	});
	it("each mode is requested once per page", () => {
		expect(
			transitDue(16, all, new Set(["train", "tram", "bus"])),
		).toEqual([]);
	});
	it("shopping is due from the first shopping dot while its group is on", () => {
		expect(shoppingDue(14.1, all, false)).toBe(true);
		expect(shoppingDue(14.1, all, true)).toBe(false);
		expect(shoppingDue(14.1, { shopping: false }, false)).toBe(false);
		expect(shoppingDue(14.09, all, false)).toBe(false);
	});
});
