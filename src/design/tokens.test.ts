// @ts-expect-error — no type definitions for "node:fs" in this project (src/design/icons/icons.css.test.ts pattern)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The map-detail round's colour tokens (orchestrator/CONTRACTS-DETAIL §7)
 * as a contract test: every new detail colour exists in tokens.css with the
 * contract's value, so Agent B's mirror in src/map/theme.ts and the layer
 * control's swatches cannot silently drift from the committed contract. A
 * deliberate value change (Agent B's calibration) updates this table with
 * the contract amendment — never by deleting a row.
 *
 * The second describe block closes the loop the other way: every detail
 * colour Agent B's GL paint reads from src/map/theme.ts must equal the CSS
 * variable the swatches read, so the legend and the map cannot drift apart
 * (REQUEST C-1, docs/progress/C-UI-SHELL.md). The table lists the pairs
 * that exist on both sides; Agent B's Session-2 constants (taxi, shopping,
 * landmark, road names) extend it when they land — a new detail* constant
 * in theme.ts gets its row here in the same change as its token.
 *
 * Session 3 (2026-12-30) added the Session-2 rows: taxi, landmark (dot and
 * label), shopping (both dot classes) and the road names — every constant
 * that has a --u-detail-* twin. The five constants then without a twin
 * (detailTaxiOutline, detailTaxiLabel, detailShoppingLabel,
 * detailTramStopLabel, and the earlier transitTrainCasing) were REQUEST
 * C-7; the owner approved the twins on 2026-12-31, so they now have
 * variables and rows in both tables below (no visual change).
 */

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8") as string;
const themeSource = readFileSync(
	new URL("../map/theme.ts", import.meta.url),
	"utf8",
) as string;

const CONTRACT_COLOURS: readonly [token: string, value: string][] = [
	["--u-detail-freeway-casing", "#d9d4c9"],
	["--u-detail-arterial-casing", "#dedad2"],
	["--u-detail-street-casing", "#e3e1dc"],
	["--u-detail-road-line", "#ffffff"],
	["--u-detail-lane", "#e8e6e2"],
	["--u-detail-footpath", "#d8d6d2"],
	["--u-detail-rail", "#9a968f"],
	["--u-detail-tram-track", "#c47a5a"],
	["--u-detail-tram-line", "#00754a"],
	["--u-detail-bus-line", "#e87722"],
	["--u-detail-station", "#1d1d1f"],
	["--u-detail-tram-stop", "#00754a"],
	["--u-detail-bus-stop", "#e87722"],
	["--u-detail-taxi", "#f2b705"],
	["--u-detail-shopping-owner", "#7a3ea1"],
	["--u-detail-shopping-other", "#b58ac9"],
	["--u-detail-newcomer-iranian", "#c79127"],
	["--u-detail-newcomer-government", "#1d2f4e"],
	/* Round 4 — the REQUEST-1 port: the newcomer retail classes, the
	   everyday services, the free facilities and the beach fill */
	["--u-detail-shopping-cheap-eats", "#d97706"],
	["--u-detail-shopping-middle-east", "#9f3b3b"],
	["--u-detail-shopping-iranian", "#c79127"],
	["--u-detail-shopping-printing", "#756a58"],
	["--u-detail-shopping-bicycle", "#3d7a68"],
	["--u-detail-service-medical", "#3d6b8f"],
	["--u-detail-service-bank", "#6a7f3f"],
	["--u-detail-service-community", "#7a5c8f"],
	["--u-detail-service-gym", "#8f4a5f"],
	["--u-detail-service-aquatic", "#3a8fa8"],
	["--u-detail-facility-bbq", "#bf5b2b"],
	["--u-detail-facility-outdoor-gym", "#7d8a4a"],
	["--u-detail-facility-bicycle-repair", "#4a8a6f"],
	["--u-detail-facility-picnic", "#8a6f9e"],
	["--u-detail-beach", "#ece0c4"],
	["--u-detail-landmark", "#5b6b7a"],
	["--u-detail-landmark-label", "#3f4247"],
	["--u-detail-road-name-major", "#7a7a78"],
	["--u-detail-road-name-minor", "#8b8b89"],
	/* Agent B's calibrated small-park green (theme.detailPark), replacing
	   the contract's "one step lighter than the Vicmap park green" starting
	   point (#d9edcf) after the fixture screenshots */
	["--u-detail-park-small", "#d5e9cb"],
	/* C-7 twins, owner-approved 2026-12-31 */
	["--u-detail-taxi-outline", "#1d1d1f"],
	["--u-detail-taxi-label", "#3f4247"],
	["--u-detail-shopping-label", "#3f4247"],
	["--u-detail-tram-stop-label", "#00754a"],
	["--u-detail-train-casing", "#ffffff"],
] as const;

