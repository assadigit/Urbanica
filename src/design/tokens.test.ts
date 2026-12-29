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
 */

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8") as string;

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
	["--u-detail-landmark", "#5b6b7a"],
	["--u-detail-landmark-label", "#3f4247"],
	["--u-detail-road-name-major", "#7a7a78"],
	["--u-detail-road-name-minor", "#8b8b89"],
] as const;

describe("detail colour tokens (CONTRACTS-DETAIL §7)", () => {
	it.each(CONTRACT_COLOURS)("%s is %s", (token, value) => {
		expect(css).toContain(`${token}: ${value};`);
	});

	it("pins the small-park green to Agent B's calibrated value (read from the drawn detail-park fill, 30 December 2026)", () => {
		// pinned, not patterned: the legend swatch must not drift from the map
		expect(css).toContain("--u-detail-park-small: #d5e9cb;");
	});
});
