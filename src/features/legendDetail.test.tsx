// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { theme } from "../map/theme";
import { ScopeCard } from "./ScopeCard";
import type { ScopeData } from "./scope";

/**
 * The grouped map key of the map-detail round (orchestrator/CONTRACTS-DETAIL
 * §6–§8): every symbol the contract draws has a row in its group, with a
 * swatch that carries the §7 token of `src/map/theme.ts`. The expected
 * colours are read from the theme object — never typed as literals — so
 * the test fails when the legend stops following a token, and passes
 * unchanged when Agent B calibrates a value.
 */

const full: ScopeData = {
	councils: [],
	centres: [],
	centralCity: [],
	generatedAt: null,
	localities: null,
	covered: false,
};

type ThemeToken = keyof typeof theme;
/** The contract's symbols by group: [row entry, theme token, casing or halo token?]. */
const SYMBOLS = {
	roads: [
		["freeway", "freeway", "freewayCasing"],
		["arterial", "arterial", "arterialCasing"],
		["street", "street", "streetCasing"],
		["lane", "lane"],
		["footpath", "footpath"],
	],
	transit: [
		["railway", "railway"],
		["tram-track", "tramTrack"],
		["train-line", "trainLine"],
		["vline", "trainLine"],
		["tram-line", "tramLine"],
		["bus-route", "busLine"],
	],
	stops: [
		["station", "stationDot", "stationDotCasing"],
		["tram-stop", "tramStopDot", "stationDotCasing"],
		["bus-stop", "busStopDot", "stationDotCasing"],
		["taxi-rank", "taxiRankDot"],
	],
	places: [
		["landmark", "landmarkDot", "stationDotCasing"],
		["market", "marketPin"],
		["discount-chain", "discountPin"],
		["op-shop", "opShopPin"],
		["chemist", "chemistPin"],
		["fruit-veg", "fruitVegDot"],
		["supermarket", "supermarketDot"],
	],
} as const satisfies Record<string, readonly (readonly [entry: string, token: ThemeToken, second?: ThemeToken])[]>;

/** The row's label text (src/i18n/en.ts → legend.*). */
const LABELS: Record<string, string> = {
	freeway: "Freeway",
	arterial: "Arterial road",
	street: "Street",
	lane: "Lane or alley",
	footpath: "Footpath",
	railway: "Railway line",
	"tram-track": "Tram track",
	"train-line": "Train line",
	vline: "V/Line train",
	"tram-line": "Tram line",
	"bus-route": "Bus routes",
	station: "Railway station",
	"tram-stop": "Tram stop",
	"bus-stop": "Bus stop",
	"taxi-rank": "Taxi rank",
	landmark: "Landmark",
	market: "Market",
	"discount-chain": "Discount store",
	"op-shop": "Op shop",
	chemist: "Chemist",
	"fruit-veg": "Fruit and vegetable shop",
	supermarket: "Supermarket",
};

/** A line symbol is a line swatch, a point a dot or a pin (brief §1; §3.2 V/Line dashed, §6 footpath dashed). */
const SHAPE: Record<string, string> = {
	freeway: "line",
	arterial: "line",
	street: "line",
	lane: "line",
	footpath: "line-dashed",
	railway: "railway",
	"tram-track": "line",
	"train-line": "line",
	vline: "line-dashed",
	"tram-line": "line",
	"bus-route": "line",
	station: "dot",
	"tram-stop": "dot",
	"bus-stop": "dot",
	"taxi-rank": "dot",
	landmark: "dot",
	market: "pin",
	"discount-chain": "pin",
	"op-shop": "pin",
	chemist: "pin",
	"fruit-veg": "dot",
	supermarket: "dot",
};

const TITLES: Record<string, string> = {
	coverage: "Coverage and centres",
	roads: "Roads",
	transit: "Public transport",
	stops: "Stops",
	places: "Places",
};

const card = () => render(<ScopeCard scope={full} />);
const row = (container: HTMLElement, group: string, entry: string) =>
	container.querySelector<HTMLElement>(`[data-group="${group}"] [data-entry="${entry}"]`);
const swatchOf = (container: HTMLElement, group: string, entry: string) =>
	row(container, group, entry)?.querySelector<HTMLElement>(".u-swatch");
const custom = (el: HTMLElement | null | undefined, prop: string) => el?.style.getPropertyValue(prop).trim();

afterEach(cleanup);

