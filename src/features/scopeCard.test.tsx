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

describe("ScopeCard (councils & centres; legend floats separately)", () => {
	it("holds council index, key centres and methodology, with no legend or coverage rows", () => {
		const { container, getByText } = card(full);
		expect(getByText("31 council areas")).toBeTruthy();
		expect(container.querySelector(".u-legend")).toBeNull();
		expect(container.textContent).not.toContain("Coverage and centres");
		expect(container.textContent).not.toContain("Outside metropolitan Melbourne");
		expect(container.textContent).not.toMatch(/urban growth boundary/i);
		expect(container.querySelector('[data-testid="council-index"]')).not.toBeNull();
		expect(container.querySelector('[data-testid="key-centres"]')).not.toBeNull();
		expect(container.querySelector('[data-testid="methodology"]')).not.toBeNull();
	});
	it("omits council/centre lists when their data is absent, methodology stays", () => {
		const empty: ScopeData = { councils: [], centres: [], centralCity: [], generatedAt: null, localities: null, covered: false };
		const { container } = card(empty);
		expect(container.querySelector('[data-testid="council-index"]')).toBeNull();
		expect(container.querySelector('[data-testid="key-centres"]')).toBeNull();
		expect(container.querySelector('[data-testid="methodology"]')).not.toBeNull();
	});
	it("methodology drops the 31 count when not covered", () => {
		const thirty = { ...full, councils: councils31.slice(0, 30), covered: false };
		const { container, queryByText } = card(thirty);
		expect(queryByText(/31 council areas/)).toBeNull();
		fireEvent.click(container.querySelector('[data-testid="methodology"] button') as HTMLButtonElement);
		expect(container.textContent).not.toContain("31 metropolitan LGAs");
		expect(container.textContent).toContain("official boundaries of the metropolitan LGAs");
	});
});

describe("ScopeCard skyline band and count pill (visual-fidelity round, Agent C §2)", () => {
	const band = (container: HTMLElement) => container.querySelector<HTMLElement>(".u-skyband");

	it("renders the skyline as pure decoration: aria-hidden, no text, no accessible label", () => {
		const { container } = card(full);
		expect(band(container)).not.toBeNull();
		const sky = band(container)?.querySelector("svg.u-skyline");
		expect(sky).toBeTruthy();
		expect(sky?.getAttribute("aria-hidden")).toBe("true");
		expect(sky?.getAttribute("focusable")).toBe("false");
		/* no glyph and no <title>/<desc>: the strip must never speak */
		expect(sky?.querySelector("text, title, desc")).toBeNull();
		expect(sky?.textContent).toBe("");
		/* the composition is anchored to its bottom and cropped to the
		   band's width, so its height is the band's at every width */
		expect(sky?.getAttribute("preserveAspectRatio")).toBe("xMidYMax slice");
	});

	it("shows the '{count} council areas' pill with a decorative pin while the index holds exactly the 31 LGAs", () => {
		const { container, getByTestId } = card(full);
		const pill = getByTestId("scope-pill");
		expect(pill.textContent).toBe("31 council areas");
		/* the pill sits on the band, not in a row of its own */
		expect(band(container)?.contains(pill)).toBe(true);
		const pin = pill.querySelector("svg.u-pin");
		expect(pin?.getAttribute("aria-hidden")).toBe("true");
		expect(pin?.textContent).toBe("");
	});

	it("renders no pill for any other count — the legend's neutral copy carries the coverage", () => {
		for (const count of [0, 30, 32]) {
			const councils = Array.from({ length: count }, (_, index) => ({
				lgaId: `lga-${index}`,
				name: `Council ${index}`,
				officialName: `Council ${index} City`,
			}));
			const { container, queryByTestId } = card({ ...full, councils, covered: false });
			expect(queryByTestId("scope-pill")).toBeNull();
			/* the band itself is not data-dependent */
			expect(band(container)).not.toBeNull();
			expect(container.textContent).not.toMatch(/\d+ council areas/);
		}
	});

	it("follows the scope's covered flag, not the raw length of the list", () => {
		const { queryByTestId } = card({ ...full, covered: false });
		expect(queryByTestId("scope-pill")).toBeNull();
	});

	it("keeps the band inside the collapsible body so the title row never moves", () => {
		const { container } = card(full);
		const body = container.querySelector(".u-scope-body");
		expect(body?.contains(band(container))).toBe(true);
		expect(band(container)?.closest(".u-scope-body")).toBe(body);
	});
});

describe("ScopeCard disclosure", () => {
	it("is open by default and collapses to its title row", () => {
		const { container, getByRole } = card(full);
		const toggle = getByRole("button", { name: /Councils & centres/ });
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(false);
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(true);
	});

	it("starts collapsed when asked (a suburb is showing)", () => {
		const { container, getByRole } = card(full, { defaultOpen: false });
		expect(getByRole("button", { name: /Councils & centres/ }).getAttribute("aria-expanded")).toBe("false");
		expect(container.querySelector(".u-scope-body")?.hasAttribute("hidden")).toBe(true);
	});
});
