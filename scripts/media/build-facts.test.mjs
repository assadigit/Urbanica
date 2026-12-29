/**
 * Tests for the facts pipeline (Agent F, scripts/media): the pure infobox
 * parsing on wikitext and HTML fixtures, the geometry helpers, the title
 * resolution helpers and the gates on public/media/facts.json when it
 * exists. Offline: `fetch` throws in every test, so a network call would
 * fail loudly; the build script itself only runs through its CLI.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPASS, factsFile } from "../../src/media/schema";
import {
	candidateTitles,
	coreName,
	factsEntry,
	listLike,
	mcVariant,
	stripParenthetical,
	tierOf,
	titleProblem,
} from "./build-facts.mjs";
import {
	COMPASS as COMPASS_LIB,
	bearingDegrees,
	centroid,
	compassDirection,
	distanceAndDirection,
	haversineKm,
	polygonsOf,
} from "./lib/distance.mjs";
import { createLgaDisplay, normaliseLga } from "./lib/lga.mjs";
import {
	areaKm2Of,
	cleanValue,
	establishedOf,
	factsFromArticle,
	findInfobox,
	lgaOf,
	oneLine,
	populationCellHtml,
	populationCellText,
	populationFromHtml,
	postcodesOf,
	splitFields,
	wikitextPopulation,
	yearOf,
} from "./lib/infobox.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const FIXTURES = path.join(ROOT, "scripts", "media", "fixtures");
const fixture = (name) => readFileSync(path.join(FIXTURES, name), "utf8");
const readJson = (rel) =>
	JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
const fieldsOf = (name) => findInfobox(fixture(name)).fields;
const infobox = (body) =>
	findInfobox(`{{Infobox Australian place\n${body}\n}}`).fields;

const square = (x, y, size) => ({
	type: "Polygon",
	coordinates: [
		[
			[x, y],
			[x + size, y],
			[x + size, y + size],
			[x, y + size],
			[x, y],
		],
	],
});
const HOLE = [
	[0.5, 0.5],
	[1.5, 0.5],
	[1.5, 1.5],
	[0.5, 1.5],
	[0.5, 0.5],
];
const geojson = readJson("public/data/suburbs.geojson");
const byId = new Map(
	geojson.features.map((f) => [f.properties.suburbId, f.geometry]),
);
const CBD = byId.get("melbourne");
const lgaRecords = [
	"public/data/lgas.geojson",
	"public/data/regional-context-lgas.geojson",
].flatMap((file) => readJson(file).features.map((f) => f.properties));
const lgaDisplay = createLgaDisplay(lgaRecords);

beforeEach(() => {
	vi.spyOn(globalThis, "fetch").mockImplementation(() => {
		throw new Error("network access in build-facts.test.mjs");
	});
});
afterEach(() => vi.restoreAllMocks());

describe("infobox extraction (findInfobox, splitFields)", () => {
	it("finds the place infobox and its fields in the real Carlton wikitext", () => {
		const found = findInfobox(fixture("carlton.infobox.wikitext"));
		expect(found.name).toBe("infobox australian place");
		expect(found.fields.get("lga")).toBe("City of Melbourne");
		expect(found.fields.get("pop")).toBe(
			"<!--leave blank to draw the latest automatically from Wikidata-->",
		);
		expect(found.fields.get("pop_year")).toBe("{{CensusAU|2021}}");
	});

	it("accepts the Infobox AU place family and ignores commented-out infoboxes", () => {
		const text =
			"<!--{{Infobox Australian place|name=X|pop=1}}-->{{ Infobox_AU_place | name = Y | pop = 2 }}";
		expect(findInfobox(text).fields.get("name")).toBe("Y");
		expect(
			findInfobox("{{Infobox Australian place/Style|name=Z}}").fields.get(
				"name",
			),
		).toBe("Z");
	});

	it("splits fields at top-level pipes only: links, nested templates, refs and comments keep their pipes", () => {
		const pieces = splitFields(
			"Infobox Australian place| name = [[A|B]] | pop = {{nowrap|1,234|extra}} <!-- c | d --> | x<ref>{{cite web|a=1|b=2}}</ref> | y = z",
		);
		expect(pieces).toHaveLength(5);
		const nested = fieldsOf("nested.infobox.wikitext");
		expect(nested.get("near-n")).toBe("{{#if:{{{x|}}}|[[A|B]]|[[C|D]]}}");
		expect([...nested.keys()]).toEqual([
			"name",
			"lga",
			"lga2",
			"postcode",
			"pop",
			"pop_year",
			"area",
			"est",
			"near-n",
		]);
		expect(nested.get("lga2").startsWith("[[Shire of Outer|Outer]]<ref>")).toBe(
			true,
		);
	});

	it("returns null for an article without the place infobox", () => {
		expect(findInfobox(fixture("no-infobox.wikitext"))).toBeNull();
		expect(
			factsFromArticle({
				wikitext: fixture("no-infobox.wikitext"),
				html: "<html></html>",
			}),
		).toEqual({ matched: false, facts: {}, how: {}, notes: [] });
	});

	it("keeps the last value of a repeated key, as MediaWiki does, and ignores positional fields", () => {
		expect(infobox("| pop = 1 | pop = 2 | plain").get("pop")).toBe("2");
		expect(infobox("| Pop = 3").has("pop")).toBe(false);
	});
});

describe("infobox values → plain text (cleanValue)", () => {
	it("strips comments, refs, tags, links, entities and italics markup", () => {
		expect(
			cleanValue(
				"<!--leave blank--><ref name=x>{{cite web|url=https://a.b|title=T}}</ref>",
			),
		).toBe("");
		expect(cleanValue('[[City of Bayside|Bayside]]<ref name="abs"/>')).toBe(
			"Bayside",
		);
		expect(
			cleanValue(
				"[[City of Bayside]] {{nowrap|and}} [[Shire of Yarra Ranges|Yarra Ranges]]",
			),
		).toBe("City of Bayside and Yarra Ranges");
		expect(cleanValue("8001 <small>''(PO Box)''</small>&nbsp;km")).toBe(
			"8001 (PO Box) km",
		);
		expect(cleanValue("a<br />b<br>c")).toBe("a\nb\nc");
		expect(oneLine(cleanValue("a<br/>b"))).toBe("a b");
		expect(cleanValue("<nowiki>{{not a template|pipe}}</nowiki>")).toBe(
			"{{not a template|pipe}}",
		);
	});

	it("renders templates to what they show and drops unknown output", () => {
		expect(cleanValue("{{formatnum:16,055|R=djc}}")).toBe("16055");
		expect(cleanValue("{{Aus postcode widget|3121}}")).toBe("3121");
		expect(cleanValue("{{convert|180|ha|km2|abbr=on}}")).toBe("180 ha");
		expect(cleanValue("{{CensusAU|2021|quick=on}}")).toBe("2021");
		expect(cleanValue("{{Census 2016 AUS}}")).toBe("2016");
		expect(cleanValue("{{wikidata|P1082}}")).toBe("");
		expect(cleanValue("{{cite book|title=Book|year=2001}}")).toBe("");
	});
});

describe("field → fact", () => {
	it("lga: the infobox lists (lga … lga5) as shown, joined with commas", () => {
		expect(lgaOf(fieldsOf("port-melbourne.infobox.wikitext"))).toBe(
			"City of Melbourne, City of Port Phillip",
		);
		expect(lgaOf(fieldsOf("parkville.infobox.wikitext"))).toBe(
			"City of Melbourne, City of Merri-bek",
		);
		expect(lgaOf(fieldsOf("frankston.infobox.wikitext"))).toBe(
			"Frankston City",
		);
		expect(lgaOf(fieldsOf("nested.infobox.wikitext"))).toBe("Nested, Outer");
		expect(lgaOf(infobox("| lga = <!-- none -->"))).toBeUndefined();
		expect(lgaOf(infobox("| lga2 = City of X"))).toBe("City of X");
	});

	it("postcodes: every 4-digit token counts, a range stays one entry, notes are ignored; no token omits the fact", () => {
		expect(postcodesOf("3053")).toEqual(["3053"]);
		expect(postcodesOf("3052, 3010")).toEqual(["3052", "3010"]);
		expect(postcodesOf("3000 and 3004")).toEqual(["3000", "3004"]);
		expect(postcodesOf("3000;3004<br>3005")).toEqual(["3000", "3004", "3005"]);
		expect(postcodesOf("{{Aus postcode widget|3121}}")).toEqual(["3121"]);
		expect(postcodesOf("3121–3124")).toEqual(["3121–3124"]);
		expect(postcodesOf("3121 - 3124, 3130")).toEqual(["3121–3124", "3130"]);
		expect(postcodesOf("3053, 3053")).toEqual(["3053"]);
		expect(postcodesOf("VIC 3053")).toEqual(["3053"]);
		expect(postcodesOf("3053 (PO Box)")).toEqual(["3053"]);
		// a 5-digit number is not a postcode
		expect(postcodesOf("SAL20495 3053")).toEqual(["3053"]);
		expect(postcodesOf("")).toBeUndefined();
		expect(postcodesOf("<!-- leave blank -->")).toBeUndefined();
		expect(postcodesOf("none")).toBeUndefined();
		expect(postcodesOf("12")).toBeUndefined();
		// the real fields: Melbourne CBD and Coolaroo
		expect(
			postcodesOf(fieldsOf("melbourne.infobox.wikitext").get("postcode")),
		).toEqual(["3000", "3001", "3004", "8001"]);
		expect(
			postcodesOf(fieldsOf("coolaroo.infobox.wikitext").get("postcode")),
		).toEqual(["3048"]);
	});

	it("population: a literal integer with or without commas; blank, ranges, approx. and drawn templates give null", () => {
		const pop = (value) => wikitextPopulation(new Map([["pop", value]]));
		expect(pop("16055")).toEqual({ value: 16055 });
		expect(pop("16,055")).toEqual({ value: 16055 });
		expect(pop("{{formatnum:16055}}")).toEqual({ value: 16055 });
		expect(pop('1,234<ref name="abs"/>')).toEqual({ value: 1234 });
		expect(
			pop("<!--leave blank to draw the latest automatically from Wikidata-->"),
		).toBeNull();
		expect(pop("")).toBeNull();
		expect(pop("1,000–2,000")).toBeNull();
		expect(pop("approx. 1,500")).toBeNull();
		expect(pop("{{AU Census|2021}}")).toBeNull();
		expect(wikitextPopulation(new Map())).toBeNull();
	});

	it("pop_year: template and plain years, kept as the article states them", () => {
		expect(yearOf("{{CensusAU|2021}}")).toBe(2021);
		expect(yearOf("{{CensusAU|2021|quick=on}}")).toBe(2021);
		expect(yearOf("2021")).toBe(2021);
		expect(yearOf("{{Census 2016 AUS}}")).toBe(2016);
		expect(yearOf("[[2021 Australian census|2021]]")).toBe(2021);
		expect(yearOf("")).toBeNull();
		expect(yearOf("{{CensusAU}}")).toBeNull();
	});

	it("area: plain numbers are km²; convert counts with km2 or ha (× 0.01); other units omit the fact", () => {
		expect(areaKm2Of("1.8")).toBe(1.8);
		expect(areaKm2Of("1.8 km²")).toBe(1.8);
		expect(areaKm2Of("{{convert|1.8|km2|sqmi|0|adj=off}}")).toBe(1.8);
		expect(areaKm2Of("{{convert|180|ha|km2|abbr=on}}")).toBe(1.8);
		expect(areaKm2Of("180 ha")).toBe(1.8);
		expect(areaKm2Of("1,234.5")).toBe(1234.5);
		expect(areaKm2Of("{{convert|0.7|sqmi|km2|0|adj=off}}")).toBeUndefined();
		expect(areaKm2Of("12 acres")).toBeUndefined();
		expect(areaKm2Of("1.8 (urban)")).toBeUndefined();
		expect(areaKm2Of("0")).toBeUndefined();
		expect(areaKm2Of("")).toBeUndefined();
	});

	it("est: years, decades, templates stripped to the digits; anything else omits the fact", () => {
		const est = (value) => establishedOf(new Map([["est", value]]));
		expect(est("1851")).toBe("1851");
		expect(est("1850s")).toBe("1850s");
		expect(est("{{circa|1850}}")).toBe("c. 1850");
		expect(est("{{start date and age|1873}}")).toBe("1873");
		expect(est("{{Start date|df=yes|1853|12|10}}")).toBe("1853");
		expect(est("29 May 1854")).toBe("1854");
		expect(establishedOf(new Map([["established", "29 May 1854"]]))).toBe(
			"1854",
		);
		expect(
			establishedOf(
				new Map([
					["est", "<!-- none -->"],
					["established", "1854"],
				]),
			),
		).toBe("1854");
		expect(est("19th century")).toBeUndefined();
		expect(est("")).toBeUndefined();
		expect(est("<!-- none -->")).toBeUndefined();
	});

	it("the real fixtures parse to their facts", () => {
		const cremorne = factsFromArticle({
			wikitext: fixture("cremorne.infobox.wikitext"),
		});
		expect(cremorne.facts).toEqual({
			lga: "City of Yarra",
			postcodes: ["3121"],
			population: { value: 2158, year: 2021 },
			areaKm2: 0.7,
			established: "1853",
		});
		expect(cremorne.how).toEqual({ population: "wikitext", year: "wikitext" });
		// the Frankston infobox has no pop field at all: the rendered row (frankston.population.html) carries the figure
		const frankston = factsFromArticle({
			wikitext: fixture("frankston.infobox.wikitext"),
		});
		expect(frankston.facts).toEqual({
			lga: "Frankston City",
			postcodes: ["3199"],
			areaKm2: 20.8,
			established: "1854",
		});
		expect(frankston.notes).toEqual(["no pop field"]);
		const drawn = factsFromArticle({
			wikitext: fixture("frankston.infobox.wikitext"),
			html: fixture("frankston.population.html"),
		});
		expect(drawn.facts.population).toEqual({ value: 37331, year: 2021 });
		expect(drawn.how).toEqual({
			population: "rendered-row",
			year: "rendered-row",
		});
		const parkville = factsFromArticle({
			wikitext: fixture("parkville.infobox.wikitext"),
		});
		expect(parkville.facts).toEqual({
			lga: "City of Melbourne, City of Merri-bek",
			postcodes: ["3052", "3010"],
			population: { value: 7074, year: 2021 },
			areaKm2: 4,
			established: "1861",
		});
		const portMelbourne = factsFromArticle({
			wikitext: fixture("port-melbourne.infobox.wikitext"),
		});
		expect(portMelbourne.facts).toEqual({
			lga: "City of Melbourne, City of Port Phillip",
			postcodes: ["3207"],
			population: { value: 17633, year: 2021 },
			areaKm2: 9.7,
			established: "1860",
		});
	});

	it("the synthetic fixtures: nested templates and refs, convert in ha and in square miles", () => {
		const nested = factsFromArticle({
			wikitext: fixture("nested.infobox.wikitext"),
		});
		expect(nested.facts).toEqual({
			lga: "Nested, Outer",
			postcodes: ["3000", "3004"],
			population: { value: 1234, year: 2021 },
			areaKm2: 1.8,
			established: "c. 1850",
		});
		const hectares = factsFromArticle({
			wikitext: fixture("convert-ha.infobox.wikitext"),
		});
		expect(hectares.facts).toEqual({
			lga: "Example Shire",
			postcodes: ["3121"],
			population: { value: 1234, year: 2021 },
			areaKm2: 1.8,
			established: "1853",
		});
		const sqMiles = factsFromArticle({
			wikitext: fixture("convert-sqmi.infobox.wikitext"),
		});
		expect(sqMiles.facts).toEqual({ population: { value: 999, year: 2016 } });
		expect(sqMiles.notes).toEqual([
			'area field is not in km² or ha: "0.7 sqmi"',
		]);
	});
});

describe("population from the rendered '• Total' row", () => {
	const carltonHtml = fixture("carlton.population.html");

	it("reads the real Carlton rows: value and year the template drew from Wikidata", () => {
		expect(populationCellHtml(carltonHtml)).toContain("16,055");
		expect(populationCellText(populationCellHtml(carltonHtml))).toBe(
			"16,055 ( SAL 2021 )",
		);
		expect(populationFromHtml(carltonHtml)).toEqual({
			value: 16055,
			year: 2021,
		});
	});

	it("a cell without a year, or with a range, gives no complete population", () => {
		expect(populationFromHtml(fixture("total-cell-no-year.html"))).toEqual({
			value: 2468,
			year: null,
		});
		expect(populationFromHtml(fixture("total-cell-range.html"))).toBeNull();
		expect(populationFromHtml(fixture("total-cell-hidden-year.html"))).toEqual({
			value: 3210,
			year: 2016,
		});
		expect(
			populationFromHtml("<html><body>no infobox</body></html>"),
		).toBeNull();
		expect(
			populationFromHtml(
				`<table class="infobox"><tr><th>Population</th><td>approx. 1,500 (2021)</td></tr></table>`,
			),
		).toBeNull();
		expect(
			populationFromHtml(
				`<table class="infobox"><tr><th>Population</th><td>1,500 (approx)</td></tr></table>`,
			),
		).toBeNull();
		expect(
			populationFromHtml(
				`<table class="infobox"><tr><th>Population</th><td>16,055 (2021)</td></tr></table>`,
			),
		).toEqual({ value: 16055, year: 2021 });
	});

	it("Carlton: blank pop in the wikitext, so the rendered row supplies value and year", () => {
		const facts = factsFromArticle({
			wikitext: fixture("carlton.infobox.wikitext"),
			html: carltonHtml,
		});
		expect(facts).toEqual({
			matched: true,
			facts: {
				lga: "City of Melbourne",
				postcodes: ["3053"],
				population: { value: 16055, year: 2021 },
				areaKm2: 1.8,
				established: "1851",
			},
			how: { population: "rendered-row", year: "rendered-row" },
			notes: [],
		});
	});

	it("without the drawn figure the blank pop yields no population; a drawn figure without a year borrows pop_year", () => {
		const none = factsFromArticle({
			wikitext: fixture("blank-pop.infobox.wikitext"),
			html: "",
		});
		expect(none.facts).toEqual({
			lga: "City of Blank",
			postcodes: ["3000", "3004"],
			areaKm2: 2.5,
			established: "1900s",
		});
		expect(none.notes).toEqual(["blank pop, no drawn figure"]);
		const borrowed = factsFromArticle({
			wikitext: fixture("carlton.infobox.wikitext"),
			html: fixture("total-cell-no-year.html"),
		});
		expect(borrowed.facts.population).toEqual({ value: 2468, year: 2021 });
		expect(borrowed.how).toEqual({
			population: "rendered-row",
			year: "wikitext",
		});
	});

	it("a drawn year that differs from pop_year wins, because the drawn number carries it", () => {
		const facts = factsFromArticle({
			wikitext: fixture("carlton.infobox.wikitext"),
			html: fixture("total-cell-hidden-year.html"),
		});
		expect(facts.facts.population).toEqual({ value: 3210, year: 2016 });
		expect(facts.how).toEqual({
			population: "rendered-row",
			year: "rendered-row",
		});
		expect(facts.notes).toEqual([
			"pop_year 2021 differs from the drawn year 2016; kept 2016",
		]);
	});

	it("a literal pop whose wikitext year is missing takes the year the rendered row shows", () => {
		const wikitext = fixture("parkville.infobox.wikitext").replace(
			/\| pop_year\s*= \{\{CensusAU\|2021\}\}/,
			"| pop_year = <!-- none -->",
		);
		const html = `<table class="infobox"><tr><th>Population</th><td>7,074 (2021)</td></tr></table>`;
		expect(factsFromArticle({ wikitext, html }).facts.population).toEqual({
			value: 7074,
			year: 2021,
		});
		const none = factsFromArticle({ wikitext, html: "" });
		expect(none.facts.population).toBeUndefined();
		expect(none.notes).toEqual(["population without a year omitted"]);
	});
});

describe("distance.mjs: centroid", () => {
	const part = square(0, 0, 2);
	const far = square(10, 0, 1);
	const twoParts = {
		type: "MultiPolygon",
		coordinates: [part.coordinates, far.coordinates],
	};
	const near = (actual, expected) => {
		expect(actual[0]).toBeCloseTo(expected[0], 9);
		expect(actual[1]).toBeCloseTo(expected[1], 9);
	};

	it("centres a square and a rectangle", () => {
		near(centroid(square(0, 0, 1)), [0.5, 0.5]);
		near(
			centroid({
				type: "Polygon",
				coordinates: [
					[
						[144, -38],
						[146, -38],
						[146, -37],
						[144, -37],
						[144, -38],
					],
				],
			}),
			[145, -37.5],
		);
		near(centroid(square(144.9, -37.9, 0.02)), [144.91, -37.89]);
	});

	it("weights parts by area and subtracts holes", () => {
		// areas 4 and 1 → x = (4·1 + 1·10.5) / 5, y = (4·1 + 1·0.5) / 5
		near(centroid(twoParts), [2.9, 0.9]);
		// the first part loses 1 of its 4 square degrees to the hole: areas 3 and 1 → x = (3·1 + 10.5) / 4, y = (3·1 + 0.5) / 4
		near(
			centroid({
				type: "MultiPolygon",
				coordinates: [[...part.coordinates, HOLE], far.coordinates],
			}),
			[3.375, 0.875],
		);
		near(
			centroid({
				type: "Polygon",
				coordinates: [
					...square(0, 0, 4).coordinates,
					...square(1, 1, 2).coordinates,
				],
			}),
			[2, 2],
		);
	});

	it("is independent of ring orientation and of the longitude scale; nothing gives null", () => {
		near(
			centroid({
				type: "Polygon",
				coordinates: [
					[
						[2, 2],
						[2, 0],
						[0, 0],
						[0, 2],
						[2, 2],
					],
				],
			}),
			[1, 1],
		);
		near(centroid(twoParts), [2.9, 0.9]);
		expect(centroid(null)).toBeNull();
		expect(polygonsOf(twoParts)).toHaveLength(2);
		expect(polygonsOf(square(0, 0, 1))[0].holes).toEqual([]);
	});
});

describe("distance.mjs: haversine, bearing, compass", () => {
	const DEGREE = (2 * Math.PI * 6371) / 360;

	it("haversine on known arcs", () => {
		expect(haversineKm([0, 0], [0, 1])).toBeCloseTo(DEGREE, 6);
		expect(haversineKm([0, 0], [1, 0])).toBeCloseTo(DEGREE, 6);
		expect(haversineKm([0, 0], [90, 0])).toBeCloseTo((Math.PI * 6371) / 2, 3);
		expect(haversineKm([10, 20], [10, 20])).toBe(0);
		expect(haversineKm([0, 0], [1, 1])).toBeCloseTo(Math.sqrt(2) * DEGREE, 2);
	});

	it("bearing: 0° north, 90° east, clockwise from true north", () => {
		expect(bearingDegrees([0, 0], [0, 1])).toBeCloseTo(0, 6);
		expect(bearingDegrees([0, 0], [1, 0])).toBeCloseTo(90, 6);
		expect(bearingDegrees([0, 0], [0, -1])).toBeCloseTo(180, 6);
		expect(bearingDegrees([0, 0], [-1, 0])).toBeCloseTo(270, 6);
		expect(bearingDegrees([0, 0], [1, 1])).toBeCloseTo(45, 1); // 44.9956: a great circle is not a rhumb line
		expect(bearingDegrees([5, 5], [5, 5])).toBe(0);
	});

	it("compass sectors of 45° centred on the axes; exact boundaries go clockwise", () => {
		expect(COMPASS_LIB).toEqual([...COMPASS]);
		const expected = [
			[0, "north"],
			[22.49, "north"],
			[22.5, "north-east"],
			[45, "north-east"],
			[67.5, "east"],
			[90, "east"],
			[112.5, "south-east"],
			[157.5, "south"],
			[180, "south"],
			[202.5, "south-west"],
			[247.5, "west"],
			[270, "west"],
			[292.5, "north-west"],
			[337.4, "north-west"],
			[337.5, "north"],
			[359.9, "north"],
			[360, "north"],
			[-22.5, "north"],
			[-90, "west"],
		];
		for (const [bearing, label] of expected)
			expect(compassDirection(bearing), `${bearing}°`).toBe(label);
	});

	it("distance and direction between polygon centres; the same polygon has no direction", () => {
		const cbd = square(0, 0, 1);
		expect(distanceAndDirection(cbd, cbd)).toEqual({ distanceKm: 0 });
		expect(distanceAndDirection(cbd, square(2, 0, 1))).toEqual({
			distanceKm: 222,
			direction: "east",
		});
		expect(distanceAndDirection(cbd, square(0, 2, 1))).toEqual({
			distanceKm: 222,
			direction: "north",
		});
		expect(distanceAndDirection(cbd, square(-2, 0, 1))).toEqual({
			distanceKm: 222,
			direction: "west",
		});
		expect(distanceAndDirection(null, cbd)).toBeNull();
	});
});

describe("the real polygons: distances from the CBD", () => {
	it("Carlton is about 3 km north of the CBD, Brighton about 10 km south", () => {
		expect(distanceAndDirection(CBD, byId.get("carlton"))).toEqual({
			distanceKm: 3,
			direction: "north",
		});
		const brighton = distanceAndDirection(CBD, byId.get("brighton"));
		expect(brighton.direction).toBe("south");
		expect(brighton.distanceKm).toBeGreaterThanOrEqual(8);
		expect(brighton.distanceKm).toBeLessThanOrEqual(12);
		expect(distanceAndDirection(CBD, byId.get("werribee")).direction).toBe(
			"west",
		);
		expect(distanceAndDirection(CBD, byId.get("frankston")).direction).toBe(
			"south-east",
		);
	});

	it("every suburb gets an integer distance and a direction, except the CBD itself", () => {
		expect(geojson.features).toHaveLength(546);
		for (const f of geojson.features) {
			const d = distanceAndDirection(CBD, f.geometry);
			expect(Number.isInteger(d.distanceKm), f.properties.suburbId).toBe(true);
			if (f.properties.suburbId === "melbourne")
				expect(d).toEqual({ distanceKm: 0 });
			else expect(COMPASS, f.properties.suburbId).toContain(d.direction);
		}
	});
});

describe("lga.mjs: display normalisation of LGA names", () => {
	it("writes the common form '<Type> of <Name>' for a unique match, whatever the article's spelling", () => {
		expect(lgaRecords).toHaveLength(48);
		expect(normaliseLga("Frankston City", lgaDisplay)).toEqual({
			text: "City of Frankston",
			matched: 1,
			changed: 1,
			unmatched: [],
		});
		expect(normaliseLga("Monash", lgaDisplay).text).toBe("City of Monash");
		expect(normaliseLga("Yarra Ranges Shire", lgaDisplay).text).toBe(
			"Shire of Yarra Ranges",
		);
		expect(normaliseLga("Bass Coast Shire", lgaDisplay).text).toBe(
			"Shire of Bass Coast",
		);
		expect(normaliseLga("city of  merri-bek", lgaDisplay).text).toBe(
			"City of Merri-bek",
		);
		expect(normaliseLga("Queenscliffe", lgaDisplay).text).toBe(
			"Borough of Queenscliffe",
		);
		expect(normaliseLga("Queenscliffe Borough", lgaDisplay).text).toBe(
			"Borough of Queenscliffe",
		);
		expect(normaliseLga("MORNINGTON PENINSULA SHIRE", lgaDisplay).text).toBe(
			"Shire of Mornington Peninsula",
		);
	});

	it("keeps the article's order and commas, and counts the forms it did not change", () => {
		expect(
			normaliseLga(
				"City of Knox, Yarra Ranges Shire, Shire of Baw Baw",
				lgaDisplay,
			),
		).toEqual({
			text: "City of Knox, Shire of Yarra Ranges, Shire of Baw Baw",
			matched: 3,
			changed: 1,
			unmatched: [],
		});
		expect(
			normaliseLga("City of Melbourne, City of Port Phillip", lgaDisplay),
		).toEqual({
			text: "City of Melbourne, City of Port Phillip",
			matched: 2,
			changed: 0,
			unmatched: [],
		});
	});

	it("leaves a part that matches nothing, or more than one LGA, exactly as shown", () => {
		const r = normaliseLga(
			"None, City of Nowhere, Mount Baw Baw Alpine Resort (unincorporated)",
			lgaDisplay,
		);
		expect(r.text).toBe(
			"None, City of Nowhere, Mount Baw Baw Alpine Resort (unincorporated)",
		);
		expect(r.matched).toBe(0);
		expect(r.unmatched.map((u) => u.reason)).toEqual([
			"no such LGA",
			"no such LGA",
			"no such LGA",
		]);
		// two LGAs sharing one spelling: no guess
		const ambiguous = createLgaDisplay([
			{ name: "Twin", officialName: "Twin City" },
			{ name: "Twin", officialName: "Twin Shire" },
		]);
		expect(normaliseLga("Twin", ambiguous)).toEqual({
			text: "Twin",
			matched: 0,
			changed: 0,
			unmatched: [{ spelling: "Twin", reason: "ambiguous" }],
		});
		expect(normaliseLga("Twin City", ambiguous).text).toBe("City of Twin");
		expect(normaliseLga(undefined, lgaDisplay)).toEqual({
			text: "",
			matched: 0,
			changed: 0,
			unmatched: [],
		});
	});
});

describe("title resolution helpers", () => {
	it("strips the parenthetical suffix of our names", () => {
		expect(stripParenthetical("Bellfield (greater Melbourne)")).toBe(
			"Bellfield",
		);
		expect(stripParenthetical("HMAS Cerberus")).toBe("HMAS Cerberus");
	});

	it("capitalises Mc/Mac names the way Wikipedia does", () => {
		expect(mcVariant("Mccrae")).toBe("McCrae");
		expect(mcVariant("Mcmahons Creek")).toBe("McMahons Creek");
		expect(mcVariant("Macleod")).toBe("MacLeod");
		expect(mcVariant("Carlton")).toBeNull();
		expect(mcVariant("Murrumbeena")).toBeNull();
	});

	it("lists the candidates in order", () => {
		expect(candidateTitles("Mccrae")).toEqual([
			"Mccrae, Victoria",
			"McCrae, Victoria",
		]);
		expect(candidateTitles("Bellfield (greater Melbourne)")).toEqual([
			"Bellfield, Victoria",
		]);
		expect(candidateTitles("Carlton")).toEqual(["Carlton, Victoria"]);
		expect(
			candidateTitles("Melbourne", "Melbourne central business district"),
		).toEqual(["Melbourne central business district"]);
	});

	it("accepts the suburb's own article, whatever the case or suffix, and rejects other pages", () => {
		expect(coreName("McCrae, Victoria")).toBe(coreName("Mccrae"));
		expect(coreName("St Andrews, Victoria (Shire of Nillumbik)")).toBe(
			"st andrews",
		);
		expect(titleProblem("Mccrae", "McCrae, Victoria")).toBeNull();
		expect(titleProblem("Bellfield", "Bellfield, Victoria")).toBeNull();
		expect(titleProblem("Carlton", "List of suburbs in Melbourne")).toMatch(
			/list\/disambiguation/,
		);
		expect(
			titleProblem("Carlton", "Carlton, Victoria (disambiguation)"),
		).toMatch(/list\/disambiguation/);
		expect(titleProblem("Kew", "Kew East, Victoria")).toMatch(/another page/);
		expect(
			titleProblem(
				"Melbourne",
				"Melbourne central business district",
				"Melbourne central business district",
			),
		).toBeNull();
		expect(titleProblem("Melbourne", "Melbourne", undefined)).toBeNull();
		expect(listLike("Index of Australia-related articles")).toBe(true);
		expect(listLike("Carlton, Victoria")).toBe(false);
	});

	it("assigns tiers: inner → 1, listed → 2, rest → 3", () => {
		const tier2 = readJson("scripts/media/tiers.json").tier2;
		expect(tierOf({ suburbId: "carlton", inner: true }, tier2)).toBe(1);
		expect(tierOf({ suburbId: "brighton", inner: false }, tier2)).toBe(2);
		expect(tierOf({ suburbId: "cambarville", inner: false }, tier2)).toBe(3);
	});

	it("writes entries in the contract's key order with absent facts left out", () => {
		const facts = {
			lga: "City of Melbourne",
			postcodes: ["3053"],
			population: { value: 16055, year: 2021 },
			areaKm2: 1.8,
			established: "1851",
		};
		const options = {
			cbdGeometry: CBD,
			geometry: byId.get("carlton"),
			title: "Carlton, Victoria",
			checked: "2026-12-29",
		};
		const entry = factsEntry(facts, options);
		expect(Object.keys(entry)).toEqual([
			"lga",
			"postcodes",
			"population",
			"areaKm2",
			"established",
			"distanceKm",
			"direction",
			"source",
			"checked",
			"status",
		]);
		expect(entry.source).toBe(
			"https://en.wikipedia.org/wiki/Carlton,_Victoria",
		);
		expect(entry.status).toBe("draft");
		expect(factsEntry({}, { ...options, geometry: CBD })).toEqual({
			distanceKm: 0,
			source: "https://en.wikipedia.org/wiki/Carlton,_Victoria",
			checked: "2026-12-29",
			status: "draft",
		});
		expect(() =>
			factsEntry({ areaKm2: 2 }, { ...options, geometry: null }),
		).toThrow(/centroid/);
	});
});

describe("public/media/facts.json gates", () => {
	const file = path.join(ROOT, "public", "media", "facts.json");
	const ids = new Set(geojson.features.map((f) => f.properties.suburbId));
	const text = existsSync(file) ? readFileSync(file, "utf8") : "";
	const data = text ? JSON.parse(text) : null;
	const skip = !data;

	it.skipIf(skip)(
		"parses with the factsFile schema and the required file fields",
		() => {
			const parsed = factsFile.parse(data);
			expect(parsed.generated.endsWith("Z")).toBe(true);
			expect(parsed.source).toContain("Wikipedia");
			expect(Object.keys(parsed.suburbs).length).toBeGreaterThan(0);
		},
	);

	it.skipIf(skip)(
		"every key is a suburb of suburbs.geojson, written once",
		() => {
			expect(Object.keys(data.suburbs).every((id) => ids.has(id))).toBe(true);
			const written = [...text.matchAll(/^\t\t"([^"]+)": \{$/gm)].map(
				(m) => m[1],
			);
			expect(written).toEqual(Object.keys(data.suburbs));
		},
	);

	it.skipIf(skip)(
		"every entry: integer distance ≥ 0, direction in the enum, Wikipedia source, ISO checked date",
		() => {
			for (const [id, entry] of Object.entries(data.suburbs)) {
				expect(
					Number.isInteger(entry.distanceKm) && entry.distanceKm >= 0,
					id,
				).toBe(true);
				if (entry.direction !== undefined)
					expect(COMPASS, id).toContain(entry.direction);
				expect(entry.source, id).toMatch(
					/^https:\/\/en\.wikipedia\.org\/wiki\//,
				);
				expect(entry.checked, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
				expect(entry.status, id).toBe("draft");
				if (id === "melbourne") {
					expect(entry.distanceKm).toBe(0);
					expect(entry.direction).toBeUndefined();
				} else expect(entry.direction, id).toBeDefined();
			}
		},
	);

	it.skipIf(skip)(
		"every fact is well-formed and no value is undefined or null anywhere",
		() => {
			const walk = (value, where) => {
				if (value === undefined || value === null)
					throw new Error(`${where} is ${value}`);
				if (Array.isArray(value)) {
					value.forEach((v, i) => {
						walk(v, `${where}[${i}]`);
					});
				} else if (typeof value === "object")
					for (const [k, v] of Object.entries(value)) walk(v, `${where}.${k}`);
			};
			const KEYS = [
				"lga",
				"postcodes",
				"population",
				"areaKm2",
				"established",
				"distanceKm",
				"direction",
				"source",
				"checked",
				"status",
			];
			for (const [id, entry] of Object.entries(data.suburbs)) {
				walk(entry, id);
				for (const postcode of entry.postcodes ?? [])
					expect(postcode, id).toMatch(/^\d{4}(–\d{4})?$/);
				if (entry.population) {
					expect(
						Number.isInteger(entry.population.value) &&
							entry.population.value >= 0,
						id,
					).toBe(true);
					expect(entry.population.year, id).toBeGreaterThanOrEqual(1800);
					expect(entry.population.year, id).toBeLessThanOrEqual(2100);
				}
				if (entry.areaKm2 !== undefined)
					expect(entry.areaKm2, id).toBeGreaterThan(0);
				for (const key of ["lga", "established"])
					expect((entry[key] ?? "x").length, `${id}.${key}`).toBeGreaterThan(0);
				expect(
					Object.keys(entry).every((k) => KEYS.includes(k)),
					id,
				).toBe(true);
			}
		},
	);

	it.skipIf(skip)(
		"every lga part that names a known LGA is written in its common form",
		() => {
			let parts = 0;
			for (const [id, entry] of Object.entries(data.suburbs)) {
				for (const part of entry.lga?.split(", ") ?? []) {
					parts++;
					const common = lgaDisplay.lookup.get(part.toLowerCase());
					if (common !== undefined) expect(part, id).toBe(common);
				}
			}
			expect(parts).toBeGreaterThan(0);
		},
	);

	it.skipIf(skip)("the CBD is present and carries no direction", () => {
		expect(data.suburbs.melbourne.direction).toBeUndefined();
	});

	it.skipIf(!skip)(
		"does not exist yet: nothing to gate (run node scripts/media/build-facts.mjs)",
		() => {},
	);
});
