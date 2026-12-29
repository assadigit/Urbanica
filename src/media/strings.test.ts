import { describe, expect, it } from "vitest";
import { factsFixture, photosFixture } from "./fixtures";
import { factsFile, photosFile, type SuburbFacts } from "./schema";
import {
	creditText,
	formatArea,
	formatCount,
	hasFactsText,
	locationLine,
	NARROW_LINE_BUDGET,
	SEPARATOR,
	smallLine,
	mt,
} from "./strings";

const file = factsFile.parse(factsFixture);
const facts = (id: string): SuburbFacts => {
	const entry = file.suburbs[id];
	if (entry === undefined) throw new Error(`no fixture suburb "${id}"`);
	return entry;
};

describe("locationLine", () => {
	it("joins distance and direction, LGA and a postcode with the separator", () => {
		expect(locationLine(facts("brighton"))).toBe(
			"11 km south-east of the city · City of Bayside · Postcode 3186",
		);
	});

	it("leaves the distance part out of the CBD (distanceKm 0, no direction)", () => {
		expect(locationLine(facts("melbourne"))).toBe(
			"City of Melbourne, City of Port Phillip",
		);
	});

	it("lists two postcodes", () => {
		expect(mt("facts.postcodes", { list: "3000, 3004" })).toBe(
			"Postcodes 3000, 3004",
		);
		const two = { ...facts("carlton"), postcodes: ["3000", "3004"] };
		expect(locationLine(two)).toBe(
			"3 km north of the city · City of Melbourne · Postcodes 3000, 3004",
		);
	});

	it("shows a suburb without postcodes with no dangling separator", () => {
		expect(locationLine(facts("carlton"))).toBe(
			"3 km north of the city · City of Melbourne",
		);
		expect(locationLine(facts("carlton")).endsWith(SEPARATOR)).toBe(false);
		expect(locationLine(facts("carlton")).startsWith(SEPARATOR)).toBe(false);
	});

	it("keeps only what a sparse article gives: a distance and a direction", () => {
		expect(locationLine(facts("tooradin"))).toBe(
			"65 km south-east of the city",
		);
	});

	it("returns an empty string when there is nothing to say", () => {
		/* distanceKm 0 without a direction, no LGA, no postcodes. */
		expect(locationLine(facts("spare"))).toBe("");
	});

	it("needs both a distance above zero and a direction", () => {
		const one = { ...facts("brighton"), distanceKm: 0 };
		expect(locationLine(one)).not.toContain("of the city");
		const two = { ...facts("tooradin"), direction: undefined };
		expect(locationLine(two)).toBe("");
	});

	it("keeps an infobox postcode range as one entry", () => {
		const ranged = { ...facts("brighton"), postcodes: ["3121–3124"] };
		expect(locationLine(ranged)).toBe(
			"11 km south-east of the city · City of Bayside · Postcode 3121–3124",
		);
	});
});

describe("locationLine with a length budget (the narrow variants)", () => {
	const BUDGET = NARROW_LINE_BUDGET;

	it("is 75 characters: a 75-character line renders complete, a 76-character one loses its last part", () => {
		/* brighton's distance and postcode take 44 characters joined; an LGA
		   string of 28 characters makes the line exactly 75. */
		const at75 = { ...facts("brighton"), lga: "A".repeat(28) };
		expect(locationLine(at75, NARROW_LINE_BUDGET)).toHaveLength(75);
		expect(locationLine(at75, NARROW_LINE_BUDGET)).toBe(
			`11 km south-east of the city · ${"A".repeat(28)} · Postcode 3186`,
		);
		const at76 = { ...facts("brighton"), lga: "A".repeat(29) };
		/* The postcode, the last part, is what gives way. */
		expect(locationLine(at76, NARROW_LINE_BUDGET)).toBe(
			`11 km south-east of the city · ${"A".repeat(29)}`,
		);
	});

	it("renders the canonical 62-character line complete", () => {
		const line = locationLine(facts("brighton"), BUDGET);
		expect(line).toBe(
			"11 km south-east of the city · City of Bayside · Postcode 3186",
		);
		expect(line.length).toBe(62);
	});

	it("skips a multi-LGA string whole and keeps the postcode after it", () => {
		/* Real data: bundoora's line runs to 79 characters without a budget. */
		expect(locationLine(facts("bundoora"))).toBe(
			"16 km north-east of the city · City of Banyule, City of Darebin, City of Whittlesea · Postcode 3083",
		);
		expect(locationLine(facts("bundoora"), BUDGET)).toBe(
			"16 km north-east of the city · Postcode 3083",
		);
	});

	it("keeps the CBD's multi-LGA string, which fits on its own", () => {
		expect(locationLine(facts("melbourne"), BUDGET)).toBe(
			"City of Melbourne, City of Port Phillip",
		);
	});

	it("drops four postcodes that would push the CBD's line past the budget", () => {
		const four = {
			...facts("melbourne"),
			postcodes: ["3000", "3001", "3002", "3121–3124"],
		};
		expect(locationLine(four, BUDGET)).toBe(
			"City of Melbourne, City of Port Phillip",
		);
		expect(locationLine(four)).toBe(
			"City of Melbourne, City of Port Phillip · Postcodes 3000, 3001, 3002, 3121–3124",
		);
	});

	it("never cuts or abbreviates a part", () => {
		const long = {
			...facts("melbourne"),
			lga: `City of ${"Verylongname ".repeat(7)}`,
		};
		expect(locationLine(long, BUDGET)).toBe("");
		expect(locationLine(long)).toBe(long.lga);
		/* A budget too small for the distance part leaves nothing. */
		expect(locationLine(facts("tooradin"), { maxLength: 10 })).toBe("");
	});

	it("counts the separators against the budget: 62 fits, 61 does not", () => {
		expect(locationLine(facts("brighton"), { maxLength: 62 })).toHaveLength(62);
		expect(locationLine(facts("brighton"), { maxLength: 61 })).toBe(
			"11 km south-east of the city · City of Bayside",
		);
	});

	it("hasFactsText follows the same budget", () => {
		const lga = `City of ${"Verylongname ".repeat(7)}`;
		/* spare has nothing else: only its (over-long) LGA string. */
		const long = { ...facts("spare"), lga };
		expect(hasFactsText(long)).toBe(true);
		expect(hasFactsText(long, BUDGET)).toBe(false);
		/* The second line still counts even when the first is budgeted away. */
		const withPopulation = { ...long, population: { value: 10, year: 2021 } };
		expect(hasFactsText(withPopulation, BUDGET)).toBe(true);
	});
});

