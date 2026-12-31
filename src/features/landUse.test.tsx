// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
// @ts-expect-error — no type definitions for "node:fs" in this project (as src/map/theme.test.ts)
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { landUseLayer, landUseLayerId } from "../layers/land-use";
import { LandUseCharacter } from "./LandUseCharacter";
import {
	__resetLandUseForTests,
	LAND_USE_CATEGORIES,
	labelForShares,
	landUseColor,
	landUseData,
	landUseView,
	useLandUseLayer,
} from "./landUse";
import { useSeifaLayer } from "./seifa";
import { MapLegend } from "./ScopeCard";

const entry = (shares: Record<string, number>, label: string, dominant: string) => ({
	label,
	dominant,
	dominantShare: Math.max(...Object.values(shares)),
	topTwo: Object.entries(shares)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 2)
		.map(([category]) => category),
	shares,
	builtUpShares: null,
});

const sample = {
	measure: "land-use character",
	source: "https://discover.data.vic.gov.au/dataset/vicmap-planning-planning-scheme-zone-polygon",
	service:
		"https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Planning/FeatureServer/3",
	publisher: "Department of Transport and Planning, Victoria (Vicmap Planning)",
	licence: "CC BY 4.0",
	updateFrequency: "weekly",
	retrieved: "2026-12-30T00:00:00.000Z",
	sourceLastEdit: "2026-12-26T01:14:15.554Z",
	generated: "2026-12-30T00:00:00.000Z",
	method: "test",
	zoneCategories: { GRZ: "residential", MUZ: "mixed" },
	zoneCodesEncountered: { GRZ1: 10, MUZ: 2 },
	coverage: { covered: 2, total: 546 },
	missing: ["nowhere"],
	suburbs: {
		toorak: entry(
			{ residential: 87.8, commercial: 1.6, green: 2.2, industrial: 0, rural: 0, other: 8.4 },
			"Mostly residential",
			"residential",
		),
		docklands: entry(
			{ residential: 0, commercial: 86, green: 2.1, industrial: 0.2, rural: 0, other: 11.7 },
			"Mostly commercial",
			"commercial",
		),
	},
};

beforeEach(() => {
	__resetDataLoaderForTests();
	__resetLandUseForTests();
	useLandUseLayer.setState({ on: false });
	useSeifaLayer.setState({ on: false });
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => ({ ok: true, json: async () => sample })),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	__resetDataLoaderForTests();
	__resetLandUseForTests();
	useLandUseLayer.setState({ on: false });
	useSeifaLayer.setState({ on: false });
});

describe("the label rule", () => {
	const shares = (partial: Partial<Record<string, number>>) => ({
		residential: 0,
		commercial: 0,
		green: 0,
		industrial: 0,
		rural: 0,
		other: 0,
		...partial,
	});
	it("mostly at half or more, largely at 35% and 15 points clear, else mixed", () => {
		expect(labelForShares(shares({ residential: 50, other: 50 }))).toBe("Mostly residential");
		expect(labelForShares(shares({ residential: 49.9, green: 20, other: 30.1 }))).toBe(
			"Largely residential",
		);
		expect(labelForShares(shares({ residential: 40, green: 30, other: 30 }))).toBe("Mixed");
		expect(labelForShares(shares({ residential: 34.9, green: 10, other: 55.1 }))).toBe(
			"Mostly other",
		);
		expect(labelForShares(shares({ commercial: 41.7, green: 37.4, other: 20.9 }))).toBe("Mixed");
	});
});

