/**
 * Map copy for keys Agent C has not added yet on this branch.
 *
 * Every new English string belongs in src/i18n/en.ts (CONTRACTS §6) and is
 * consumed through `t()`. The reset button's name (map.resetView) and the
 * lock marker's text (map.lockOutsideCoverage) landed with Agent C's PR #44
 * and are read with `t()` like every other string. A key this lane still
 * needs is a REQUEST (docs/progress/B-MAP-LAYERS.md) and the literal below
 * stands in until the key lands; the dictionary is read directly so the
 * stand-in is replaced automatically — no second edit here.
 */
import { en } from "../i18n/en";
import { t } from "../i18n/index";

/** Keys still requested from Agent C, with the literal used until each lands. */
export const requestedMapStrings = {
	"map.lockAriaLabel": "Outside metropolitan Melbourne",
} as const;

export type RequestedMapKey = keyof typeof requestedMapStrings;

/** The dictionary entry for a requested key, else its literal stand-in. */
export const tRequested = (key: RequestedMapKey): string => {
	const text = (en as unknown as Record<string, unknown>)[key];
	return typeof text === "string" && text !== "" ? text : requestedMapStrings[key];
};

/** The reset button's accessible name (src/i18n, Agent C's key). */
export const metropolitanViewLabel = (): string => t("map.resetView");

/** The lock marker's visible text (src/i18n, Agent C's key). */
export const lockCaption = (): string => t("map.lockOutsideCoverage");
