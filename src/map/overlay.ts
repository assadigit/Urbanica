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
		attachFreezeTracker(map);
		const handler = (): void => {
			latest.current();
		};
		map.on("move", handler);
		// the settle pass: placement was frozen for the whole pan (see
		// PlacementFreeze below), so one full pass at moveend re-decides
		// who shows at the resting camera. The freeze tracker clears
		// before this handler runs (it attached first), so this pass is
		// a normal, unfrozen one.
		map.on("moveend", handler);
		handler();
		return () => {
			map.off("move", handler);
			map.off("moveend", handler);
		};
	}, [map]);
}

/**
 * Drag stability (owner report, 2026-12-31): map names wiggled and
 * glitched while dragging. Every placement pass re-ran its greedy
 * collision decision on every move frame, and although the relative
 * geometry of names at a constant zoom never changes while panning,
 * the *candidate set* does — names entering the viewport margin, rects
 * crossing the edge-clipping rule, blockers appearing and vanishing —
 * so visible names kept re-picking displaced slots, popping in and out
 * and freeing each other to jump, all mid-drag.
 *
 * The fix is the landmark rule applied to names: while the camera is
 * panning at (nearly) constant zoom, placement decisions are frozen.
 * A pass records what it showed (element, geographic anchor, slot
 * offset) after each normal pass; during a pan it only translates
 * those elements with their anchors — no re-slotting, no churn, no
 * flicker — and one settle pass at moveend re-decides at rest. A zoom
 * change unfreezes immediately (generalisation must follow zoom), as
 * does any non-move update (hover, selection, toggle, fonts).
 */
type FreezeState = { moving: boolean; startZoom: number };
const freezeStates = new WeakMap<object, FreezeState>();
const freezeAttached = new WeakSet<object>();

/** Exported for unit tests; the hook attaches it on mount. */
export function attachFreezeTracker(map: MapRef): void {
	if (freezeAttached.has(map)) return;
	freezeAttached.add(map);
	const state: FreezeState = { moving: false, startZoom: 0 };
	freezeStates.set(map, state);
	map.on("movestart", () => {
		state.moving = true;
		state.startZoom = map.getZoom();
	});
	map.on("moveend", () => {
		state.moving = false;
	});
}

/** True while panning at constant zoom: placement must not re-decide. */
export function isPlacementFrozen(map: MapRef): boolean {
	const state = freezeStates.get(map);
	// The threshold is not zero: panning against the map bounds at the
	// opening view makes MapLibre's constrain nudge the zoom a little
	// mid-drag (seen on Firefox phone), and that must not unfreeze
	// placement and re-slot names. A deliberate zoom gesture crosses
	// 0.35 quickly and then placement follows the zoom as before; slot
	// offsets scale with the zoom while frozen (see PlacementFreeze).
	return (
		Boolean(state?.moving) &&
		Math.abs(map.getZoom() - (state?.startZoom ?? 0)) < 0.35
	);
}

/** One shown label, remembered so a pan can translate it without re-deciding. */
export type FrozenLabel = {
	element: HTMLElement;
	/** geographic anchor the slot offset is measured from */
	anchor: [number, number];
	/** slot centre minus anchor projection, px (0,0 for on-anchor names) */
	dx: number;
	dy: number;
	/** collision rectangle size, republished while frozen */
	w: number;
	h: number;
};

/**
 * A pass's frozen placement. `record` after every normal pass; at the
 * top of the pass, `apply` returns true when frozen and the recorded
 * labels have simply been translated with the map (their rectangles
 * republished for later passes), so the pass returns early.
 */
export class PlacementFreeze {
	private entries: FrozenLabel[] = [];

	record(entries: FrozenLabel[]): void {
		this.entries = entries;
	}

	apply(
		map: MapRef,
		owner: string,
		show?: (element: HTMLElement, x: number, y: number) => void,
	): boolean {
		// even an empty recorded set freezes: a pass that showed nothing
		// at drag start must not pop a name in mid-drag when a slot frees
		if (!isPlacementFrozen(map)) return false;
		clearOwnLabels(owner);
		const startZoom = freezeStates.get(map)?.startZoom ?? map.getZoom();
		const scale = 2 ** (map.getZoom() - startZoom);
		for (const entry of this.entries) {
			const point = map.project(entry.anchor);
			const x = point.x + entry.dx * scale;
			const y = point.y + entry.dy * scale;
			if (show) {
				show(entry.element, x, y);
			} else {
				if (entry.element.style.display !== "")
					entry.element.style.display = "";
				entry.element.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0)`;
			}
			placeLabel(owner, {
				x1: x - entry.w / 2,
				y1: y - entry.h / 2,
				x2: x + entry.w / 2,
				y2: y + entry.h / 2,
			});
		}
		return true;
	}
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
 * illustration instead of covering it; they only render from zoom 12.5,
 * never at the metropolitan overview), the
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
 * name. Landmarks render only from zoom 12.5 (never the overview) and
 * still yield to the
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
