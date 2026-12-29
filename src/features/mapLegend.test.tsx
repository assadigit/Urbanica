// @vitest-environment jsdom
/**
 * The floating map legend (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §5): every
 * entry, condition and qualification of the former scope-card legend, moved
 * unchanged into MapLegend, plus the open/collapsed behaviour per viewport.
 */
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "../map/theme";
import { MapLegend } from "./MapLegend";
import type { KeyCentre, ScopeData } from "./scope";

const councils31 = Array.from({ length: 31 }, (_, index) => ({
	lgaId: `lga-${index}`,
	name: `Council ${index}`,
	officialName: `Council ${index} City`,
}));

const centres: KeyCentre[] = [
	{ centreId: "a", name: "Centre A", status: "existing", placeType: "metropolitan_activity_centre" },
	{ centreId: "b", name: "Centre B", status: "future", placeType: "metropolitan_activity_centre" },
];

const full: ScopeData = {
	councils: councils31,
	centres,
	centralCity: [{ name: "Hoddle Grid (CBD core)", geometryStatus: "official_source" }],
	generatedAt: "29 December 2026",
	localities: 546,
	covered: true,
};

const legend = (scope: ScopeData) => render(<MapLegend scope={scope} />);

const rows = (container: HTMLElement) =>
	[...container.querySelectorAll<HTMLElement>(".u-legend-row")].map((row) => row.dataset.entry);

/** jsdom has no media queries: speak the viewport the component reads. */
const viewport = (phone: boolean) => {
	vi.spyOn(window, "matchMedia").mockImplementation(
		(query: string) =>
			({
				matches: phone && query.includes("max-width: 768px"),
				media: query,
				addEventListener: () => {},
				removeEventListener: () => {},
			}) as unknown as MediaQueryList,
	);
};

beforeEach(() => viewport(false));
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe("MapLegend entries (CONTRACTS §6, moved from the scope card)", () => {
	it("lists every entry with the full data present, and never an Urban Growth Boundary", () => {
		const { container, getByText } = legend(full);
		expect(rows(container)).toEqual(["active", "regional", "central-city", "centre", "centre-future"]);
		expect(getByText("Metropolitan Melbourne — 31 council areas (active coverage)")).toBeTruthy();
		expect(getByText("Outside MVP coverage — regional context")).toBeTruthy();
		expect(getByText("Hoddle Grid (CBD core) — central-city overlay")).toBeTruthy();
		expect(getByText("Official source geometry")).toBeTruthy();
		expect(getByText("Metropolitan Activity Centre — strategic place marker, not a boundary")).toBeTruthy();
		expect(getByText("Future Metropolitan Activity Centre — planned place marker, not a boundary")).toBeTruthy();
		expect(container.textContent).not.toMatch(/urban growth boundary/i);
		/* the list is named for assistive technology */
		expect(container.querySelector(".u-legend")?.getAttribute("aria-label")).toBe("Map key");
	});

	it("counts the council areas only while the index holds exactly the 31 councils", () => {
		const thirty = { ...full, councils: councils31.slice(0, 30), covered: false };
		const { getByText, queryByText } = legend(thirty);
		expect(getByText("Metropolitan Melbourne (active coverage)")).toBeTruthy();
		expect(queryByText(/council areas/)).toBeNull();
	});

	it("omits data-dependent entries when their data is absent", () => {
		const empty: ScopeData = { councils: [], centres: [], centralCity: [], generatedAt: null, localities: null, covered: false };
		const { container, queryByText } = legend(empty);
		expect(rows(container)).toEqual(["active", "regional"]);
		expect(queryByText(/central-city overlay/)).toBeNull();
		expect(queryByText(/Metropolitan Activity Centre/)).toBeNull();
	});

	it("falls back to the central-city centre as a locality anchor point (no Hoddle Grid claim) while the context file is absent", () => {
		const anchor: ScopeData = {
			...full,
			centralCity: [],
			centres: [{ centreId: "mcc", name: "Melbourne central city", status: "existing", placeType: "central_city" }, ...centres],
		};
		const { container, getByText, queryByText } = legend(anchor);
		expect(rows(container)).toEqual(["active", "regional", "central-city", "centre", "centre-future"]);
		expect(getByText("Melbourne central city — locality anchor point, not a boundary")).toBeTruthy();
		expect(queryByText(/Hoddle Grid/)).toBeNull();
		expect(queryByText(/Official source geometry|Indicative derived extent/)).toBeNull();
		expect(container.querySelector('[data-entry="central-city"]')?.getAttribute("data-geometry-status")).toBe("anchor");
		const swatch = container.querySelector<HTMLElement>('[data-entry="central-city"] .u-swatch');
		expect(swatch?.style.getPropertyValue("--u-swatch").trim()).toBe(theme.centralCity);
	});

	it("shows no central-city row at all without geometry or a central-city centre", () => {
		const none: ScopeData = { ...full, centralCity: [], centres: [{ centreId: "a", name: "Centre A", status: "existing", placeType: "metropolitan_activity_centre" }] };
		expect(rows(legend(none).container)).toEqual(["active", "regional", "centre"]);
	});

	it("states indicative when the central-city geometry is derived", () => {
		const indicative = { ...full, centralCity: [{ name: "Melbourne Central City (indicative extent)", geometryStatus: "indicative_derived" as const }] };
		const { container, getByText, queryByText } = legend(indicative);
		expect(getByText("Indicative derived extent")).toBeTruthy();
		expect(queryByText("Official source geometry")).toBeNull();
		expect(container.querySelector('[data-entry="central-city"]')?.getAttribute("data-geometry-status")).toBe("indicative_derived");
	});

	it("shows the future-centre entry only when a future centre exists", () => {
		const existingOnly = { ...full, centres: [{ centreId: "a", name: "Centre A", status: "existing" as const, placeType: "metropolitan_activity_centre" as const }] };
		const { container, queryByText } = legend(existingOnly);
		expect(rows(container)).toEqual(["active", "regional", "central-city", "centre"]);
		expect(queryByText(/Future Metropolitan Activity Centre/)).toBeNull();
	});

	it("omits the existing-centre entry when there are no existing centres", () => {
		const futureOnly = { ...full, centres: [{ centreId: "b", name: "Centre B", status: "future" as const, placeType: "metropolitan_activity_centre" as const }] };
		const { container, queryByText } = legend(futureOnly);
		expect(rows(container)).toEqual(["active", "regional", "central-city", "centre-future"]);
		expect(queryByText(/^Metropolitan Activity Centre/)).toBeNull();
	});
});

