// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { useSelection } from "../core/store";
import { __resetRentForTests } from "./rent";

const sample = vi.hoisted(() => [
	{ suburbId: "melbourne", name: "Melbourne", inner: true },
	{ suburbId: "carlton", name: "Carlton", inner: true },
	{ suburbId: "richmond", name: "Richmond", inner: true },
]);

vi.mock("./suburbs", () => ({
	loadSuburbIndex: async () => sample,
	FULL_PAGE_IDS: new Set(["melbourne", "carlton"]),
	filterSuburbs: (list: unknown[]) => list,
}));

import SuburbPage from "./SuburbPage";

beforeEach(() => {
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	__resetDataLoaderForTests();
	__resetRentForTests();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

const renderAt = (path: string) =>
	render(
		<MemoryRouter initialEntries={[path]}>
			<Routes>
				<Route path="/" element={<div data-testid="home-route" />} />
				<Route path="/suburbs/:suburbId" element={<SuburbPage />} />
			</Routes>
		</MemoryRouter>,
	);

describe("SuburbPage", () => {
	it("renders the full guide for the CBD", async () => {
		const { container } = renderAt("/suburbs/melbourne");
		await waitFor(() => {
			expect(container.textContent).toContain("Melbourne");
		});
		expect(container.querySelector("h1")?.textContent).toBe("Melbourne");
		expect(container.textContent).toContain("Back to the map");
		expect(container.textContent).toContain("Lifestyle");
		expect(container.textContent).toContain("Essentials");
		expect(container.textContent).toContain("Credits");
		expect(container.textContent).toContain("OpenStreetMap contributors");
	});

	it("renders the full guide for Carlton", async () => {
		const { container } = renderAt("/suburbs/carlton");
		await waitFor(() => {
			expect(container.textContent).toContain("Carlton");
		});
		expect(container.querySelector("h1")?.textContent).toBe("Carlton");
	});

	it("shows the official rent with source and date when the report lists the suburb", async () => {
		/* Round 2 (PLAN 4.1): the official figure replaces the hand-written
		   2021 census one; the full page credits it like any other tile. */
		__resetDataLoaderForTests();
		__resetRentForTests();
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({
				ok: true,
				json: async () => ({
					date: "2026-06-30",
					measure: "all-dwellings",
					source: "https://www.dffh.vic.gov.au/moving-annual-median-rent-suburb-and-town-june-quarter-2026",
					publisher: "Homes Victoria, Victorian Government",
					licence: "CC BY 4.0",
					generated: "2026-12-29T04:00:00.000Z",
					suburbs: { carlton: { median: 520, count: 611 } },
				}),
			})),
		);
		const { container } = renderAt("/suburbs/carlton");
		await waitFor(() => {
			expect(container.textContent).toContain("Median rent $520 weekly");
		});
		/* The 2021 census figure ($365) gives way to the official one. */
		expect(container.textContent).not.toContain("$365");
		expect(container.textContent).toContain("Not yet checked");
		const affordability = [...container.querySelectorAll(".u-tile")].find((el) =>
			el.textContent?.includes("Median rent $520 weekly"),
		);
		expect(affordability?.textContent).toContain("www.dffh.vic.gov.au");
		expect(affordability?.querySelector("a")?.getAttribute("href")).toBe(
			"https://www.dffh.vic.gov.au/moving-annual-median-rent-suburb-and-town-june-quarter-2026",
		);
		expect(container.textContent).toContain("30 June 2026");
	});

	it("redirects a known suburb without a full page home with it selected", async () => {
		const { container } = renderAt("/suburbs/richmond");
		await waitFor(() => {
			expect(container.querySelector('[data-testid="home-route"]')).not.toBeNull();
		});
		expect(useSelection.getState().selectedId).toBe("richmond");
	});

	it("redirects an unknown suburb home without selecting anything", async () => {
		const { container } = renderAt("/suburbs/nowhere-vale");
		await waitFor(() => {
			expect(container.querySelector('[data-testid="home-route"]')).not.toBeNull();
		});
		expect(useSelection.getState().selectedId).toBeNull();
	});
});
