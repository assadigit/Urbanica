// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { theme } from "../map/theme";
import { ScopeCard } from "./ScopeCard";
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

const card = (scope: ScopeData, props: Partial<Parameters<typeof ScopeCard>[0]> = {}) =>
	render(<ScopeCard scope={scope} {...props} />);

const rows = (container: HTMLElement) =>
	[...container.querySelectorAll<HTMLElement>(".u-legend-row")].map((row) => row.dataset.entry);

afterEach(cleanup);

describe("ScopeCard legend (CONTRACTS §6)", () => {
	it("lists every entry with the full data present, and never an Urban Growth Boundary", () => {
		const { container, getByText } = card(full);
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

	it("says '31 council areas' only when exactly 31 councils are present", () => {
		const thirty = { ...full, councils: councils31.slice(0, 30), covered: false };
		const { container, getByText, queryByText } = card(thirty);
		expect(getByText("Metropolitan Melbourne (active coverage)")).toBeTruthy();
		expect(queryByText(/council areas/)).toBeNull();
		/* the methodology drops the number too */
		fireEvent.click(container.querySelector('[data-testid="methodology"] button') as HTMLButtonElement);
		expect(container.textContent).not.toContain("31 metropolitan LGAs");
		expect(container.textContent).toContain("official boundaries of the metropolitan LGAs");
	});

	it("omits data-dependent entries when their data is absent", () => {
		const empty: ScopeData = { councils: [], centres: [], centralCity: [], generatedAt: null, localities: null, covered: false };
		const { container, queryByText } = card(empty);
		expect(rows(container)).toEqual(["active", "regional"]);
		expect(queryByText(/central-city overlay/)).toBeNull();
		expect(queryByText(/Metropolitan Activity Centre/)).toBeNull();
		expect(container.querySelector('[data-testid="council-index"]')).toBeNull();
		expect(container.querySelector('[data-testid="key-centres"]')).toBeNull();
		/* the methodology and the key itself stay */
		expect(container.querySelector('[data-testid="methodology"]')).not.toBeNull();
	});

	it("falls back to the central-city centre as a locality anchor point (no Hoddle Grid claim) while the context file is absent", () => {
		const anchor: ScopeData = {
			...full,
			centralCity: [],
			centres: [{ centreId: "mcc", name: "Melbourne central city", status: "existing", placeType: "central_city" }, ...centres],
		};
		const { container, getByText, queryByText } = card(anchor);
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
		const { container } = card(none);
		expect(rows(container)).toEqual(["active", "regional", "centre"]);
	});

	it("states indicative when the central-city geometry is derived", () => {
		const indicative = { ...full, centralCity: [{ name: "Melbourne Central City (indicative extent)", geometryStatus: "indicative_derived" as const }] };
		const { container, getByText, queryByText } = card(indicative);
		expect(getByText("Indicative derived extent")).toBeTruthy();
		expect(queryByText("Official source geometry")).toBeNull();
		expect(container.querySelector('[data-entry="central-city"]')?.getAttribute("data-geometry-status")).toBe("indicative_derived");
	});

	it("shows the future-centre entry only when a future centre exists", () => {
		const existingOnly = { ...full, centres: [{ centreId: "a", name: "Centre A", status: "existing" as const, placeType: "metropolitan_activity_centre" as const }] };
		const { container, queryByText } = card(existingOnly);
		expect(rows(container)).toEqual(["active", "regional", "central-city", "centre"]);
		expect(queryByText(/Future Metropolitan Activity Centre/)).toBeNull();
	});

	it("omits the existing-centre entry when there are no existing centres", () => {
		const futureOnly = { ...full, centres: [{ centreId: "b", name: "Centre B", status: "future" as const, placeType: "metropolitan_activity_centre" as const }] };
		const { container, queryByText } = card(futureOnly);
		expect(rows(container)).toEqual(["active", "regional", "central-city", "centre-future"]);
		expect(queryByText(/^Metropolitan Activity Centre/)).toBeNull();
	});
});

describe("ScopeCard swatches (CONTRACTS §5.6)", () => {
	it("take their colours from the map theme, never a literal", () => {
		const { container } = card(full);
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

describe("ScopeCard disclosure", () => {
	it("is open by default and collapses to its title row", () => {
		const { container, getByRole } = card(full);
		const toggle = getByRole("button", { name: /Map key & coverage/ });
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(false);
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(true);
	});

	it("starts collapsed when asked (a suburb is showing)", () => {
		const { container, getByRole } = card(full, { defaultOpen: false });
		expect(getByRole("button", { name: /Map key & coverage/ }).getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(true);
	});
});
