/**
 * Zoom bands (orchestrator/CONTRACTS.md §5.3, spec.md §8.5).
 *
 * Which name hierarchy owns the map is a function of zoom, not of the
 * dataset: the band decides what is eligible, the collision registry decides
 * what survives. Thresholds are the contract's starting values; they are
 * calibrated here against screenshots at 1280×800 and 390×844 (see
 * docs/progress/B-MAP-LAYERS.md) and must be re-checked once the real
 * geometry is integrated.
 *
 *   overview    z <  9.5   council names own the map; no locality labels
 *   transition  9.5 – 10.5 council names fade, big localities enter
 *   locality    10.5 – 13  locality names own the map; council names hidden
 *   detail      z ≥ 13     existing street/station/park detail, precincts
 */
export type ZoomBand = "overview" | "transition" | "locality" | "detail";

/** Lower zoom edge of each band (inclusive). */
export const ZOOM_BANDS = {
	transition: 9.5,
	locality: 10.5,
	detail: 13,
} as const;

/** Classifies a (possibly fractional) zoom into its band. */
export function zoomBand(zoom: number): ZoomBand {
	if (zoom >= ZOOM_BANDS.detail) return "detail";
	if (zoom >= ZOOM_BANDS.locality) return "locality";
	if (zoom >= ZOOM_BANDS.transition) return "transition";
	return "overview";
}

/**
 * Locality names never render in the overview band (spec §8.1) — not even a
 * hovered or selected one; the preview panel carries the name there.
 */
export const localityLabelsAllowed = (band: ZoomBand): boolean =>
	band !== "overview";

/**
 * Council names are shown in the overview and transition bands and hidden
 * from the locality band up, where locality names are primary (§8.3).
 */
export const councilLabelsAllowed = (band: ZoomBand): boolean =>
	band === "overview" || band === "transition";

/** Opacity of a council name at a zoom: 1 in overview, fading across transition. */
// The floor keeps the dimmed name at ≥ 4.5:1 on every fill (0.68 measured
// 5.0–5.6:1) so the transition band never shows sub-contrast text.
export const COUNCIL_FADE_FLOOR = 0.68;

/**
 * The council-label emphasis at a zoom (CSS opacity). Constant 1 through the
 * overview band, then a linear fade to COUNCIL_FADE_FLOOR across the
 * transition band; from the locality band the labels are hidden instead.
 * Driven by camera position, not by a timer, so it needs no animation and is
 * identical under prefers-reduced-motion.
 */
export function councilEmphasis(zoom: number): number {
	if (zoom <= ZOOM_BANDS.transition) return 1;
	if (zoom >= ZOOM_BANDS.locality) return COUNCIL_FADE_FLOOR;
	const t =
		(zoom - ZOOM_BANDS.transition) /
		(ZOOM_BANDS.locality - ZOOM_BANDS.transition);
	return 1 - t * (1 - COUNCIL_FADE_FLOOR);
}
