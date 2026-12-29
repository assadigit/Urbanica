/**
 * Contract tests for the media lane's Zod schemas (src/media/schema.ts):
 * the shapes build-facts.mjs writes are accepted and the mistakes the gate
 * must catch are rejected. Offline; no network.
 */
import { describe, expect, it } from "vitest";
import { COMPASS, factsFile, suburbFacts } from "./schema";

const entry = {
	distanceKm: 12,
	direction: "north-east",
	source: "https://en.wikipedia.org/wiki/Carlton,_Victoria",
	checked: "2026-12-29",
	status: "draft",
};
const everyFact = {
	...entry,
	lga: "City of Melbourne",
	postcodes: ["3053", "3121–3124"],
	population: { value: 16055, year: 2021 },
	areaKm2: 1.8,
	established: "1851",
};
const file = (suburbs: unknown) => ({
	generated: "2026-12-29T01:38:23.206Z",
	source: "English Wikipedia article infoboxes",
	suburbs: { carlton: suburbs },
});

const { direction, ...bare } = entry;

describe("suburbFacts", () => {
	it("accepts an entry with every fact", () => {
		expect(suburbFacts.parse(everyFact)).toEqual(everyFact);
	});

	it("optional facts may be absent: distance and source are the only facts always present", () => {
		expect(suburbFacts.parse(bare)).toEqual(bare);
		// the CBD: distance 0 and no direction
		expect(suburbFacts.parse({ ...bare, distanceKm: 0 })).toEqual({
			...bare,
			distanceKm: 0,
		});
		expect(
			suburbFacts.parse({ ...entry, postcodes: ["3121–3124"] }).postcodes,
		).toEqual(["3121–3124"]);
	});

	it.each([...COMPASS])("accepts the compass direction %s", (direction) => {
		expect(suburbFacts.parse({ ...entry, direction }).direction).toBe(
			direction,
		);
	});

	it.each([
		["a bad direction", { direction: "north-east-east" }],
		["an abbreviation", { direction: "NE" }],
		["a 3-digit postcode", { postcodes: ["305"] }],
		["a postcode with letters", { postcodes: ["3053", "VIC"] }],
		["a 5-digit postcode", { postcodes: ["30530"] }],
		["an empty postcode list", { postcodes: [] }],
		["no distanceKm", { distanceKm: undefined }],
		["a fractional distance", { distanceKm: 1.5 }],
		["a negative distance", { distanceKm: -1 }],
		["no source", { source: undefined }],
		["a non-URL source", { source: "wikipedia.org" }],
		["no checked date", { checked: undefined }],
		["a non-ISO date", { checked: "29/12/2026" }],
		["another status", { status: "verified" }],
		["an empty lga", { lga: "" }],
		["a negative population", { population: { value: -5, year: 2021 } }],
		["a fractional population", { population: { value: 1605.5, year: 2021 } }],
		["a year before 1800", { population: { value: 16055, year: 1799 } }],
		["a year after 2100", { population: { value: 16055, year: 2101 } }],
		["a population without a year", { population: { value: 16055 } }],
		["a zero area", { areaKm2: 0 }],
		["an empty established string", { established: "" }],
		["a null lga", { lga: null }],
	])("rejects %s", (_name, patch) => {
		expect(() => suburbFacts.parse({ ...entry, ...patch })).toThrow();
	});
});

describe("factsFile", () => {
	it("accepts the shape build-facts.mjs writes", () => {
		expect(factsFile.parse(file(everyFact)).suburbs.carlton).toEqual(everyFact);
		expect(factsFile.parse(file(entry)).suburbs.carlton).toEqual(entry);
	});

	it("rejects a bad entry, a missing field and a timestamp without a zone", () => {
		expect(() =>
			factsFile.parse(file({ ...entry, direction: "up" })),
		).toThrow();
		expect(() =>
			factsFile.parse({ generated: "2026-12-29T01:38:23.206Z", suburbs: {} }),
		).toThrow();
		expect(() =>
			factsFile.parse({
				generated: "2026-12-29T01:38:23",
				source: "x",
				suburbs: {},
			}),
		).toThrow();
		expect(() =>
			factsFile.parse({ generated: "2026-12-29", source: "x", suburbs: {} }),
		).toThrow();
	});
});
