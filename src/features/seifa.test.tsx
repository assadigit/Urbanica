// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
// @ts-expect-error — no type definitions for "node:fs" in this project (as src/map/theme.test.ts)
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { SocioEconomicProfile } from "./SocioEconomicProfile";
import {
	__resetSeifaForTests,
	bandForDecile,
	seifaData,
	seifaView,
	starsForDecile,
	useSeifaLayer,
} from "./seifa";
import { MapLegend } from "./ScopeCard";

const sample = {
	measure: "IRSAD",
	year: 2021,
	geography: "Suburbs and Localities (SAL), 2021",
	source:
		"https://www.abs.gov.au/statistics/people/people-and-communities/socio-economic-indexes-areas-seifa-australia/2021",
	publisher: "Australian Bureau of Statistics",
	licence: "CC BY 4.0",
	generated: "2026-12-30T00:00:00.000Z",
	coverage: { covered: 2, total: 546 },
	missing: ["fieldstone"],
	suburbs: {
		toorak: { decile: 10, score: 1150, salCode: "22547", salName: "Toorak" },
		carlton: { decile: 9, score: 1052, salCode: "20495", salName: "Carlton (Vic.)" },
		sunshine: { decile: 4, score: 957, salCode: "22395", salName: "Sunshine (Vic.)" },
		dandenong: { decile: 1, score: 870, salCode: "20707", salName: "Dandenong" },
	},
};

beforeEach(() => {
	__resetDataLoaderForTests();
	__resetSeifaForTests();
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
	__resetSeifaForTests();
	useSeifaLayer.setState({ on: false });
});

describe("stars and bands", () => {
	it("halves the decile, preserving granularity", () => {
		expect(starsForDecile(10)).toBe(5);
		expect(starsForDecile(9)).toBe(4.5);
		expect(starsForDecile(5)).toBe(2.5);
		expect(starsForDecile(1)).toBe(0.5);
	});

	it("bands deciles into national fifths", () => {
		expect(bandForDecile(10).color).toBe("#2f7d6b");
		expect(bandForDecile(6).minDecile).toBe(5);
		expect(bandForDecile(1).maxDecile).toBe(2);
	});

	it("builds the score, band and accessible label", () => {
		const view = seifaView(seifaData.parse(sample), "carlton");
		expect(view?.scoreLine).toBe("4.5 / 5 · decile 9/10");
		expect(view?.bandLine).toBe("Highest fifth nationally");
		expect(view?.ariaLabel).toContain("4.5 out of 5 stars");
		expect(seifaView(seifaData.parse(sample), "fieldstone")).toBeNull();
	});
});

describe("the real data file", () => {
	it("passes the contract, covers 533 of 546, and spot-checks Toorak", () => {
		const raw = JSON.parse(readFileSync("public/data/seifa.json", "utf8"));
		const data = seifaData.parse(raw);
		expect(data.coverage).toEqual({ covered: 533, total: 546 });
		expect(Object.keys(data.suburbs)).toHaveLength(533);
		expect(data.missing).toHaveLength(13);
		expect(data.suburbs.toorak.decile).toBe(10);
		expect(data.suburbs.carlton.salCode).toBe("20495");
		for (const entry of Object.values(data.suburbs)) {
			expect(entry.decile).toBeGreaterThanOrEqual(1);
			expect(entry.decile).toBeLessThanOrEqual(10);
		}
	});
});

describe("the profile row", () => {
	it("shows label, subtitle, stars and score; how-to-read behind the info button", async () => {
		render(<SocioEconomicProfile suburbId="toorak" />);
		expect(screen.getByText("Socio-economic profile")).toBeTruthy();
		expect(screen.getByText("Income, education, occupation & housing · ABS 2021")).toBeTruthy();
		await waitFor(() => expect(screen.getByText("5 / 5 · decile 10/10")).toBeTruthy());
		expect(screen.getByText("Highest fifth nationally")).toBeTruthy();
		expect(screen.getByRole("img", { name: /5 out of 5 stars/ })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "About the socio-economic profile" }));
		expect(screen.getByText(/relative ranking of areas, not a score for individual residents/)).toBeTruthy();
	});

	it("shows an honest not-available state with no stars for a missing suburb", async () => {
		render(<SocioEconomicProfile suburbId="fieldstone" />);
		await waitFor(() => expect(screen.getByText("Not available for this suburb")).toBeTruthy());
		expect(screen.queryByRole("img", { name: /stars/ })).toBeNull();
	});
});

describe("the legend layer control", () => {
	it("is off by default; bands appear only while on", () => {
		render(<MapLegend />);
		const toggle = screen.getByTestId("seifa-switch") as HTMLInputElement;
		expect(toggle.checked).toBe(false);
		expect(screen.queryByText("Highest fifth · deciles 9–10")).toBeNull();
		fireEvent.click(toggle);
		expect(useSeifaLayer.getState().on).toBe(true);
		expect(screen.getByText("Highest fifth · deciles 9–10")).toBeTruthy();
		expect(screen.getByText("Lowest fifth · 1–2")).toBeTruthy();
		expect(screen.getByText("No ABS score")).toBeTruthy();
		expect(screen.getByText("Relative to Australian suburbs · ABS SEIFA IRSAD")).toBeTruthy();
	});
});
