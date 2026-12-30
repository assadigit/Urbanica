/**
 * Pure placement decisions shared by the DOM label overlays (no DOM, no
 * map): candidate rectangles, the viewport rule and the greedy pass. The
 * overlays project anchors and measure text, then ask these what to show.
 */
import {
	headerReservedTop,
	rectsOverlap,
	type LabelRect,
} from "./overlay";

export type Point = { x: number; y: number };

/** A rectangle of w×h centred on (cx, cy). */
export const rectAround = (
	cx: number,
	cy: number,
	w: number,
	h: number,
): LabelRect => ({
	x1: cx - w / 2,
	y1: cy - h / 2,
	x2: cx + w / 2,
	y2: cy + h / 2,
});

/**
 * Fully inside the viewport, below the header: a name cut off by the edge
 * or showing through the transparent header reads as a bug, so it is hidden
 * instead of clipped (the overlays' standing rule).
 */
export const rectInsideViewport = (
	rect: LabelRect,
	width: number,
	height: number,
	top = headerReservedTop,
): boolean =>
	rect.x1 >= 0 && rect.y1 >= top && rect.x2 <= width && rect.y2 <= height;

/** One place a label could sit: its text rectangle plus where to put the element. */
export type Slot = {
	rect: LabelRect;
	/** the element's transform target (the text centre) */
	point: Point;
	/** a label placed here is pushed this many slots from its home position */
	rank: number;
};

/** A label that may take one of several slots, in preference order. */
export type Candidate<K> = {
	key: K;
	/** higher wins (screen area, class priority…) */
	priority: number;
	slots: Slot[];
	/** place at the first slot even when it collides (hover, selection) */
	force?: boolean;
};

/**
 * Greedy placement: forced candidates first, then by priority (ties keep
 * input order — deterministic); each takes its first slot free of every
 * blocked rectangle and of everything placed before it. Returns the chosen
 * slot per placed key; a candidate with no free slot is simply not placed.
 */
export function placeGreedy<K>(
	candidates: Candidate<K>[],
	blocked: Iterable<LabelRect>,
): Map<K, Slot> {
	const taken: LabelRect[] = [...blocked];
	const placed = new Map<K, Slot>();
	const order = [...candidates].sort(
		(a, b) => Number(Boolean(b.force)) - Number(Boolean(a.force)) || b.priority - a.priority,
	);
	for (const candidate of order) {
		for (const slot of candidate.slots) {
			const free =
				candidate.force || !taken.some((rect) => rectsOverlap(slot.rect, rect));
			if (free) {
				placed.set(candidate.key, slot);
				taken.push(slot.rect);
				break;
			}
		}
	}
	return placed;
}

/**
 * Slots for a name beside a point symbol (centre dots): right, left, below,
 * above. `gap` clears the visible dot (not the 44 px hit area).
 */
export function pointSlots(
	point: Point,
	w: number,
	h: number,
	gap: number,
): Slot[] {
	return [
		{ point: { x: point.x + gap + w / 2, y: point.y }, rect: rectAround(point.x + gap + w / 2, point.y, w, h), rank: 0 },
		{ point: { x: point.x - gap - w / 2, y: point.y }, rect: rectAround(point.x - gap - w / 2, point.y, w, h), rank: 1 },
		{ point: { x: point.x, y: point.y + gap + h / 2 }, rect: rectAround(point.x, point.y + gap + h / 2, w, h), rank: 2 },
		{ point: { x: point.x, y: point.y - gap - h / 2 }, rect: rectAround(point.x, point.y - gap - h / 2, w, h), rank: 3 },
	];
}

/**
 * Slots for a name anchored inside an area (council names): centred on the
 * interior anchor, then one text height above and below it. The anchor is
 * deep inside the polygon, so a shifted name still sits over its area.
 */
export function areaSlots(
	anchor: Point,
	w: number,
	h: number,
): Slot[] {
	// centred, then one and two text heights above and below: the inner
	// councils are far smaller than their names, so a name two lines away
	// still reads as theirs and lets the cluster share the space
	return [0, -h, h, -2 * h, 2 * h, -3 * h, 3 * h].map((dy, rank) => ({
		point: { x: anchor.x, y: anchor.y + dy },
		rect: rectAround(anchor.x, anchor.y + dy, w, h),
		rank,
	}));
}

