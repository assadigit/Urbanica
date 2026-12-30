/**
 * Shared helpers for the DOM overlays (labels, controls) that sit on top
 * of the MapLibre canvas. DOM overlays instead of MapLibre symbol layers
 * keep typography under the project font stack and avoid glyph servers.
 */
import { useEffect, useRef } from "react";
import type { MapRef } from "react-map-gl/maplibre";

/**
 * Runs `update` on every map move (already throttled to the frame by the
 * map's own render loop) plus once immediately. Overlays write DOM styles
 * directly here so pans stay smooth without React re-renders.
 *
 * One handler is registered per component for its whole lifetime and the
 * latest `update` is read through a ref: re-subscribing on every
 * `useCallback` identity change would move the listener to the END of
 * the list — the pass order that the collision registry relies on
 * (suburbs first) would silently flip the first time a hover changed
 * the suburbs pass's dependencies.
 */
export function useOverlayUpdate(
	map: MapRef | undefined,
	update: () => void,
): void {
	const latest = useRef(update);
	useEffect(() => {
		latest.current = update;
	});
	useEffect(() => {
		if (!map) return;
		const handler = (): void => {
			latest.current();
		};
		map.on("move", handler);
		handler();
		return () => {
			map.off("move", handler);
		};
	}, [map]);
}

/**
 * The transparent header (logo + search, Agent D's .u-header) floats over
 * the map's top edge: 12 px padding + a 44 px row + 12 px padding = 68 px,
 * rounded to 70 so a name's glow does not touch the chrome either. The
 * overlays keep their text below it — a name showing through the header
 * reads as a bug ("Sunshine North" under the logo at the opening view,
 * the coordinator's review, PLAN task 2). Highlighted names (hover,
 * selection) still show anywhere, as they already do at the viewport edge.
 */
export const headerReservedTop = 70;

/**
 * A rectangle of label text on screen, used by the collision passes.
 */
export type LabelRect = { x1: number; y1: number; x2: number; y2: number };

/** True when two label rectangles overlap (strictly — touching edges don't). */
export const rectsOverlap = (a: LabelRect, b: LabelRect): boolean =>
	a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/**
 * Cross-layer label collision, without DOM reads. Every overlay pass
 * owns its rects: it clears them at the start of the pass (`clearOwnLabels`)
 * and re-publishes the ones it shows (`placeLabel`). A pass then yields
 * against everything else in the registry (`labelFrame`), which is the
 * fresh output of the passes that ran earlier this frame plus the
 * one-frame-old rects of passes that have not run yet (a direct
 * `update()` call outside a move — mount, fonts.ready — sees the last
 * frame's registry; the next move settles it).
 *
 * Owner tagging exists because a layer must never collide against its
 * own previous rects: the session-5 probe caught the bay caption hiding
 * against its own 18 ms-old rectangle when the fonts.ready pass re-ran
 * without a move in between. A global per-frame reset cannot fix that
 * (direct updates do not follow move order), but a pass that reclaims
 * its own rects can.
 *
 * Priority is the pass order (the registry order in MapCanvas): point
 * markers (centre dots and the CBD anchor — labels never cover a symbol),
 * the curated landmark illustrations (src/layers/landmarks — every name
 * pass below blocks on their rectangles, so a name moves or hides for an
 * illustration instead of covering it; at the overview the CBD callout
 * and council names otherwise hid all three tier-0 landmarks), the
 * central-city callout (round 2: it is the second half of the central-
 * city marker — target plus pill — and must sit beside its target, so it
 * now precedes the council names; REQUEST to amend CONTRACTS §5.3), council
 * names, centre names, locality names (hidden in the overview band,
 * always yielding to the passes above), then water captions, station names, park
 * names, precinct names and street names — each thinning itself around
 * whatever is already placed. Round 4 exception (the owner's lane-B
 * direction): the centre names also yield to a SELECTED locality's bold
 * label, computed fresh in CentreLabels (src/map/labelPlacement.ts
 * `selectedLabelRect`) because the locality pass runs later in every
 * frame — the registry's locality rects would be one frame old exactly
 * when the yield matters. The order is stable because useOverlayUpdate
 * registers one handler per component for its whole lifetime (see below).
 */
/**
 * Registry owners of the central-city callout, shared by the callout and
 * the council-name pass without an import cycle between their components.
 */
export const CBD_CALLOUT_OWNER = "cbd";

/**
 * Registry owner of the curated landmark illustrations. Their pass runs
 * right after the centre markers — before the CBD callout, council,
 * centre and suburb name passes — so those names yield to (move or hide
 * for) an illustration instead of the illustration vanishing under a
 * name: at the metropolitan overview the CBD callout and council names
 * otherwise hid all three tier-0 landmarks. Landmarks still yield to the
 * centre marker dots and to higher-priority landmarks, and a name never
 * overlaps an illustration because every later name pass blocks on these
 * rectangles.
 */
export const LANDMARKS_OWNER = "landmarks";

type PlacedLabel = { owner: string; rect: LabelRect };

const placedLabels: PlacedLabel[] = [];

/** Drop the owner's previous rectangles; call at the start of a pass. */
export const clearOwnLabels = (owner: string): void => {
	for (let i = placedLabels.length - 1; i >= 0; i--)
		if (placedLabels[i].owner === owner) placedLabels.splice(i, 1);
};

/** Every rectangle except the owner's own — what a pass yields against. */
export const labelFrame = (owner: string): LabelRect[] =>
	placedLabels
		.filter((placed) => placed.owner !== owner)
		.map((placed) => placed.rect);

/**
 * Only one owner's rectangles. A pass with several candidate positions per
 * label (council names, the CBD callout, centre names) blocks on exactly the
 * owners before it in the pass order, never on `labelFrame` — the frame
 * also holds the one-frame-old rectangles of the passes that have not run
 * yet, and a label choosing between slots would flicker between them from
 * stale rectangles while the map zooms.
 */
export const labelsOf = (owner: string): LabelRect[] =>
	placedLabels
		.filter((placed) => placed.owner === owner)
		.map((placed) => placed.rect);

/** Claim a rectangle for a visible label. */
export const placeLabel = (owner: string, rect: LabelRect): void => {
	placedLabels.push({ owner, rect });
};
