// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
// @ts-expect-error — no type definitions for "node:fs" in this project (as src/map/theme.test.ts)
import { readFileSync, statSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { walkabilityLayer, walkabilityLayerId } from "../layers/walkability";
import { useLandUseLayer } from "./landUse";
import { MapLegend } from "./ScopeCard";
import { useSeifaLayer } from "./seifa";
import { Walkability } from "./Walkability";
import {
	__resetWalkabilityForTests,
	bandForScore,
	starsForScore,
	useWalkabilityLayer,
	walkabilityData,
	walkabilityView,
} from "./walkability";

const sample = {
	measure: "Urbanica Walkability 2026",
	version: 1,
	generated: "2026-12-30T00:00:00.000Z",
	method: "test",
	weights: { destinations: 45, connectivity: 20, transport: 15, density: 10, park: 10 },
	bands: [
		{ min: 80, grade: "Exceptionally walkable" },
		{ min: 65, grade: "Very walkable" },
		{ min: 50, grade: "Walkable" },
		{ min: 35, grade: "Limited walkability" },
		{ min: 0, grade: "Car-reliant" },
	],
	categories: { food: "Supermarket and food shops" },
	inputs: {
		openStreetMap: {
			source: "https://build.protomaps.com/20261229.pmtiles",
			build: "2026-12-29",
			licence: "ODbL 1.0",
		},
		vicmapFeaturesOfInterest: {
			source: "https://discover.data.vic.gov.au/dataset/vicmap-features-of-interest-rest-api",
			retrieved: "2026-12-30T00:00:00.000Z",
			licence: "CC BY 4.0",
		},
		gtfs: {
			source: "https://discover.data.vic.gov.au/dataset/gtfs-schedule",
			downloaded: "2026-12-30T00:00:00.000Z",
			representativeWednesday: "20270203",
			licence: "CC BY 4.0",
		},
		absSa1: {
			source: "https://www.abs.gov.au/census/find-census-data/datapacks",
			geography: "SA1",
			retrieved: "2026-12-30T00:00:00.000Z",
			licence: "CC BY 4.0",
		},
	},
	coverage: { rated: 1, total: 546 },
	notRated: ["beenak"],
	suburbs: {
		carlton: {
			score: 92,
			grade: "Exceptionally walkable",
			stars: 4.5,
			components: { destinations: 95, connectivity: 89, transport: 86, density: 88, park: 96 },
			population: 16045,
		},
		beenak: { notRated: true, population: 61 },
	},
};

beforeEach(() => {
	__resetDataLoaderForTests();
	__resetWalkabilityForTests();
	useWalkabilityLayer.setState({ on: false });
	useSeifaLayer.setState({ on: false });
	useLandUseLayer.setState({ on: false });
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => ({ ok: true, json: async () => sample })),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	__resetDataLoaderForTests();
	__resetWalkabilityForTests();
	useWalkabilityLayer.setState({ on: false });
	useSeifaLayer.setState({ on: false });
	useLandUseLayer.setState({ on: false });
});

describe("bands and stars", () => {
	it("bands are the frozen absolute grades, palest to darkest purple", () => {
		expect(bandForScore(92).grade).toBe("Exceptionally walkable");
		expect(bandForScore(80).grade).toBe("Exceptionally walkable");
		expect(bandForScore(79).grade).toBe("Very walkable");
		expect(bandForScore(65).grade).toBe("Very walkable");
		expect(bandForScore(50).grade).toBe("Walkable");
		expect(bandForScore(35).grade).toBe("Limited walkability");
		expect(bandForScore(34).grade).toBe("Car-reliant");
		expect(bandForScore(0).color).toBe("#efeaf7");
		expect(bandForScore(92).color).toBe("#4a2a85");
	});

	it("stars are the nearest half of score/20, clamped 0.5–5", () => {
		expect(starsForScore(100)).toBe(5);
		expect(starsForScore(92)).toBe(4.5);
		expect(starsForScore(80)).toBe(4);
		expect(starsForScore(65)).toBe(3.5);
		expect(starsForScore(50)).toBe(2.5);
		expect(starsForScore(35)).toBe(2);
		expect(starsForScore(0)).toBe(0.5);
	});
});

describe("the walkability row", () => {
	it("shows heading, stars and grade with no numbers; detail behind the ⓘ", async () => {
		render(<Walkability suburbId="carlton" />);
		await waitFor(() => expect(screen.getByText("Exceptionally walkable")).toBeTruthy());
		const row = screen.getByTestId("walkability");
		expect(row.textContent).toContain("Walkability");
		expect(row.textContent).not.toContain("92 / 100");
		expect(row.textContent).not.toContain("Daily destinations 95");
		fireEvent.click(screen.getByRole("button", { name: "About walkability" }));
		expect(row.textContent).toContain("92 / 100 · 4.5 / 5");
		expect(row.textContent).toContain("Daily destinations 95");
		expect(row.textContent).toContain("800 m");
		expect(row.textContent).toContain("measures access, not safety");
		expect(row.textContent).toContain("29 December 2026");
	});

	it("not-rated suburbs say so instead of showing stars", async () => {
		render(<Walkability suburbId="beenak" />);
		await waitFor(() => expect(screen.getByText("Not rated — few residents")).toBeTruthy());
		expect(screen.getByTestId("walkability").textContent).not.toContain("★");
	});

	it("view is null for an unknown suburb", () => {
		expect(walkabilityView(walkabilityData.parse(sample), "nowhere")).toBeNull();
	});
});