/**
 * Rings of increasing distance for a leader-line callout, nearest first.
 * `rings` bounds how far a name may travel from its anchor: the phone
 * keeps to the near rings so names stay over their councils on a narrow
 * screen; the desktop may reach further for the crowded inner cluster.
 */
export function calloutSlots(
	anchor: Point,
	w: number,
	h: number,
	gap: number,
	rings = 3,
): Slot[] {
	const slots: Slot[] = [];
	const diagonals: [number, number][] = [
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1],
		[1, 1],
		[-1, 1],
		[1, -1],
		[-1, -1],
	];
	for (let ring = 1; ring <= rings; ring++) {
		for (const [dx, dy] of diagonals) {
			const reach = ring === 1 ? 0 : (ring - 1) * 18;
			const cx = anchor.x + dx * (gap + w / 2 + reach);
			const cy = anchor.y + dy * (gap + h / 2 + reach);
			slots.push({
				point: { x: cx, y: cy },
				rect: rectAround(cx, cy, w, h),
				rank: slots.length,
			});
		}
	}
	return slots;
}

/**
 * Where the leader line ends at the callout's edge: the point of the
 * rectangle's border nearest the anchor (the centre of the near edge for a
 * cardinal offset, the near corner for a diagonal one).
 */
export function leaderEnd(
	slot: Slot,
	anchor: Point,
): Point {
	const { rect } = slot;
	const cx = (rect.x1 + rect.x2) / 2;
	const cy = (rect.y1 + rect.y2) / 2;
	const dx = anchor.x - cx;
	const dy = anchor.y - cy;
	if (dx === 0 && dy === 0) return { x: cx, y: cy };
	// scale from the centre until the rectangle border is hit
	const halfW = (rect.x2 - rect.x1) / 2;
	const halfH = (rect.y2 - rect.y1) / 2;
	const t = Math.min(
		dx === 0 ? Number.POSITIVE_INFINITY : halfW / Math.abs(dx),
		dy === 0 ? Number.POSITIVE_INFINITY : halfH / Math.abs(dy),
	);
	return { x: cx + dx * t, y: cy + dy * t };
}

/**
 * Text size of a label element; caches because a hidden element measures 0.
 * Measured with getBoundingClientRect — the fractional CSS-pixel box the
 * overlap gate itself measures. offsetWidth rounds to integers, and a label
 * that renders 62.4 px wide but places as 62 collides by four tenths of a
 * pixel: the St Kilda gate caught exactly that sliver between a Chemist
 * Warehouse pin and the Domino's beside it (Chromium renders the fractional
 * widths; the placement model must agree with the detector or "never
 * overlap" is only almost never). The translate transforms never scale, so
 * the transformed rect's width and height are the text's own.
 */
export const measureLabel = (
	id: string,
	element: HTMLElement,
	cache: Map<string, { w: number; h: number }>,
): { w: number; h: number } => {
	if (element.style.display !== "none") {
		const rect = element.getBoundingClientRect();
		cache.set(id, { w: rect.width, h: rect.height });
	}
	return cache.get(id) ?? { w: 0, h: 0 };
};

/**
 * The selected locality's bold label rectangle — what a centre label yields
 * to (round 4, the owner's lane-B direction). The registry order makes
 * locality names yield to centre names, but a *selected* locality is the
 * user's locked focus: the pass order alone lets the static centre label
 * sit beside its marker while the bold name lands on top of it (the
 * Melbourne central city collision). The rect is computed from the anchor
 * projection and the bold element's fractional client rect — never taken
 * from the one-frame-old registry, and never from an integer-rounded
 * offset size (measureLabel above explains why) — so it is exact at the
 * final camera and in the gate's own units. Null when the label cannot
 * be on screen: no anchor, no measurable element (hidden or absent), or
 * zero size.
 */
export const selectedLabelRect = (
	/** the selected locality's label anchor, projected to screen */
	anchor: Point | null,
	/** the bold `.suburb-label.is-selected` element (its client rect is the text box) */
	label: { getBoundingClientRect(): { width: number; height: number } } | null,
): LabelRect | null => {
	if (!anchor || !label) return null;
	const { width, height } = label.getBoundingClientRect();
	return width > 0 && height > 0
		? rectAround(anchor.x, anchor.y, width, height)
		: null;
};
