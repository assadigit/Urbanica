// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSelection } from "../core/store";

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
