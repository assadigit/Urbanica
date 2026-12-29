/**
 * Map copy for keys Agent C has not added yet on this branch.
 *
 * Every new English string belongs in src/i18n/en.ts (CONTRACTS §6) and is
 * consumed through `t()`; that file is Agent C's, so a key this lane needs
 * is a REQUEST (docs/progress/B-MAP-LAYERS.md) and the literal below stands
 * in until the key lands. The dictionary is read directly so the stand-in
 * is replaced automatically the moment Agent C adds the key — no second
 * edit here. `fallbacks` lists the exact keys and texts requested.
 */
import { en } from "../i18n/en";

/** Keys requested from Agent C, with the literal used until each lands. */
export const requestedMapStrings = {
	"map.metropolitanView": "Metropolitan view",
	"map.lockLabel": "Outside MVP coverage",
	"map.lockAriaLabel": "Outside current MVP coverage",
} as const;

export type RequestedMapKey = keyof typeof requestedMapStrings;

/** The dictionary entry for a requested key, else its literal stand-in. */
export const tRequested = (key: RequestedMapKey): string => {
	const text = (en as unknown as Record<string, unknown>)[key];
	return typeof text === "string" && text !== ""
		? text
		: requestedMapStrings[key];
};