describe("detail colour tokens (CONTRACTS-DETAIL §7)", () => {
	it.each(CONTRACT_COLOURS)("%s is %s", (token, value) => {
		expect(css).toContain(`${token}: ${value};`);
	});
});

describe("the legend swatches mirror Agent B's GL paint (theme.ts)", () => {
	const token = (name: string): string => {
		const match = new RegExp(`${name}:\\s*(#[0-9a-f]{6});`).exec(css);
		if (!match) throw new Error(`${name} is not defined in tokens.css`);
		return match[1];
	};
	const paint = (name: string): string => {
		const match = new RegExp(`${name}:\\s*"(#[0-9a-f]{6})"`).exec(themeSource);
		if (!match) throw new Error(`${name} is not defined in src/map/theme.ts`);
		return match[1];
	};

	/** theme.ts constant → tokens.css variable (names differ where the
	 * contract's token vocabulary and B's paint vocabulary diverge). */
	const MIRROR: readonly [constant: string, cssVariable: string][] = [
		["detailFreewayCasing", "--u-detail-freeway-casing"],
		["detailArterialCasing", "--u-detail-arterial-casing"],
		["detailStreetCasing", "--u-detail-street-casing"],
		["detailRoadLine", "--u-detail-road-line"],
		["detailLane", "--u-detail-lane"],
		["detailFootpath", "--u-detail-footpath"],
		["detailRail", "--u-detail-rail"],
		["detailTramTrack", "--u-detail-tram-track"],
		["detailPark", "--u-detail-park-small"],
		["detailTramStop", "--u-detail-tram-stop"],
		["detailBusStop", "--u-detail-bus-stop"],
		["transitTram", "--u-detail-tram-line"],
		["transitBus", "--u-detail-bus-line"],
		/* Agent B's Session-2 constants (session-3 rows): taxi, landmark,
		   shopping and the road names — each pairs with the session-1 CSS
		   variable of the same contract §7 value */
		["detailTaxi", "--u-detail-taxi"],
		["detailLandmarkDot", "--u-detail-landmark"],
		["detailLandmarkLabel", "--u-detail-landmark-label"],
		["detailShoppingOwner", "--u-detail-shopping-owner"],
		["detailShoppingOther", "--u-detail-shopping-other"],
		/* the newcomer layer's curated pins (Round 4): both swatch-read, so
		   both are mirrored (the label colour is GL-only, like the shopping
		   label's) */
		["detailNewcomerIranian", "--u-detail-newcomer-iranian"],
		["detailNewcomerGovernment", "--u-detail-newcomer-government"],
		/* the REQUEST-1 port's colour twins (Round 4): every dot and fill the
		   legend swatch reads */
		["detailShoppingCheapEats", "--u-detail-shopping-cheap-eats"],
		["detailShoppingMiddleEast", "--u-detail-shopping-middle-east"],
		["detailShoppingIranian", "--u-detail-shopping-iranian"],
		["detailShoppingPrinting", "--u-detail-shopping-printing"],
		["detailShoppingBicycle", "--u-detail-shopping-bicycle"],
		["detailServiceMedical", "--u-detail-service-medical"],
		["detailServiceBank", "--u-detail-service-bank"],
		["detailServiceCommunity", "--u-detail-service-community"],
		["detailServiceGym", "--u-detail-service-gym"],
		["detailServiceAquatic", "--u-detail-service-aquatic"],
		["detailFacilityBbq", "--u-detail-facility-bbq"],
		["detailFacilityOutdoorGym", "--u-detail-facility-outdoor-gym"],
		["detailFacilityBicycleRepair", "--u-detail-facility-bicycle-repair"],
		["detailFacilityPicnic", "--u-detail-facility-picnic"],
		["detailBeach", "--u-detail-beach"],
		["detailRoadNameMajor", "--u-detail-road-name-major"],
		["detailRoadNameMinor", "--u-detail-road-name-minor"],
		/* C-7 twins, owner-approved 2026-12-31 */
		["detailTaxiOutline", "--u-detail-taxi-outline"],
		["detailTaxiLabel", "--u-detail-taxi-label"],
		["detailShoppingLabel", "--u-detail-shopping-label"],
		["detailTramStopLabel", "--u-detail-tram-stop-label"],
		["transitTrainCasing", "--u-detail-train-casing"],
	] as const;

	it.each(MIRROR)("%s paints what the legend swatch shows", (constant, cssVariable) => {
		expect(paint(constant)).toBe(token(cssVariable));
	});
});
