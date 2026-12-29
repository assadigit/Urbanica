// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { theme } from "../map/theme";
import {
	__resetSearchIndexForTests,
	brandIconUrl,
	flyToPlace,
	isShoppingKind,
	kindDotColor,
	loadSearchIndex,
	placeOf,
	type SearchIndex,
	type SearchIndexEntry,
} from "./searchIndex";

/* The shared core loader caches successful parses and this module caches
   the validated index; every case stubs fetch differently, so both start
   each one clean. */
beforeEach(() => {
	__resetDataLoaderForTests();
	__resetSearchIndexForTests();
});

afterEach(() => {
	vi.unstubAllGlobals();
});

const VALID = {
	v: 1,
	generated: "2026-12-30T00:00:00.000Z",
	kinds: ["street", "station", "park", "discount_chain"],
	near: ["Melbourne", "Docklands"],
	entries: [
		["Collins Street", 0, 144.9612, -37.8167, 0],
		["Flinders Street", 1, 144.9671, -37.8183, -1],
		["Costco", 3, 144.799, -37.7697, 1, "Costco"],
	],
};

const respond = (body: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }) ) as unknown as typeof fetch;

const indexWith = (patch: (index: typeof VALID) => void): typeof VALID => {
	const copy = structuredClone(VALID);
	patch(copy);
	return copy;
};

describe("loadSearchIndex", () => {
	it("parses the contract shape", async () => {
		const fetchMock = respond(VALID);
		vi.stubGlobal("fetch", fetchMock);
		const index = await loadSearchIndex();
		expect(index).not.toBeNull();
		expect(index?.kinds).toEqual(VALID.kinds);
		expect(index?.near).toEqual(VALID.near);
		expect(index?.entries).toEqual(VALID.entries);
		// settled: later callers get the cache, no second fetch
		await loadSearchIndex();
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("shares one fetch between concurrent callers", async () => {
		const fetchMock = respond(VALID);
		vi.stubGlobal("fetch", fetchMock);
		const [first, second] = await Promise.all([loadSearchIndex(), loadSearchIndex()]);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(first).toEqual(second);
	});

	it("resolves null — never rejects — when the file cannot be fetched", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("not found", { status: 404 })) as unknown as typeof fetch,
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
		// a missing file is not cached: the next focus retries
		vi.stubGlobal("fetch", respond(VALID));
		await expect(loadSearchIndex()).resolves.not.toBeNull();
	});

	it("resolves null when fetch rejects (a dev server without a URL base)", async () => {
		vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("Failed to parse URL"))));
		await expect(loadSearchIndex()).resolves.toBeNull();
	});

	it("fails closed on a wrong version", async () => {
		vi.stubGlobal("fetch", respond(indexWith((i) => ((i.v as number) = 2))));
		await expect(loadSearchIndex()).resolves.toBeNull();
	});

	it("fails closed on non-array or non-string kind lists", async () => {
		vi.stubGlobal("fetch", respond(indexWith((i) => (i.kinds = [0, "station"] as unknown as string[]))));
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal("fetch", respond(indexWith((i) => (i.near = "Melbourne" as unknown as string[]))));
		await expect(loadSearchIndex()).resolves.toBeNull();
	});

	it("fails closed on entries of the wrong arity or types", async () => {
		vi.stubGlobal("fetch", respond(indexWith((i) => (i.entries = [["Collins Street", 0, 144.9612]]))));
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal("fetch", respond(indexWith((i) => (i.entries = [["", 0, 144.9612, -37.8167, 0]]))));
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Collins Street", 99, 144.9612, -37.8167, 0]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Collins Street", 0, "144.9612", -37.8167, 0]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Collins Street", 0, 144.9612, -37.8167, 9]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Collins Street", 0, 144.9612, -37.8167, 0, 5]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
	});
});

describe("placeOf", () => {
	const index: SearchIndex = {
		kinds: VALID.kinds,
		near: VALID.near,
		entries: VALID.entries as unknown as SearchIndexEntry[],
	};

	it("resolves the kind against kinds and the near suburb against near (-1 → null)", () => {
		const street = placeOf(index, VALID.entries[0] as unknown as SearchIndexEntry);
		expect(street).toEqual({ kind: "street", name: "Collins Street", lng: 144.9612, lat: -37.8167, near: "Melbourne", brand: null });
		const station = placeOf(index, VALID.entries[1] as unknown as SearchIndexEntry);
		expect(station.kind).toBe("station");
		expect(station.near).toBeNull();
		expect(station.brand).toBeNull();
	});

	it("keeps the brand of a shopping entry", () => {
		const costco = placeOf(index, VALID.entries[2] as unknown as SearchIndexEntry);
		expect(costco.kind).toBe("discount_chain");
		expect(costco.near).toBe("Docklands");
		expect(costco.brand).toBe("Costco");
	});
});

describe("brandIconUrl", () => {
	const place = (kind: string, name: string, brand: string | null): { kind: string; name: string; lng: number; lat: number; near: string | null; brand: string | null } => ({
		kind,
		name,
		brand,
		lng: 144.9,
		lat: -37.8,
		near: null,
	});

	it("slugs the brand (or the name when there is none) for shopping kinds only", () => {
		expect(brandIconUrl(place("discount_chain", "Costco", "Costco"))).toBe("/brand-icons/costco.png");
		expect(brandIconUrl(place("supermarket", "Woolworths Prahran", "Woolworths"))).toBe("/brand-icons/woolworths.png");
		expect(brandIconUrl(place("market", "The Market! (Fitzroy)", null))).toBe("/brand-icons/the-market-fitzroy.png");
		expect(brandIconUrl(place("station", "Flinders Street", null))).toBeNull();
		expect(brandIconUrl(place("park", "Royal Park", "Royal Park"))).toBeNull();
	});

	it("isShoppingKind marks the six shopping kinds", () => {
		for (const kind of ["market", "fruit_veg", "discount_chain", "op_shop", "chemist", "supermarket"]) expect(isShoppingKind(kind)).toBe(true);
		for (const kind of ["station", "street", "park", "water"]) expect(isShoppingKind(kind)).toBe(false);
	});
});

describe("flyToPlace", () => {
	it("dispatches the window event the map's SearchFocus listens for", () => {
		const dispatch = vi.spyOn(window, "dispatchEvent");
		flyToPlace({ lng: 144.9612, lat: -37.8167 });
		const event = dispatch.mock.calls.at(-1)?.[0] as CustomEvent<{ lng: number; lat: number }>;
		expect(event.type).toBe("urbanica:fly-to-place");
		expect(event.detail).toEqual({ lng: 144.9612, lat: -37.8167 });
		dispatch.mockRestore();
	});
});

describe("kindDotColor", () => {
	it("uses the map theme's token per kind, accent for the rest", () => {
		expect(kindDotColor("station")).toBe(theme.stationDot);
		expect(kindDotColor("tram_stop")).toBe(theme.tramStopDot);
		expect(kindDotColor("supermarket")).toBe(theme.supermarketDot);
		expect(kindDotColor("hospital")).toBe(theme.landmarkDot);
		expect(kindDotColor("park")).toBe(theme.park);
		expect(kindDotColor("water")).toBe(theme.water);
		expect(kindDotColor("unknown-kind")).toBe(theme.accent);
	});
});