describe("grouped map key — structure (CONTRACTS-DETAIL §6)", () => {
	it('is one group named "Map key" holding the five titled groups in order', () => {
		const { container } = card();
		const key = container.querySelector<HTMLElement>(".u-legend");
		expect(key?.getAttribute("role")).toBe("group");
		expect(key?.getAttribute("aria-label")).toBe("Map key");
		const groups = [...container.querySelectorAll<HTMLElement>(".u-legend-group")];
		expect(groups.map((group) => group.dataset.group)).toEqual(["coverage", "roads", "transit", "stops", "places"]);
		for (const group of groups) {
			/* each group is named by its own heading */
			const heading = group.querySelector<HTMLHeadingElement>("h3.u-legend-heading");
			expect(heading?.textContent, group.dataset.group ?? "").toBe(TITLES[group.dataset.group ?? ""]);
			expect(heading?.id).toBeTruthy();
			expect(group.getAttribute("aria-labelledby")).toBe(heading?.id);
			expect(group.getAttribute("role")).toBe("group");
			/* and holds a list (role="list" is deliberate for VoiceOver) */
			expect(group.querySelector("ul.u-legend-list")?.getAttribute("role")).toBe("list");
		}
	});

	it("keeps the coverage rows in the first group and adds the detail groups whatever the scope data", () => {
		/* with no scope data at all the coverage group shrinks to its two
		   unconditional rows; the detail groups are not data-dependent */
		const { container } = card();
		expect([...container.querySelectorAll<HTMLElement>('[data-group="coverage"] .u-legend-row')].map((el) => el.dataset.entry)).toEqual(["active", "regional"]);
		for (const group of ["roads", "transit", "stops", "places"]) {
			expect(container.querySelectorAll(`[data-group="${group}"] .u-legend-row`).length, group).toBe(SYMBOLS[group as keyof typeof SYMBOLS].length);
		}
	});
});

describe("grouped map key — every contract symbol with its §7 colour", () => {
	it("lists every symbol of §6 once, in its group, with its label", () => {
		const { container } = card();
		for (const [group, symbols] of Object.entries(SYMBOLS)) {
			const entries = [...container.querySelectorAll<HTMLElement>(`[data-group="${group}"] .u-legend-row`)].map((el) => el.dataset.entry);
			expect(entries, group).toEqual(symbols.map(([entry]) => entry));
			for (const [entry] of symbols) {
				expect(row(container, group, entry)?.textContent, entry).toContain(LABELS[entry]);
			}
		}
		/* the whole key holds no symbol row twice */
		const all = [...container.querySelectorAll<HTMLElement>(".u-legend-row[data-entry]")].map((el) => el.dataset.entry ?? "");
		const detail = all.filter((entry) => entry in LABELS);
		expect(new Set(detail).size).toBe(detail.length);
	});

	it("paints every swatch with its token of src/map/theme.ts, casing and halo included", () => {
		const { container } = card();
		for (const [group, symbols] of Object.entries(SYMBOLS)) {
			for (const [entry, token, second] of symbols) {
				const swatch = swatchOf(container, group, entry);
				expect(swatch, `${group}/${entry} has a swatch`).toBeTruthy();
				expect(custom(swatch, "--u-swatch"), `${entry} colour`).toBe(theme[token]);
				if (second) expect(custom(swatch, "--u-swatch-2"), `${entry} casing or halo`).toBe(theme[second]);
				else expect(custom(swatch, "--u-swatch-2"), `${entry} has no second colour`).toBe("");
			}
		}
	});

	it("draws a line as a line and a point as a dot or a pin, dashed where the map dashes", () => {
		const { container } = card();
		for (const [group, symbols] of Object.entries(SYMBOLS)) {
			for (const [entry] of symbols) {
				const swatch = swatchOf(container, group, entry);
				expect(swatch?.classList.contains(`u-swatch-${SHAPE[entry]}`), `${entry} is a ${SHAPE[entry]}`).toBe(true);
				/* decorative: the text carries the meaning */
				expect(swatch?.getAttribute("aria-hidden")).toBe("true");
			}
		}
		/* pins are the shell's location-pin path in the layer's colour */
		for (const entry of ["market", "discount-chain", "op-shop", "chemist"]) {
			const pin = container.querySelector(`[data-entry="${entry}"] svg.u-swatch-pin path`);
			expect(pin?.getAttribute("fill-rule"), entry).toBe("evenodd");
		}
	});

	it("says the supermarket dot is never named", () => {
		const { container, getByText } = card();
		expect(getByText("Shown without a name")).toBeTruthy();
		expect(row(container, "places", "supermarket")?.querySelector(".u-legend-sub")?.textContent).toBe("Shown without a name");
	});
});