describe("the map key walkability switch", () => {
	it("is off by default, shows the five bands and note when on, and is one choropleth at a time", () => {
		const { container } = render(<MapLegend />);
		const toggle = container.querySelector<HTMLInputElement>(
			'input[data-testid="walkability-switch"]',
		);
		if (!toggle) throw new Error("the walkability switch did not render");
		expect(toggle.checked).toBe(false);
		expect(container.querySelector('[data-entry="walkability-exceptionally"]')).toBeNull();

		// Turn the socio-economic layer on first, then walkability:
		// walkability wins and the legend swaps.
		const seifaToggle = container.querySelector<HTMLInputElement>(
			'input[data-testid="seifa-switch"]',
		);
		if (!seifaToggle) throw new Error("the seifa switch did not render");
		fireEvent.click(seifaToggle);
		expect(useSeifaLayer.getState().on).toBe(true);
		fireEvent.click(toggle);
		expect(useWalkabilityLayer.getState().on).toBe(true);
		expect(useSeifaLayer.getState().on).toBe(false);
		expect(useLandUseLayer.getState().on).toBe(false);
		const entries = [
			...container.querySelectorAll<HTMLElement>("[data-entry^='walkability-']"),
		].map((el) => el.dataset.entry);
		expect(entries).toEqual([
			"walkability-switch",
			"walkability-exceptionally",
			"walkability-very",
			"walkability-walkable",
			"walkability-limited",
			"walkability-car-reliant",
			"walkability-not-rated",
			"walkability-note",
		]);
		expect(container.textContent).toContain("Exceptionally walkable");
		expect(container.textContent).toContain("Not rated — few residents");
		expect(container.textContent).toContain("Daily needs within 800 m");

		// Land-use then takes over from walkability.
		const landUseToggle = container.querySelector<HTMLInputElement>(
			'input[data-testid="land-use-switch"]',
		);
		if (!landUseToggle) throw new Error("the land-use switch did not render");
		fireEvent.click(landUseToggle);
		expect(useLandUseLayer.getState().on).toBe(true);
		expect(useWalkabilityLayer.getState().on).toBe(false);
		expect(container.querySelector('[data-entry="walkability-exceptionally"]')).toBeNull();
	});
});

describe("the real data file", () => {
	const raw = JSON.parse(readFileSync("public/data/walkability.json", "utf8"));
	const data = walkabilityData.parse(raw);
	const suburbIds = JSON.parse(readFileSync("public/data/suburbs.geojson", "utf8")).features.map(
		(feature: { properties: { suburbId: string } }) => feature.properties.suburbId,
	);

	it("passes the contract, covers all 546 suburbs and stays in the size budget", () => {
		expect(data.coverage.total).toBe(546);
		expect(data.coverage.rated + data.notRated.length).toBe(546);
		expect(Object.keys(data.suburbs).sort()).toEqual([...suburbIds].sort());
		expect(statSync("public/data/walkability.json").size).toBeLessThan(120 * 1024);
		expect(data.weights).toEqual({
			destinations: 45,
			connectivity: 20,
			transport: 15,
			density: 10,
			park: 10,
		});
	});

	it("every rated suburb's grade, stars and score agree with the frozen rules", () => {
		for (const [id, entry] of Object.entries(data.suburbs)) {
			if ("notRated" in entry) {
				expect(data.notRated, id).toContain(id);
				expect(entry.population, id).toBeLessThanOrEqual(100);
				continue;
			}
			const rounded = Math.round(entry.score);
			expect(entry.grade, id).toBe(bandForScore(rounded).grade);
			expect(entry.stars, id).toBe(starsForScore(rounded));
			// The score is the weighted mean of the (rounded) components.
			const weighted =
				(45 * entry.components.destinations +
					20 * entry.components.connectivity +
					15 * entry.components.transport +
					10 * entry.components.density +
					10 * entry.components.park) /
				100;
			expect(Math.abs(weighted - entry.score), id).toBeLessThan(1.5);
		}
	});

	it("spot checks: inner suburbs exceptionally walkable, fringe and rural low", () => {
		const gradeOf = (id: string) => {
			const entry = data.suburbs[id];
			return "notRated" in entry ? "Not rated" : entry.grade;
		};
		expect(gradeOf("melbourne")).toBe("Exceptionally walkable");
		expect(gradeOf("carlton")).toBe("Exceptionally walkable");
		expect(gradeOf("fitzroy")).toBe("Exceptionally walkable");
		expect(gradeOf("richmond")).toBe("Exceptionally walkable");
		expect(gradeOf("footscray")).toBe("Very walkable");
		expect(gradeOf("point-cook")).toBe("Limited walkability");
		expect(gradeOf("beenak")).toBe("Not rated");
		expect(gradeOf("toorongo")).toBe("Not rated");
		// Gisborne's published polygon is a 1.06 ha
		// boundary-discrepancy sliver in Macedon Ranges; its assigned
		// 2021 population is under one resident, so Not rated is the
		// honest grade for the polygon Urbanica publishes — the town
		// itself is outside the 31-council coverage.
		expect(gradeOf("gisborne")).toBe("Not rated");
		expect(data.suburbs.gisborne).toEqual({ notRated: true, population: 0 });
		const carlton = data.suburbs.carlton;
		const pointCook = data.suburbs["point-cook"];
		if ("notRated" in carlton || "notRated" in pointCook) throw new Error("spot suburb not rated");
		expect(carlton.score).toBeGreaterThan(pointCook.score + 30);
	});

	it("the map layer paints every suburb, grey where not rated", () => {
		const layer = walkabilityLayer(data);
		expect(layer.id).toBe(walkabilityLayerId);
		const match = (layer.paint as { "fill-color": unknown[] })["fill-color"];
		// "match", ["get", "suburbId"], then a pair per suburb, then the fallback.
		expect(match.length).toBe(2 + 546 * 2 + 1);
		expect(match[match.length - 1]).toBe("#e8e8e8");
	});
});
