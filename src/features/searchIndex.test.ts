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
	kindIconName,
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

/* v2 (the search-polish round): streets array plus the per-entry street
   reference and the shopping brand's seventh field. Street rows stay
   five-field; every other place carries the nearest street (-1 when no
   street sits within 500 m); a shopping row adds the brand. */
const VALID = {
	v: 2,
	generated: "2026-12-30T00:00:00.000Z",
	kinds: ["street", "station", "park", "discount_chain"],
	near: ["Melbourne", "Docklands"],
	streets: ["Flinders Street", "Esmond Street"],
	entries: [
		["Collins Street", 0, 144.9612, -37.8167, 0],
		["Flinders Street", 1, 144.9671, -37.8183, 0, 0],
		["Costco", 3, 144.799, -37.7697, 1, 1, "Costco"],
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
		expect(index?.streets).toEqual(VALID.streets);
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

	it("fails closed on a wrong version (the v1 file the last round shipped)", async () => {
		vi.stubGlobal("fetch", respond(indexWith((i) => ((i.v as number) = 1))));
		await expect(loadSearchIndex()).resolves.toBeNull();
	});

	it("fails closed on non-array or non-string kind, near and street lists", async () => {
		vi.stubGlobal("fetch", respond(indexWith((i) => (i.kinds = [0, "station"] as unknown as string[]))));
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal("fetch", respond(indexWith((i) => (i.near = "Melbourne" as unknown as string[]))));
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal("fetch", respond(indexWith((i) => (i.streets = [0, "Esmond Street"] as unknown as string[]))));
		await expect(loadSearchIndex()).resolves.toBeNull();
		vi.stubGlobal("fetch", respond(indexWith((i) => delete (i as Partial<typeof VALID>).streets)));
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
		// a seventh field on a street row: brands belong to shopping kinds only
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Collins Street", 0, 144.9612, -37.8167, 0, -1, "Collins Street"]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
		// a non-string brand
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Costco", 3, 144.799, -37.7697, 1, 1, 7]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
	});

	it("fails closed on a bad street reference", async () => {
		// out of range…
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Flinders Street", 1, 144.9671, -37.8183, 0, 99]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
		// …non-integer…
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Flinders Street", 1, 144.9671, -37.8183, 0, 0.5]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
		// …and below -1 (the "no street within 500 m" sentinel)
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Flinders Street", 1, 144.9671, -37.8183, 0, -2]]))),
		);
		await expect(loadSearchIndex()).resolves.toBeNull();
	});

	it("accepts the -1 street sentinel (no street within 500 m)", async () => {
		vi.stubGlobal(
			"fetch",
			respond(indexWith((i) => (i.entries = [["Flinders Street", 1, 144.9671, -37.8183, 0, -1]]))),
		);
		await expect(loadSearchIndex()).resolves.not.toBeNull();
	});
});

describe("placeOf", () => {
	const index: SearchIndex = {
		kinds: VALID.kinds,
		near: VALID.near,
		streets: VALID.streets,
		entries: VALID.entries as unknown as SearchIndexEntry[],
	};

	it("resolves the kind, near, street and brand of each row shape", () => {
		const street = placeOf(index, VALID.entries[0] as unknown as SearchIndexEntry);
		expect(street).toEqual({ kind: "street", name: "Collins Street", lng: 144.9612, lat: -37.8167, near: "Melbourne", brand: null, street: null });
		const station = placeOf(index, VALID.entries[1] as unknown as SearchIndexEntry);
		expect(station.kind).toBe("station");
		expect(station.near).toBe("Melbourne");
		expect(station.street).toBe("Flinders Street");
		expect(station.brand).toBeNull();
	});

	it("keeps the street sentinel and the brand of the shopping row", () => {
		const costco = placeOf(index, VALID.entries[2] as unknown as SearchIndexEntry);
		expect(costco.kind).toBe("discount_chain");
		expect(costco.near).toBe("Docklands");
		expect(costco.street).toBe("Esmond Street");
		expect(costco.brand).toBe("Costco");
		// the -1 sentinel: no street within 500 m
		const unplaced: SearchIndexEntry = ["Flinders Street", 1, 144.9671, -37.8183, 0, -1];
		expect(placeOf(index, unplaced).street).toBeNull();
	});
});