describe("smallLine", () => {
	it("formats the population with en-AU separators and the area as given", () => {
		expect(smallLine(facts("brighton"))).toBe(
			"23,252 people (2021 census) · 8.2 km²",
		);
	});

	it("shows an integer area as an integer", () => {
		expect(smallLine(facts("bundoora"))).toBe(
			"28,068 people (2021 census) · 15 km²",
		);
		expect(formatArea(8)).toBe("8");
		expect(formatArea(8.2)).toBe("8.2");
	});

	it("reads a census year as a census and any other year as a plain year", () => {
		expect(
			smallLine({
				...facts("brighton"),
				population: { value: 23252, year: 2021 },
			}),
		).toBe("23,252 people (2021 census) · 8.2 km²");
		for (const year of [2001, 2006, 2011, 2016, 2021, 2026]) {
			expect(
				smallLine({ ...facts("tooradin"), population: { value: 100, year } }),
			).toBe(`100 people (${year} census)`);
		}
		/* Real data: somerville's article says "Estimated May 2025"; sydenham and weir-views 2023. */
		expect(smallLine(facts("somerville"))).toBe(
			"19,370 people (2025) · 38 km²",
		);
		expect(
			smallLine({
				...facts("tooradin"),
				population: { value: 10578, year: 2023 },
			}),
		).toBe("10,578 people (2023)");
		expect(mt("facts.populationOther", { value: "19,370", year: 2025 })).toBe(
			"19,370 people (2025)",
		);
	});

	it("shows only the part the data has, with no dangling separator", () => {
		const populationOnly = { ...facts("brighton"), areaKm2: undefined };
		expect(smallLine(populationOnly)).toBe("23,252 people (2021 census)");
		const areaOnly = { ...facts("brighton"), population: undefined };
		expect(smallLine(areaOnly)).toBe("8.2 km²");
	});

	it("returns an empty string without population or area", () => {
		expect(smallLine(facts("tooradin"))).toBe("");
		expect(smallLine(facts("spare"))).toBe("");
	});
});

describe("formatCount", () => {
	it("separates thousands the Australian way", () => {
		expect(formatCount(23252)).toBe("23,252");
		expect(formatCount(1200)).toBe("1,200");
		expect(formatCount(7)).toBe("7");
	});
});

describe("hasFactsText", () => {
	it("is false only when both lines are empty", () => {
		expect(hasFactsText(facts("tooradin"))).toBe(true);
		expect(hasFactsText(facts("spare"))).toBe(false);
	});
});

describe("t", () => {
	it("fills {placeholders} from the dictionary", () => {
		expect(mt("facts.ofCity", { distance: 11, direction: "south-east" })).toBe(
			"11 km south-east of the city",
		);
		expect(mt("facts.postcode", { p: "3186" })).toBe("Postcode 3186");
		expect(mt("credit.commons")).toBe("Wikimedia Commons");
	});
});

describe("creditText", () => {
	it("composes the photo credit from three parts and appends the facts credit when asked", () => {
		const photo = photosFixture.photos.melbourne;
		if (photo === undefined) throw new Error("no fixture photo");
		expect(creditText(photo)).toBe(
			"Photo:\u00a0Sample Artist · Wikimedia Commons · CC BY-SA 4.0",
		);
		expect(creditText(photo, true)).toBe(
			"Photo:\u00a0Sample Artist · Wikimedia Commons · CC BY-SA 4.0 · Facts: Wikipedia",
		);
	});
});

describe("fixtures", () => {
	it("parse with the schema contracts", () => {
		expect(factsFile.parse(factsFixture)).toEqual(factsFixture);
		expect(photosFile.parse(photosFixture)).toEqual(photosFixture);
	});
});
