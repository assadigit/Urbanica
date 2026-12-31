// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OVERLAY_IDS, OVERLAY_STORAGE_KEY, defaultOverlays, useOverlays } from "../core/store";
import { LayerControl } from "./LayerControl";

/**
 * The overlay layer control (map-detail round, orchestrator/CONTRACTS-DETAIL
 * §9): one tick-untick row per overlay group, each a real labelled checkbox
 * that writes its flag in the store (which persists it); the bus sub-toggle
 * nests inside public transport and follows its parent; the shopping row
 * explains the symbols the map draws. Labels are asserted against the
 * i18n copy, so a wording change must be a deliberate one.
 */

const GROUP_LABELS = {
	streets: "Streets & roads",
	transit: "Public transport",
	shopping: "Affordable shopping",
	landmarks: "Landmarks",
	parks: "Parks",
	taxi: "Taxi ranks",
	/* the Round 4 REQUEST-1 port's two groups (owner ruling, 31 December 2026) */
	services: "Essential services",
	facilities: "Free facilities",
} as const;

beforeEach(() => {
	localStorage.clear();
	useOverlays.setState({ overlays: defaultOverlays() });
});

afterEach(() => {
	cleanup();
	localStorage.clear();
	vi.unstubAllGlobals();
	useOverlays.setState({ overlays: defaultOverlays() });
});

const checkbox = (container: HTMLElement, id: string) =>
	container.querySelector<HTMLInputElement>(`input[data-testid="overlay-${id}"]`);

