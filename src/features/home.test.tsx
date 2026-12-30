// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSelection } from "../core/store";
import Home from "./Home";

beforeEach(() => {
	useSelection.setState({ hoveredId: null, selectedId: null });
});

afterEach(() => {
	cleanup();
	useSelection.setState({ hoveredId: null, selectedId: null });
});

describe("Home", () => {
	it("renders the header, search, preview panel and bottom sheet", async () => {
		const { container } = render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("Urbanica");
		});
		expect(container.querySelector('[data-testid="search-box"]')).not.toBeNull();
		expect(container.querySelector('[data-testid="preview-panel"]')).not.toBeNull();
		expect(container.querySelector('[data-testid="bottom-sheet"]')).not.toBeNull();
		expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
	});

	it("carries the scope card in the desktop panel and in the phone sheet", async () => {
		/* CONTRACTS §6: desktop in the left panel, phone inside the sheet's
		   empty state. With no scope data yet (the load is deferred) the
		   legend shows its two unconditional rows and neutral copy. */
		const { container } = render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
		});
		const panel = container.querySelector('[data-testid="preview-panel"]') as HTMLElement;
		const sheet = container.querySelector('[data-testid="bottom-sheet"]') as HTMLElement;
		const cards = container.querySelectorAll('[data-testid="scope-card"]');
		expect(cards).toHaveLength(2);
		expect(panel.contains(cards[0])).toBe(true);
		expect(sheet.contains(cards[1])).toBe(true);
		expect(panel.textContent).not.toContain("Coverage and centres");
		expect(panel.querySelector(".u-legend")).toBeNull();
		expect(container.querySelector('[data-testid="map-legend"]')).not.toBeNull();
		expect(panel.textContent).not.toContain("council areas");
		/* the sheet body (which holds its card) is collapsed until expanded */
		expect(sheet.querySelector(".u-sheet-body")?.hasAttribute("hidden")).toBe(true);
	});

	it("defers the scope files until after the opening (budget gate)", async () => {
		/* The council and context files are not needed for the first paint;
		   requested at mount they would share the Slow-4G pipe with the map
		   bundle (docs/SPEC.md "Quality gates"). */
		const spy = vi.spyOn(globalThis, "fetch");
		try {
			const { container } = render(
				<MemoryRouter>
					<Home />
				</MemoryRouter>,
			);
			await waitFor(() => {
				expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
			});
			expect(spy.mock.calls.map((call: unknown[]) => String(call[0]))).not.toContain("/data/lgas.geojson");
			expect(spy.mock.calls.map((call: unknown[]) => String(call[0]))).not.toContain("/data/strategic-centres.geojson");
		} finally {
			spy.mockRestore();
		}
	});

	it("does not request the search index during the first paint (search-everything round)", async () => {
		/* public/data/search-index.json is only needed once the visitor
		   focuses the search box; requested at mount it would share the
		   Slow-4G pipe with the map bundle (the same budget gate as the
		   scope files above). The box requests it on first focus. */
		const spy = vi.spyOn(globalThis, "fetch");
		try {
			const { container } = render(
				<MemoryRouter>
					<Home />
				</MemoryRouter>,
			);
			await waitFor(() => {
				expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
			});
			expect(spy.mock.calls.map((call: unknown[]) => String(call[0]))).not.toContain("/data/search-index.json");
		} finally {
			spy.mockRestore();
		}
	});

	it("clears the locked selection when Escape is pressed (SPEC: Escape clears)", async () => {
		useSelection.setState({ selectedId: "carlton" });
		const { container } = render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);
		await waitFor(() => {
			expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
		});
		fireEvent.keyDown(window, { key: "Escape" });
		expect(useSelection.getState().selectedId).toBeNull();
	});

	/* The expanded sheet covers far more than the bottom 120 px that the
	   map's fly-to keeps free (PLAN 4.2), so a changed selection — search,
	   keyboard, deep link, map tap — returns the sheet to its peek. */
	describe("sheet collapse on selection change", () => {
		async function renderExpandedWithCarlton() {
			useSelection.setState({ selectedId: "carlton" });
			const { container } = render(
				<MemoryRouter>
					<Home />
				</MemoryRouter>,
			);
			await waitFor(() => {
				expect(container.textContent).toContain("A calm guide to metropolitan Melbourne.");
			});
			const sheet = container.querySelector('[data-testid="bottom-sheet"]');
			const toggle = sheet?.querySelector(".u-sheet-toggle");
			if (!(sheet instanceof HTMLElement) || !(toggle instanceof HTMLElement)) {
				throw new Error("sheet or toggle missing");
			}
			fireEvent.click(toggle);
			expect(sheet.getAttribute("data-expanded")).toBe("true");
			return { sheet };
		}

		it("collapses the expanded sheet when a different suburb is picked", async () => {
			const { sheet } = await renderExpandedWithCarlton();
			useSelection.setState({ selectedId: "fitzroy" });
			await waitFor(() => {
				expect(sheet.getAttribute("data-expanded")).toBe("false");
			});
		});

		it("keeps the expanded sheet when the same suburb is picked again", async () => {
			const { sheet } = await renderExpandedWithCarlton();
			useSelection.getState().select("carlton");
			expect(sheet.getAttribute("data-expanded")).toBe("true");
		});

		it("collapses the expanded sheet when the selection clears", async () => {
			const { sheet } = await renderExpandedWithCarlton();
			useSelection.getState().select(null);
			await waitFor(() => {
				expect(sheet.getAttribute("data-expanded")).toBe("false");
			});
		});
	});
});
