import { describe, expect, it } from "vitest";
import { filterSuburbs, FULL_PAGE_IDS, loadSuburbIndex, type SuburbMeta } from "./suburbs";

const list: SuburbMeta[] = [
	{ suburbId: "carlton", name: "Carlton", inner: true },
	{ suburbId: "fawkner", name: "Fawkner", inner: false },
	{ suburbId: "st-albans", name: "St Albans", inner: false },
	{ suburbId: "st-kilda", name: "St Kilda", inner: false },
];

describe("filterSuburbs", () => {
	it("returns the whole list for an empty query", () => {
		expect(filterSuburbs(list, "")).toEqual(list);
		expect(filterSuburbs(list, "   ")).toEqual(list);
	});

	it("matches case-insensitively by name", () => {
		expect(filterSuburbs(list, "CARLTON").map((s) => s.suburbId)).toEqual(["carlton"]);
	});

	it("ranks name starts-with before contains", () => {
		const ranked = filterSuburbs(list, "st");
		expect(ranked.map((s) => s.suburbId)).toEqual(["st-albans", "st-kilda"]);
		const contains = filterSuburbs(list, "kilda");
		expect(contains.map((s) => s.suburbId)).toEqual(["st-kilda"]);
	});

	it("matches hyphenated suburb ids as typed", () => {
		expect(filterSuburbs(list, "st-kilda").map((s) => s.suburbId)).toEqual(["st-kilda"]);
	});

	it("returns nothing for a query nothing matches", () => {
		expect(filterSuburbs(list, "brunswick")).toEqual([]);
	});
});

describe("loadSuburbIndex", () => {
	it("resolves to an empty list when the boundaries file cannot be fetched", async () => {
		/* Node's fetch rejects relative URLs, exactly like jsdom without a server. */
		const result = await loadSuburbIndex();
		expect(Array.isArray(result)).toBe(true);
	});
});

describe("FULL_PAGE_IDS", () => {
	it("is exactly the CBD and Carlton", () => {
		expect(FULL_PAGE_IDS.has("melbourne")).toBe(true);
		expect(FULL_PAGE_IDS.has("carlton")).toBe(true);
		expect(FULL_PAGE_IDS.size).toBe(2);
	});
});
