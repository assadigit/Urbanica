import { describe, expect, it } from "vitest";
import type { SearchIndex, SearchIndexEntry } from "./searchIndex";
import { searchAll } from "./searchAll";
import type { SuburbMeta } from "./suburbs";

/* The data contract's kind order is whatever the build emitted on the day;
   the fixtures here choose their own, because nothing may depend on the
   index positions — placeOf resolves them. */
const KINDS = ["monument", "street", "station", "park", "discount_chain", "op_shop", "market", "tram_stop"];
const kind = (name: string): number => KINDS.indexOf(name);
/* v2 entries: a brand row is seven fields (the street reference, -1 = no
   street within 500 m, sits before the brand). */
const entry = (name: string, kindName: string, nearIndex: number, brand?: string): SearchIndexEntry =>
	brand === undefined
		? [name, kind(kindName), 144.9 + kind(kindName) / 100, -37.8 - kind(kindName) / 100, nearIndex]
		: [name, kind(kindName), 144.9 + kind(kindName) / 100, -37.8 - kind(kindName) / 100, nearIndex, -1, brand];

const index: SearchIndex = {
	kinds: KINDS,
	near: ["Carlton", "Docklands", "Werribee"],
	streets: ["Lygon Street", "Collins Street", "Swanston Street"],
	entries: [
		entry("Carlton Gardens", "monument", 0),
		entry("Collins Street", "street", 1),
		entry("Elizabeth Street", "street", 1),
		entry("Flinders Street", "station", 1),
		entry("Royal Park", "park", 0),
		entry("Costco", "discount_chain", 1, "Costco"),
		entry("Bargain Basement", "op_shop", 2, "Savers"),
		entry("Fresh Produce", "market", 2),
		entry("Tram on Collins", "tram_stop", 1),
	],
};

const suburbs: SuburbMeta[] = [
	{ suburbId: "carlton", name: "Carlton", inner: true },
	{ suburbId: "carlton-north", name: "Carlton North", inner: true },
	{ suburbId: "docklands", name: "Docklands", inner: true },
	{ suburbId: "werribee", name: "Werribee", inner: false },
];

const names = (hits: ReturnType<typeof searchAll>["hits"]): string[] =>
	hits.map((hit) => (hit.type === "suburb" ? hit.meta.name : hit.place.name));

describe("searchAll", () => {
	it("lists every suburb, uncapped, for an empty or whitespace query (the keyboard list)", () => {
		for (const query of ["", "   "]) {
			const results = searchAll(suburbs, index, query, 2);
			expect(names(results.hits)).toEqual(["Carlton", "Carlton North", "Docklands", "Werribee"]);
			expect(results.hits.every((hit) => hit.type === "suburb")).toBe(true);
			expect(results.total).toBe(4);
		}
	});

	it("ranks the suburb first for 'carlton' (the pinned e2e behaviour: 'carlton' + Enter selects the Carlton suburb)", () => {
		const results = searchAll(suburbs, index, "carlton");
		expect(names(results.hits)[0]).toBe("Carlton");
		expect(names(results.hits)[1]).toBe("Carlton North");
		// the Carlton Gardens monument never outranks the suburbs
		expect(names(results.hits)[2]).toBe("Carlton Gardens");
		expect(results.hits[0].type).toBe("suburb");
	});

	it("puts name-starts-with before name-contains, whatever the kind rank", () => {
		// a station whose name starts with the needle comes first; a market
		// whose name merely contains it follows — the tier outranks the kind
		const results = searchAll(
			suburbs,
			{ ...index, entries: [...index.entries, entry("Market Street Station", "station", 1), entry("Fresh Food Market", "market", 2)] },
			"market",
		);
		expect(names(results.hits)).toEqual(["Market Street Station", "Fresh Food Market"]);
	});

	it("orders a tier by kind rank, then name length, then name", () => {
		// nothing starts with "street": the contains tier only — Flinders
		// Street (a station, rank 1) beats both streets; the shorter street
		// name first
		const results = searchAll(suburbs, index, "street");
		expect(names(results.hits)).toEqual(["Flinders Street", "Collins Street", "Elizabeth Street"]);
	});

	it("matches a shopping brand in the contains tier only", () => {
		const results = searchAll(suburbs, index, "savers");
		expect(names(results.hits)).toEqual(["Bargain Basement"]);
		expect(results.hits[0].type).toBe("place");
		// a brand on a non-shopping kind is just a name, never a match
		const withStationBrand: SearchIndex = { ...index, entries: [...index.entries, entry("Southern Cross", "station", 1, "Savers")] };
		expect(names(searchAll(suburbs, withStationBrand, "savers").hits)).toEqual(["Bargain Basement"]);
	});

	it("caps the hits and reports the full match count", () => {
		const many: SearchIndex = {
			kinds: KINDS,
			near: ["Carlton"],
			streets: ["Swanston Street"],
			entries: Array.from({ length: 40 }, (_, i) => entry(`Stop ${String(i).padStart(2, "0")}`, "tram_stop", 0)),
		};
		const results = searchAll(suburbs, many, "stop", 30);
		expect(results.hits).toHaveLength(30);
		expect(results.total).toBe(40);
		// the default cap is 30
		expect(searchAll(suburbs, many, "stop").hits).toHaveLength(30);
	});

	it("runs against the suburbs alone when there is no index (not loaded, missing or malformed)", () => {
		const results = searchAll(suburbs, null, "carlton");
		expect(names(results.hits)).toEqual(["Carlton", "Carlton North"]);
	});

	it("finds places when the suburb list is missing", () => {
		const results = searchAll(null, index, "costco");
		expect(names(results.hits)).toEqual(["Costco"]);
		const place = results.hits[0];
		if (place.type !== "place") throw new Error("expected a place hit");
		expect(place.place.kind).toBe("discount_chain");
		expect(place.place.near).toBe("Docklands");
		expect(place.place.brand).toBe("Costco");
	});

	it("matches case-insensitively and through surrounding whitespace", () => {
		expect(names(searchAll(suburbs, index, "  COSTCO ").hits)).toEqual(["Costco"]);
	});

	it("reports zero hits for a query nothing matches", () => {
		const results = searchAll(suburbs, index, "nowhere");
		expect(results.hits).toEqual([]);
		expect(results.total).toBe(0);
	});
});
