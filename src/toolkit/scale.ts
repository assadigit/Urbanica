/**
 * The scale bar's maths (docs/features/toolkit/SPEC.md §3.4): pick the
 * largest 1-2-5 round distance whose bar is at most 140 px long (and never
 * under 56 px), and the representative fraction for the export footer.
 *
 * Pure functions. `mPerPx` comes from the projection at the current view —
 * haversine(unproject([0,0]), unproject([100,0])) / 100 — so zoom and pitch
 * are absorbed without approximations.
 */
import { groupThousands } from "../measure/format";

/** The bar is never longer than this (§3.4). */
export const MAX_BAR_PX = 140;
/** …and never shorter than this. */
export const MIN_BAR_PX = 56;

/** 1-2-5 ladder from 1 m to 5 000 km, ascending. */
const LADDER_M: readonly number[] = (() => {
	const values: number[] = [];
	for (let decade = 1; decade <= 1_000_000; decade *= 10) {
		values.push(decade, 2 * decade, 5 * decade);
	}
	return values;
})();

export type ScaleBarChoice = {
	/** the round distance the bar shows, metres */
	metres: number;
	/** the bar's length, CSS px (a whole number) */
	px: number;
};

/**
 * The largest 1-2-5 distance whose bar fits within 140 px. Because
 * 140 / 56 = 2.5 and no gap in the 1-2-5 ladder exceeds a factor of 2.5,
 * the choice is always at least 56 px long — the minimum is structural,
 * not a fallback (the proof is in the test).
 */
export function chooseScaleBar(mPerPx: number): ScaleBarChoice {
	const usable = Number.isFinite(mPerPx) && mPerPx > 0 ? mPerPx : 1;
	let best = LADDER_M[0];
	for (const metres of LADDER_M) {
		if (metres / usable <= MAX_BAR_PX) best = metres;
	}
	return { metres: best, px: Math.round(best / usable) };
}

/**
 * The representative fraction's denominator: 1 px on screen is `mPerPx`
 * metres, and CSS assumes 96 px per inch (0.0254 m) — so N = mPerPx × 96 /
 * 0.0254. Two significant figures for display (§4.3).
 */
export function representativeFraction(mPerPx: number): number {
	if (!Number.isFinite(mPerPx) || mPerPx <= 0) return 0;
	const n = (mPerPx * 96) / 0.0254;
	if (n < 10) return Math.round(n);
	const exponent = Math.floor(Math.log10(n));
	const power = 10 ** (exponent - 1);
	return Math.round(n / power) * power;
}

/** `1:1,800,000` — the denominator grouped like every other number here. */
export function formatRf(denominator: number): string {
	return `1:${groupThousands(denominator)}`;
}
