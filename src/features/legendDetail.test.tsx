// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ROAD_WIDTH } from "../layers/detail/index";
import { TRANSIT_LINE } from "../layers/transit/index";
import { theme } from "../map/theme";
import { MapLegend } from "./ScopeCard";

/**
 * The grouped map key of the map-detail round (orchestrator/CONTRACTS-DETAIL
 * §6–§8): every symbol the contract draws has a row in its group, with a
 * swatch that carries the §7 token of `src/map/theme.ts`. The expected
 * colours are read from the theme object — never typed as literals — so
 * the test fails when the legend stops following a token, and passes
 * unchanged when Agent B calibrates a value.
 */


type ThemeToken = keyof typeof theme;
/** The contract's symbols by group: [row entry, theme token, casing or halo token?]. */
const SYMBOLS = {
	roads: [
		["freeway", "freeway", "freewayCasing"],
		["arterial", "arterial", "arterialCasing"],
		["street", "street", "streetCasing"],
		["lane", "lane", "streetCasing"],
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
		["taxi-rank", "taxiRankDot", "stationDotCasing"],
	],
	places: [
		["landmark", "landmarkDot", "stationDotCasing"],
		["market", "marketPin"],
		["discount-chain", "discountPin"],
		["op-shop", "opShopPin"],
		["chemist", "chemistPin"],
		["fruit-veg", "fruitVegDot", "stationDotCasing"],
		["supermarket", "supermarketDot"],
		// Round 4 — the newcomer retail kinds (CONTRACTS-DETAIL §2.2, §7.1)
		["cheap-eats", "cheapEatsDot", "stationDotCasing"],
		["budget-supermarket", "budgetSupermarketDot", "stationDotCasing"],
		["discount-chemist", "discountChemistPin"],
		["middle-east-grocer", "middleEastGrocerPin"],
		["iranian-grocer", "iranianGrocerPin"],
		["printing", "printingPin"],
		["bicycle-shop", "bicycleShopPin"],
		["library", "landmarkDot", "stationDotCasing"],
	],
	// Round 4 — the services and facilities groups (CONTRACTS-DETAIL §2.2, §6–§7)
	services: [
		["medical-centre", "medicalCentreDot", "stationDotCasing"],
		["bank", "bankDot", "stationDotCasing"],
		["government-service", "governmentServicePin"],
		["community-centre", "communityCentreDot", "stationDotCasing"],
		["budget-gym", "budgetGymDot", "stationDotCasing"],
		["aquatic-centre", "aquaticCentreDot", "stationDotCasing"],
	],
	facilities: [
		["bbq", "bbqDot", "stationDotCasing"],
		["outdoor-gym", "outdoorGymDot", "stationDotCasing"],
		["bicycle-repair", "bicycleRepairDot", "stationDotCasing"],
		["picnic-site", "picnicSiteDot", "stationDotCasing"],
		["beach", "beachFill"],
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
	"cheap-eats": "Cheap eats",
	"budget-supermarket": "Budget supermarket",
	"discount-chemist": "Discount chemist",
	"middle-east-grocer": "Middle Eastern grocer",
	"iranian-grocer": "Iranian grocer",
	printing: "Printing and stationery",
	"bicycle-shop": "Bicycle shop",
	library: "Library",
	"medical-centre": "Medical centre",
	bank: "Bank",
	"government-service": "Government service centre",
	"community-centre": "Community centre",
	"budget-gym": "Budget gym",
	"aquatic-centre": "Aquatic centre",
	bbq: "Free public BBQ",
	"outdoor-gym": "Outdoor gym",
	"bicycle-repair": "Bicycle repair stand",
	"picnic-site": "Picnic spot",
	beach: "Beach",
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
	"cheap-eats": "dot",
	"budget-supermarket": "dot",
	"discount-chemist": "pin",
	"middle-east-grocer": "pin",
	"iranian-grocer": "pin",
	printing: "pin",
	"bicycle-shop": "pin",
	library: "dot",
	"medical-centre": "dot",
	bank: "dot",
	"government-service": "pin",
	"community-centre": "dot",
	"budget-gym": "dot",
	"aquatic-centre": "dot",
	bbq: "dot",
	"outdoor-gym": "dot",
	"bicycle-repair": "dot",
	"picnic-site": "dot",
	beach: "dot",
};

const TITLES: Record<string, string> = {
	seifa: "Socio-economic profile, 2021",
	roads: "Roads",
	transit: "Public transport",
	stops: "Stops",
	places: "Places",
	services: "Essential services",
	facilities: "Free facilities",
};

const card = () => render(<MapLegend />);
const row = (container: HTMLElement, group: string, entry: string) =>
	container.querySelector<HTMLElement>(`[data-group="${group}"] [data-entry="${entry}"]`);
const swatchOf = (container: HTMLElement, group: string, entry: string) =>
	row(container, group, entry)?.querySelector<HTMLElement>(".u-swatch");
const custom = (el: HTMLElement | null | undefined, prop: string) => el?.style.getPropertyValue(prop).trim();

afterEach(cleanup);

describe("grouped map key — structure (CONTRACTS-DETAIL §6)", () => {
	it('is one group named "Map key" holding the seven titled groups in order', () => {
		const { container } = card();
		const key = container.querySelector<HTMLElement>(".u-legend");
		expect(key?.getAttribute("role")).toBe("group");
		expect(key?.getAttribute("aria-label")).toBe("Map key");
		const groups = [...container.querySelectorAll<HTMLElement>(".u-legend-group")];
		expect(groups.map((group) => group.dataset.group)).toEqual(["seifa", "roads", "transit", "stops", "places", "services", "facilities"]);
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

	it("has no coverage/centres group (owner request)", () => { const { container } = card(); expect(container.querySelector('[data-group="coverage"]')).toBeNull(); expect(container.textContent).not.toContain("Coverage and centres"); });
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
		/* pins are drawn as the map draws them: a disc with a rim and a core
		   (CSS pseudo-elements, so only the class is checkable here) */
		for (const entry of ["market", "discount-chain", "op-shop", "chemist"]) {
			expect(container.querySelector(`[data-entry="${entry}"] span.u-swatch-pin`), entry).toBeTruthy();
		}
	});

	it("says the supermarket dot is never named", () => {
		const { container, getByText } = card();
		expect(getByText("Shown without a name")).toBeTruthy();
		expect(row(container, "places", "supermarket")?.querySelector(".u-legend-sub")?.textContent).toBe("Shown without a name");
	});
});

describe("grouped map key — swatch weights and opacities follow the layer definitions", () => {
	/* The map's numbers come from Agent B's layer modules (the same
	   objects the style is built from), so a change there fails here
	   until the swatches follow. The shell itself imports only the theme
	   tokens — never the layer modules, which belong to the lazily
	   loaded map chunk. */
	const swatch = (container: HTMLElement, entry: string) => container.querySelector<HTMLElement>(`[data-entry="${entry}"] .u-swatch`);
	const num = (el: HTMLElement | null, prop: string) => {
		const value = el?.style.getPropertyValue(prop).trim() ?? "";
		return value === "" ? undefined : Number.parseFloat(value);
	};

	it("gives the transit lines the opacity and the width order of TRANSIT_LINE", () => {
		const { container } = card();
		for (const [entry, mode] of [["train-line", "train"], ["vline", "train"], ["tram-line", "tram"], ["bus-route", "bus"]] as const) {
			expect(num(swatch(container, entry), "--u-swatch-o"), entry).toBe(TRANSIT_LINE[mode].opacity);
			/* twice the zoom-12 width: the lines are 1–2 px where they show, too thin for a key */
			expect(num(swatch(container, entry), "--u-swatch-w"), entry).toBe(TRANSIT_LINE[mode].width[0] * 2);
		}
		expect(num(swatch(container, "train-line"), "--u-swatch-w")).toBeGreaterThan(num(swatch(container, "tram-line"), "--u-swatch-w") ?? 0);
		expect(num(swatch(container, "tram-line"), "--u-swatch-w")).toBeGreaterThan(num(swatch(container, "bus-route"), "--u-swatch-w") ?? 0);
		/* V/Line is the train line dashed, in the same colour and opacity */
		expect(swatch(container, "vline")?.className).toContain("u-swatch-line-dashed");
		expect(num(swatch(container, "vline"), "--u-swatch-o")).toBe(num(swatch(container, "train-line"), "--u-swatch-o"));
	});

	it("keeps the road hierarchy of ROAD_WIDTH in the swatch weights", () => {
		const { container } = card();
		const weight = (entry: string) => num(swatch(container, entry), "--u-swatch-w") ?? 0;
		expect(weight("freeway")).toBeGreaterThan(weight("arterial"));
		expect(weight("arterial")).toBeGreaterThan(weight("street"));
		expect(weight("street")).toBeGreaterThan(weight("lane"));
		/* the fill widths at zoom 15 (§7.2) are in the same order */
		const at = (kind: keyof typeof ROAD_WIDTH) => {
			const [w14, w15] = ROAD_WIDTH[kind].fill;
			return w14 + ((w15 - w14) * (15 - 14)) / (15.5 - 14);
		};
		expect(at("freeway")).toBeGreaterThan(at("arterial"));
		expect(at("arterial")).toBeGreaterThan(at("street"));
		expect(at("street")).toBeGreaterThan(at("lane"));
		/* lanes carry the map's white casing; nothing else in the key gets an opacity */
		expect(custom(swatch(container, "lane"), "--u-swatch-2")).toBe(theme.streetCasing);
		for (const entry of ["freeway", "arterial", "street", "lane", "footpath", "railway", "tram-track"]) {
			expect(num(swatch(container, entry), "--u-swatch-o"), entry).toBeUndefined();
		}
	});
});