describe("MapLegend swatches (CONTRACTS §5.6)", () => {
	it("take their colours from the map theme, never a literal", () => {
		const { container } = legend(full);
		const swatch = (entry: string) => container.querySelector<HTMLElement>(`[data-entry="${entry}"] .u-swatch`);
		const color = (el: HTMLElement | null, prop: string) => el?.style.getPropertyValue(prop).trim();
		expect(color(swatch("active"), "--u-swatch")).toBe(theme.perimeter);
		expect(color(swatch("regional"), "--u-swatch")).toBe(theme.regionalLand);
		expect(color(swatch("regional"), "--u-swatch-2")).toBe(theme.regionalOutline);
		expect(color(swatch("central-city"), "--u-swatch")).toBe(theme.centralCity);
		expect(color(swatch("central-city"), "--u-swatch-2")).toBe(theme.centralCityFill);
		expect(color(swatch("centre"), "--u-swatch")).toBe(theme.centreDot);
		expect(color(swatch("centre-future"), "--u-swatch")).toBe(theme.centreFuture);
		/* decorative: the text carries the meaning */
		for (const el of container.querySelectorAll(".u-swatch")) expect(el.getAttribute("aria-hidden")).toBe("true");
	});
});

describe("MapLegend header: skyline band and count pill", () => {
	const band = (container: HTMLElement) => container.querySelector<HTMLElement>(".u-skyband");

	it("renders the skyline as pure decoration: aria-hidden, no text, no accessible label", () => {
		const { container } = legend(full);
		expect(band(container)).not.toBeNull();
		const sky = band(container)?.querySelector("svg.u-skyline");
		expect(sky?.getAttribute("aria-hidden")).toBe("true");
		expect(sky?.getAttribute("focusable")).toBe("false");
		expect(sky?.querySelector("text, title, desc")).toBeNull();
		expect(sky?.textContent).toBe("");
		expect(sky?.getAttribute("preserveAspectRatio")).toBe("xMidYMax slice");
	});

	it("shows the '{count} council areas' pill with a decorative pin while the index holds exactly the 31 LGAs", () => {
		const { container, getByTestId } = legend(full);
		const pill = getByTestId("scope-pill");
		expect(pill.textContent).toBe("31 council areas");
		expect(band(container)?.contains(pill)).toBe(true);
		const pin = pill.querySelector("svg.u-pin");
		expect(pin?.getAttribute("aria-hidden")).toBe("true");
		expect(pin?.textContent).toBe("");
	});

	it("renders no pill for any other count, and none when the scope says not covered", () => {
		for (const count of [0, 30, 32]) {
			const councils = Array.from({ length: count }, (_, index) => ({
				lgaId: `lga-${index}`,
				name: `Council ${index}`,
				officialName: `Council ${index} City`,
			}));
			const { container, queryByTestId } = legend({ ...full, councils, covered: false });
			expect(queryByTestId("scope-pill")).toBeNull();
			expect(band(container)).not.toBeNull();
			expect(container.textContent).not.toMatch(/\d+ council areas/);
		}
		expect(legend({ ...full, covered: false }).queryByTestId("scope-pill")).toBeNull();
	});
});

describe("MapLegend disclosure (spec §5.3)", () => {
	it("carries the former card's heading and names the list for assistive technology (§5.1)", () => {
		const { container, getByRole } = legend(full);
		/* the heading moved with the legend; the list keeps its own label */
		expect(getByRole("button", { name: "Map key & coverage" })).toBeTruthy();
		expect(container.querySelector(".u-legend")?.getAttribute("aria-label")).toBe("Map key");
	});

	it("is open by default where it fits (desktop) and collapses to its title row", () => {
		const { container, getByRole } = legend(full);
		const toggle = getByRole("button", { name: /Map key/ });
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(container.querySelector(".u-legend")?.hasAttribute("hidden")).toBe(false);
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-legend")?.hasAttribute("hidden")).toBe(true);
	});

	it("starts collapsed on a phone width and opens from its trigger", () => {
		viewport(true);
		const { container, getByRole } = legend(full);
		const toggle = getByRole("button", { name: /Map key/ });
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-legend")?.hasAttribute("hidden")).toBe(true);
		fireEvent.click(toggle);
		expect(container.querySelector(".u-legend")?.hasAttribute("hidden")).toBe(false);
		expect(rows(container)).toHaveLength(5);
	});

	it("is a labelled region the shell can find once", () => {
		const { getByTestId } = legend(full);
		expect(getByTestId("map-legend").tagName).toBe("SECTION");
	});
});