describe("the real data file", () => {
	const raw = JSON.parse(readFileSync("public/data/land-use.json", "utf8"));
	const data = landUseData.parse(raw);
	const suburbIds = JSON.parse(readFileSync("public/data/suburbs.geojson", "utf8")).features.map(
		(feature: { properties: { suburbId: string } }) => feature.properties.suburbId,
	);

	it("passes the contract and covers all 546 suburbs", () => {
		expect(data.coverage).toEqual({ covered: 546, total: 546 });
		expect(data.missing).toEqual([]);
		expect(Object.keys(data.suburbs).sort()).toEqual([...suburbIds].sort());
		expect(data.licence).toBe("CC BY 4.0");
		expect(data.updateFrequency).toBe("weekly");
	});

	it("shares sum to 100 and labels follow the rule for every suburb", () => {
		for (const [suburbId, suburb] of Object.entries(data.suburbs)) {
			const sum = LAND_USE_CATEGORIES.reduce((total, cat) => total + suburb.shares[cat], 0);
			expect(Math.abs(sum - 100), suburbId).toBeLessThan(0.051);
			expect(suburb.label, suburbId).toBe(labelForShares(suburb.shares));
			expect(suburb.dominantShare, suburbId).toBe(suburb.shares[suburb.dominant]);
			expect(suburb.topTwo[0], suburbId).toBe(suburb.dominant);
			if (suburb.builtUpShares !== null) {
				const builtUp =
					suburb.builtUpShares.residential +
					suburb.builtUpShares.commercial +
					suburb.builtUpShares.industrial;
				expect(Math.abs(builtUp - 100), suburbId).toBeLessThan(0.051);
			}
		}
	});

	it("maps every zone code encountered, with the agreed categories", () => {
		for (const code of Object.keys(data.zoneCodesEncountered)) {
			expect(data.zoneCategories[code.replace(/\d+$/, "")], code).toBeDefined();
		}
		expect(data.zoneCategories).toMatchObject({
			GRZ: "residential",
			NRZ: "residential",
			HCTZ: "residential",
			C1Z: "commercial",
			CCZ: "commercial",
			DZ: "commercial",
			MUZ: "mixed",
			PPRZ: "green",
			PCRZ: "green",
			IN1Z: "industrial",
			PZ: "industrial",
			FZ: "rural",
			GWZ: "rural",
			PUZ: "other",
			SUZ: "other",
			UGZ: "other",
			CA: "other",
		});
	});

	it("spot-checks known suburbs against the zones", () => {
		expect(data.suburbs.toorak.label).toBe("Mostly residential");
		expect(data.suburbs.toorak.shares.residential).toBeGreaterThan(80);
		expect(data.suburbs.docklands.label).toBe("Mostly commercial");
		expect(data.suburbs.docklands.shares.commercial).toBeGreaterThan(80);
		// The CBD locality takes in the northern parklands, so commercial
		// leads but does not reach half: Mixed, commercial first.
		expect(data.suburbs.melbourne.dominant).toBe("commercial");
		expect(data.suburbs.melbourne.shares.commercial).toBeGreaterThan(40);
		expect(data.suburbs.melbourne.shares.green).toBeGreaterThan(30);
		expect(data.suburbs.parkville.shares.green).toBeGreaterThan(40);
		expect(data.suburbs.dandenong.shares.industrial).toBeGreaterThan(5);
		expect(data.suburbs.dandenong.shares.commercial).toBeGreaterThan(5);
		expect(data.suburbs.warburton.label).toBe("Mostly green");
		expect(data.suburbs["yarra-glen"].label).toBe("Mostly rural");
		expect(data.suburbs.gembrook.label).toBe("Mostly green");
		expect(data.suburbs.cranbourne.label).toBe("Largely residential");
		expect(data.suburbs["west-melbourne"].label).toBe("Mostly industrial");
		// Gisborne's published polygon is only its 0.02%
		// boundary-discrepancy part, lying in Macedon Ranges zoned
		// RCZ3. Fetching only the 31 councils gave it no zone at all
		// ("Mostly other" 100%); with Macedon Ranges fetched it reads
		// its real zone. Regression pin for that fetch-scope bug.
		expect(data.suburbs.gisborne.label).toBe("Mostly rural");
		expect(data.suburbs.gisborne.shares.rural).toBe(100);
		expect(data.suburbs.gisborne.shares.other).toBe(0);
	});
});

describe("colour intensity", () => {
	it("strengthens with the dominant share; mixed is muted", () => {
		const parsed = landUseData.parse(sample);
		const strong = landUseColor(parsed.suburbs.toorak);
		const weak = landUseColor({
			...parsed.suburbs.toorak,
			label: "Largely residential",
			dominantShare: 40,
		});
		expect(strong).not.toBe(weak);
		const mixed = landUseColor({ ...parsed.suburbs.toorak, label: "Mixed", dominantShare: 40 });
		expect(mixed).not.toBe(weak);
	});
});