describe("LayerControl (CONTRACTS-DETAIL §9)", () => {
	it("renders one row per overlay group in the contract's order, each labelled", () => {
		const { container } = render(<LayerControl />);
		const rows = [...container.querySelectorAll<HTMLElement>(".u-layer-row[data-overlay]")];
		expect(rows.filter((row) => !row.classList.contains("u-layer-sub")).map((row) => row.dataset.overlay)).toEqual([
			"streets",
			"transit",
			"shopping",
			"landmarks",
			"parks",
			"taxi",
			"services",
			"facilities",
		]);
		for (const id of Object.keys(GROUP_LABELS) as (keyof typeof GROUP_LABELS)[]) {
			expect(container.textContent).toContain(GROUP_LABELS[id]);
		}
		/* every row is a real checkbox inside its label, so the accessible
		   name is the row's text and the whole row is the target. The two
		   boundary overlays (melbourneCity, greaterMelbourne) render in the
		   floating map key's own group (ScopeCard's MapLegend, pinned in
		   mapLegend.test.tsx), not in this card-embedded form */
		const cardIds = OVERLAY_IDS.filter((id) => id !== "melbourneCity" && id !== "greaterMelbourne");
		for (const id of cardIds) {
			const input = checkbox(container, id === "bus" ? "bus" : id);
			expect(input, `overlay-${id} checkbox`).not.toBeNull();
			expect(input?.type).toBe("checkbox");
			expect(input?.closest("label")?.textContent).toContain(
				id === "bus" ? "Bus routes" : GROUP_LABELS[id as keyof typeof GROUP_LABELS],
			);
		}
	});

	it("shows the group's icon and swatch (the symbols never carry the meaning alone)", () => {
		const { container } = render(<LayerControl />);
		for (const row of container.querySelectorAll<HTMLElement>(".u-layer-row[data-overlay]")) {
			expect(row.querySelector("svg.u-icon")).not.toBeNull();
			expect(row.querySelector(".u-layer-symbol")).not.toBeNull();
		}
	});

	it("ticking a row writes the store flag and persists the choice per device", () => {
		const { container } = render(<LayerControl />);
		const parks = checkbox(container, "parks");
		expect(parks?.checked).toBe(true);
		fireEvent.click(parks as HTMLInputElement);
		expect(useOverlays.getState().overlays.parks).toBe(false);
		expect(JSON.parse(localStorage.getItem(OVERLAY_STORAGE_KEY) ?? "null").parks).toBe(false);
		fireEvent.click(checkbox(container, "parks") as HTMLInputElement);
		expect(useOverlays.getState().overlays.parks).toBe(true);
		expect(JSON.parse(localStorage.getItem(OVERLAY_STORAGE_KEY) ?? "null").parks).toBe(true);
	});

	it("the Landmarks row shows a landmark illustration and is on by default", () => {
		const { container } = render(<LayerControl />);
		expect(checkbox(container, "landmarks")?.checked).toBe(true);
		const swatch = container.querySelector('.u-layer-row[data-overlay="landmarks"] img.u-lswatch-landmark');
		expect(swatch?.getAttribute("src")).toBe("/landmarks/flinders-street-station.webp");
		/* one Landmarks row only — the illustrations reuse the existing flag */
		expect(container.querySelectorAll('.u-layer-row[data-overlay="landmarks"]')).toHaveLength(1);
	});

	it("restores the stored choice on render (per-device persistence)", () => {
		localStorage.setItem(OVERLAY_STORAGE_KEY, JSON.stringify({ ...defaultOverlays(), landmarks: false }));
		useOverlays.setState({ overlays: { ...defaultOverlays(), landmarks: false } });
		const { container } = render(<LayerControl />);
		expect(checkbox(container, "landmarks")?.checked).toBe(false);
		expect(container.querySelector('.u-layer-row[data-overlay="landmarks"]')?.getAttribute("data-off")).toBe("true");
	});

	it("nests the bus sub-toggle inside public transport, following its parent", () => {
		const { container } = render(<LayerControl />);
		const transitRow = container.querySelector('.u-layer-row[data-overlay="transit"]');
		const busRow = container.querySelector('.u-layer-row[data-overlay="bus"]');
		expect(transitRow?.contains(busRow as Node)).toBe(true);
		/* desktop default: both on, the sub-toggle operable */
		const bus = checkbox(container, "bus");
		expect(bus?.checked).toBe(true);
		expect(bus?.disabled).toBe(false);
		/* parent off: the sub-toggle is disabled and shows the effective
		   state, but its stored choice survives for when the parent returns */
		fireEvent.click(checkbox(container, "transit") as HTMLInputElement);
		const busAfter = checkbox(container, "bus");
		expect(busAfter?.disabled).toBe(true);
		expect(busAfter?.checked).toBe(false);
		expect(useOverlays.getState().overlays.bus).toBe(true);
		expect(busRow?.getAttribute("data-parent-off")).toBe("true");
		/* clicking the disabled row changes nothing */
		fireEvent.click(busAfter as HTMLInputElement);
		expect(useOverlays.getState().overlays.bus).toBe(true);
		/* the parent back on restores the bus routes the visitor had */
		fireEvent.click(checkbox(container, "transit") as HTMLInputElement);
		expect(checkbox(container, "bus")?.checked).toBe(true);
		expect(checkbox(container, "bus")?.disabled).toBe(false);
	});

	it("explains the affordable-shopping symbols, brand logos included, never a label 'affordable'", () => {
		const { container } = render(<LayerControl />);
		const kinds = container.querySelector(".u-layer-kinds");
		expect(kinds?.getAttribute("aria-label")).toBe("Affordable shopping symbols");
		for (const label of ["Market", "Fruit and vegetable shop", "Discount chain", "Supermarket", "Op shop"]) {
			expect(kinds?.textContent).toContain(label);
		}
		/* the REQUEST-1 port's retail classes (Round 4): their own colours */
		for (const label of ["Cheap eats — fast food and food courts", "Middle Eastern grocer", "Print and copy shop", "Bicycle shop"]) {
			expect(kinds?.textContent).toContain(label);
		}
		/* the logo note explains the tile swatches (owner decision: chains
		   draw their own brand logo, never the word "affordable" on the map) */
		expect(kinds?.textContent).toContain("Chains are drawn with their own brand logo");
		/* two logo tiles (discount chain, supermarket) and seven dots (the
		   five established classes plus the four newcomer retail classes) */
		expect(kinds?.querySelectorAll(".u-lswatch-logo").length).toBe(2);
		expect(kinds?.querySelectorAll(".u-lswatch-dot").length).toBe(7);
	});

	/* jsdom's matchMedia really evaluates queries against its 1024×768
	   viewport, so the compact-panel query matches there — every test that
	   cares about the open/collapsed default pins matchMedia explicitly. */
	const stubMatchMedia = (matches: (query: string) => boolean) =>
		vi.stubGlobal(
			"matchMedia",
			vi.fn((query: string) => ({ matches: matches(query), addEventListener: () => {}, removeEventListener: () => {} })),
		);

	/* the disclosure keeps its rows in the DOM behind the hidden attribute
	   (the scope card's pattern), so the check is on that attribute */
	const bodyOf = (container: HTMLElement, head: HTMLElement) =>
		container.querySelector(`[id="${head.getAttribute("aria-controls")}"]`);

	it("is a collapsible disclosure, open by default where the panel has room", () => {
		stubMatchMedia(() => false);
		const { container, getByRole } = render(<LayerControl />);
		const head = getByRole("button", { name: "Map layers" });
		expect(head.getAttribute("aria-expanded")).toBe("true");
		expect(bodyOf(container, head)?.hasAttribute("hidden")).toBe(false);
		fireEvent.click(head);
		expect(head.getAttribute("aria-expanded")).toBe("false");
		expect(bodyOf(container, head)?.hasAttribute("hidden")).toBe(true);
	});

	it("starts collapsed on phone-width viewports (the sheet keeps the legend's footprint)", () => {
		stubMatchMedia((query) => query === "(max-width: 768px)");
		const { container, getByRole } = render(<LayerControl />);
		const head = getByRole("button", { name: "Map layers" });
		expect(head.getAttribute("aria-expanded")).toBe("false");
		expect(bodyOf(container, head)?.hasAttribute("hidden")).toBe(true);
		fireEvent.click(head);
		expect(head.getAttribute("aria-expanded")).toBe("true");
		expect(bodyOf(container, head)?.hasAttribute("hidden")).toBe(false);
	});

	it("starts collapsed on the compact panel (short desktop windows)", () => {
		stubMatchMedia((query) => query === "(min-width: 769px) and (max-height: 880px)");
		const { container, getByRole } = render(<LayerControl />);
		const head = getByRole("button", { name: "Map layers" });
		expect(head.getAttribute("aria-expanded")).toBe("false");
		expect(bodyOf(container, head)?.hasAttribute("hidden")).toBe(true);
	});

	it("is keyboard-operable: the native checkbox is the tab stop and its change handler toggles the group", () => {
		stubMatchMedia(() => false);
		const { container } = render(<LayerControl />);
		const parks = checkbox(container, "parks") as HTMLInputElement;
		parks.focus();
		expect(document.activeElement).toBe(parks);
		/* a real Space press activates the native checkbox, which fires the
		   same change path this click exercises */
		fireEvent.click(parks);
		expect(useOverlays.getState().overlays.parks).toBe(false);
		expect(checkbox(container, "parks")?.checked).toBe(false);
	});
});