describe("kindIconName", () => {
	it("names one registry glyph per data-contract kind, placeFallback for the rest", () => {
		expect(kindIconName("freeway")).toBe("kindFreeway");
		expect(kindIconName("arterial")).toBe("kindArterial");
		expect(kindIconName("street")).toBe("kindStreet");
		expect(kindIconName("station")).toBe("kindStation");
		expect(kindIconName("tram_stop")).toBe("kindTramStop");
		expect(kindIconName("taxi_rank")).toBe("kindTaxiRank");
		expect(kindIconName("bus_stop")).toBe("kindBusStop");
		expect(kindIconName("supermarket")).toBe("kindSupermarket");
		expect(kindIconName("discount_chain")).toBe("kindDiscountChain");
		expect(kindIconName("market")).toBe("kindMarket");
		expect(kindIconName("op_shop")).toBe("kindOpShop");
		expect(kindIconName("chemist")).toBe("kindChemist");
		expect(kindIconName("fruit_veg")).toBe("kindFruitVeg");
		expect(kindIconName("cheap_eats")).toBe("kindCheapEats");
		expect(kindIconName("middle_eastern_grocer")).toBe("kindMiddleEasternGrocer");
		expect(kindIconName("iranian_grocer")).toBe("kindIranianGrocer");
		expect(kindIconName("printing")).toBe("kindPrinting");
		expect(kindIconName("bicycle_shop")).toBe("kindBicycleShop");
		expect(kindIconName("medical_centre")).toBe("kindMedicalCentre");
		expect(kindIconName("bank")).toBe("kindBank");
		expect(kindIconName("community_centre")).toBe("kindCommunityCentre");
		expect(kindIconName("budget_gym")).toBe("kindBudgetGym");
		expect(kindIconName("aquatic_centre")).toBe("kindAquaticCentre");
		expect(kindIconName("government_service")).toBe("kindGovernmentService");
		expect(kindIconName("hospital")).toBe("kindHospital");
		expect(kindIconName("library")).toBe("kindLibrary");
		expect(kindIconName("stadium")).toBe("kindStadium");
		expect(kindIconName("museum")).toBe("kindMuseum");
		expect(kindIconName("zoo")).toBe("kindZoo");
		expect(kindIconName("monument")).toBe("kindMonument");
		expect(kindIconName("attraction")).toBe("kindAttraction");
		expect(kindIconName("university")).toBe("kindUniversity");
		expect(kindIconName("arts_centre")).toBe("kindArtsCentre");
		expect(kindIconName("gallery")).toBe("kindGallery");
		expect(kindIconName("park")).toBe("kindPark");
		expect(kindIconName("river")).toBe("kindRiver");
		expect(kindIconName("canal")).toBe("kindCanal");
		expect(kindIconName("basin")).toBe("kindBasin");
		expect(kindIconName("water")).toBe("kindWater");
		// a data build ahead of this code never leaves a row without a glyph
		expect(kindIconName("unknown-kind")).toBe("placeFallback");
	});
});

describe("brandIconUrl", () => {
	const place = (kind: string, name: string, brand: string | null): { kind: string; name: string; lng: number; lat: number; near: string | null; brand: string | null; street: string | null } => ({
		kind,
		name,
		brand,
		street: null,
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

	it("serves the svg that ships for panda-mart, png for every other brand", () => {
		expect(brandIconUrl(place("supermarket", "Panda Mart", "Panda Mart"))).toBe("/brand-icons/panda-mart.svg");
		expect(brandIconUrl(place("supermarket", "Coles Express", "Coles Express"))).toBe("/brand-icons/coles-express.png");
	});

	it("isShoppingKind marks the eleven shopping kinds", () => {
		for (const kind of ["market", "fruit_veg", "discount_chain", "op_shop", "chemist", "supermarket", "cheap_eats", "middle_eastern_grocer", "iranian_grocer", "printing", "bicycle_shop"]) expect(isShoppingKind(kind)).toBe(true);
		for (const kind of ["station", "street", "park", "water", "medical_centre", "bank", "government_service"]) expect(isShoppingKind(kind)).toBe(false);
	});
});

describe("flyToPlace", () => {
	it("dispatches the window event with the whole place the pin card reads", () => {
		const dispatch = vi.spyOn(window, "dispatchEvent");
		flyToPlace({ kind: "discount_chain", name: "Costco", lng: 144.799, lat: -37.7697, near: "Ardeer", brand: "Costco", street: "Esmond Street" });
		const event = dispatch.mock.calls.at(-1)?.[0] as CustomEvent<{ lng: number; lat: number; name: string; kind: string; brand: string | null; street: string | null; near: string | null }>;
		expect(event.type).toBe("urbanica:fly-to-place");
		expect(event.detail).toEqual({ lng: 144.799, lat: -37.7697, name: "Costco", kind: "discount_chain", brand: "Costco", street: "Esmond Street", near: "Ardeer" });
		dispatch.mockRestore();
	});
});

describe("kindDotColor", () => {
	it("tints each kind with its map-theme tone, accent for the rest", () => {
		expect(kindDotColor("station")).toBe(theme.stationDot);
		expect(kindDotColor("tram_stop")).toBe(theme.tramStopDot);
		expect(kindDotColor("supermarket")).toBe(theme.supermarketDot);
		expect(kindDotColor("hospital")).toBe(theme.landmarkDot);
		expect(kindDotColor("unknown-kind")).toBe(theme.accent);
	});

	it("keeps the pale map fills out of the icon tint: the families' label tones stand in", () => {
		/* The colour is a stroke on the white popup now, not a dot fill: the
		   map's soft park/water fills and the pale street line would vanish,
		   so the theme's own label tones of the same families tint them. */
		expect(kindDotColor("park")).toBe(theme.parkLabel);
		expect(kindDotColor("river")).toBe(theme.waterLabel);
		expect(kindDotColor("canal")).toBe(theme.waterLabel);
		expect(kindDotColor("basin")).toBe(theme.waterLabel);
		expect(kindDotColor("water")).toBe(theme.waterLabel);
		expect(kindDotColor("street")).toBe(theme.streetLabel);
		expect(kindDotColor("freeway")).toBe(theme.freewayCasing);
		expect(kindDotColor("arterial")).toBe(theme.arterialCasing);
	});
});