describe("the panel row", () => {
	it("shows heading, label and composition bar; method behind the information icon", async () => {
		const { container } = render(<LandUseCharacter suburbId="toorak" />);
		const title = container.querySelector(".u-landuse-title");
		expect(title?.textContent).toContain("Land-use character");
		await waitFor(() => expect(screen.getByText("Mostly residential")).toBeTruthy());
		expect(screen.getByText("Residential 88%")).toBeTruthy();
		expect(screen.getByText("Other 8%")).toBeTruthy();
		expect(screen.getByText("Green 2%")).toBeTruthy();
		// No stars, and the method is not visible until the icon is tapped.
		expect(container.textContent).not.toContain("★");
		expect(screen.queryByText(/permitted, not what is there now/)).toBeNull();
		const bar = container.querySelector(".u-landuse-bar");
		expect(bar?.getAttribute("aria-label")).toContain("Mostly residential");
		expect(bar?.querySelectorAll(".u-landuse-segment")).toHaveLength(4);
		fireEvent.click(screen.getByRole("button", { name: "About the land-use character" }));
		expect(screen.getByText(/Planning zones show what use is permitted/)).toBeTruthy();
		expect(screen.getByText(/updated weekly and retrieved 30 December 2026/)).toBeTruthy();
		expect(screen.getByText(/half residential, half commercial/)).toBeTruthy();
		expect(screen.getByRole("link", { name: /Vicmap Planning/ })).toBeTruthy();
	});

	it("shows an honest not-available state for a missing suburb", async () => {
		render(<LandUseCharacter suburbId="nowhere" />);
		await waitFor(() => expect(screen.getByText("Not available")).toBeTruthy());
		expect(screen.queryByText(/Mostly/)).toBeNull();
	});

	it("builds the view parts largest-first, dropping under-1% categories", () => {
		const view = landUseView(landUseData.parse(sample), "docklands");
		expect(view?.label).toBe("Mostly commercial");
		expect(view?.parts.map((part) => part.category)).toEqual(["commercial", "other", "green"]);
	});
});

describe("the legend layer controls", () => {
	it("both off by default; rows appear only while on; one choropleth at a time", () => {
		render(<MapLegend />);
		const landUseToggle = screen.getByTestId("land-use-switch") as HTMLInputElement;
		const seifaToggle = screen.getByTestId("seifa-switch") as HTMLInputElement;
		expect(landUseToggle.checked).toBe(false);
		expect(seifaToggle.checked).toBe(false);
		expect(screen.queryByText("Mostly residential")).toBeNull();
		expect(screen.queryByText("Upper-income · deciles 9–10")).toBeNull();

		fireEvent.click(landUseToggle);
		expect(useLandUseLayer.getState().on).toBe(true);
		for (const label of [
			"Mostly residential",
			"Mostly commercial",
			"Mostly green",
			"Mixed",
			"Industrial",
			"Rural",
			"Mostly other",
			"Planning zones · Vicmap",
		]) {
			expect(screen.getByText(label), label).toBeTruthy();
		}

		// Switching to the socio-economic profile swaps the legend section.
		fireEvent.click(seifaToggle);
		expect(useSeifaLayer.getState().on).toBe(true);
		expect(useLandUseLayer.getState().on).toBe(false);
		expect(landUseToggle.checked).toBe(false);
		expect(screen.queryByText("Mostly residential")).toBeNull();
		expect(screen.getByText("Upper-income · deciles 9–10")).toBeTruthy();

		// And back again.
		fireEvent.click(landUseToggle);
		expect(useLandUseLayer.getState().on).toBe(true);
		expect(useSeifaLayer.getState().on).toBe(false);
		expect(screen.queryByText("Upper-income · deciles 9–10")).toBeNull();
		expect(screen.getByText("Mostly residential")).toBeTruthy();
	});
});

describe("the map layer", () => {
	it("fills suburbs by dominant category colour", () => {
		const layer = landUseLayer(landUseData.parse(sample));
		expect(layer.id).toBe(landUseLayerId);
		const paint = (layer as { paint: Record<string, unknown> }).paint;
		const match = paint["fill-color"] as unknown[];
		expect(match[0]).toBe("match");
		expect(match).toContain("toorak");
		expect(match).toContain("docklands");
	});
});
