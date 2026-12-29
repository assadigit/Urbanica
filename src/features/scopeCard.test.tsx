// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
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

afterEach(cleanup);

describe("ScopeCard since the map key moved to the floating legend (spec §5)", () => {
	it("no longer draws the legend, the pill or the skyline: MapLegend owns them", () => {
		const { container, queryByTestId } = card(full);
		expect(container.querySelector(".u-legend-row")).toBeNull();
		expect(container.querySelector(".u-legend")).toBeNull();
		expect(queryByTestId("scope-pill")).toBeNull();
		expect(container.querySelector(".u-skyband")).toBeNull();
		expect(container.textContent).not.toContain("active coverage");
	});

	it("keeps the councils, the key centres and the methodology in that order", () => {
		const { container } = card(full);
		const order = [...container.querySelectorAll('[data-testid="council-index"], [data-testid="key-centres"], [data-testid="methodology"]')].map(
			(node) => node.getAttribute("data-testid"),
		);
		expect(order).toEqual(["council-index", "key-centres", "methodology"]);
	});

	it("omits the lists when their data is absent; the methodology stays", () => {
		const empty: ScopeData = { councils: [], centres: [], centralCity: [], generatedAt: null, localities: null, covered: false };
		const { container } = card(empty);
		expect(container.querySelector('[data-testid="council-index"]')).toBeNull();
		expect(container.querySelector('[data-testid="key-centres"]')).toBeNull();
		expect(container.querySelector('[data-testid="methodology"]')).not.toBeNull();
	});

	it("says '31 council areas' only when exactly 31 councils are present", () => {
		const thirty = { ...full, councils: councils31.slice(0, 30), covered: false };
		const { container } = card(thirty);
		/* the methodology drops the number too */
		fireEvent.click(container.querySelector('[data-testid="methodology"] button') as HTMLButtonElement);
		expect(container.textContent).not.toContain("31 metropolitan LGAs");
		expect(container.textContent).toContain("official boundaries of the metropolitan LGAs");
	});
});

describe("ScopeCard disclosure", () => {
	it("is open by default and collapses to its title row", () => {
		const { container, getByRole } = card(full);
		const toggle = getByRole("button", { name: /Councils, centres & methodology/ });
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(false);
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(true);
	});

	it("starts collapsed when asked (a suburb is showing)", () => {
		const { container, getByRole } = card(full, { defaultOpen: false });
		expect(getByRole("button", { name: /Councils, centres & methodology/ }).getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(true);
	});
});
