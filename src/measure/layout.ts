/**
 * Screen-space geometry for the measuring overlay. Pure functions, no DOM and
 * no map: coordinates are CSS pixels from `map.project()`. The overlay
 * projects and draws; these decide what is hit, what fits and what is labelled.
 * See docs/features/measure/SPEC.md §3.3 and §3.5.
 */
import { compass16 } from "./geodesy";
import { formatDistance } from "./format";
import { tm } from "./strings";

export type ScreenPoint = { x: number; y: number };
export type Viewport = { width: number; height: number };

/** A segment shorter than this on screen gets no label (spec §3.3). */
export const MIN_LABEL_PX = 48;
/** "Tap the last point again" tolerance, mouse. */
export const HIT_RADIUS_MOUSE_PX = 8;
/** Same, touch. */
export const HIT_RADIUS_TOUCH_PX = 22;
/** Pill height of a circle label. */
export const CIRCLE_LABEL_HEIGHT = 18;
/** Gap between a pill and the circle line it names. */
export const CIRCLE_LABEL_GAP = 2;

export const hitRadius = (coarsePointer: boolean): number =>
	coarsePointer ? HIT_RADIUS_TOUCH_PX : HIT_RADIUS_MOUSE_PX;

/**
 * Index of the point closest to `at` within `radius`, or −1 when none is.
 * Ties go to the lowest index.
 */
export function nearestPoint(
	points: readonly ScreenPoint[],
	at: ScreenPoint,
	radius: number,
): number {
	let best = -1;
	let bestDistance = Number.POSITIVE_INFINITY;
	for (let i = 0; i < points.length; i++) {
		const point = points[i];
		const distance = Math.hypot(point.x - at.x, point.y - at.y);
		if (distance <= radius && distance < bestDistance) {
			best = i;
			bestDistance = distance;
		}
	}
	return best;
}

/** True when every point lies inside the viewport, edges included. An empty ring is false. */
export function ringFitsViewport(
	ring: readonly ScreenPoint[],
	viewport: Viewport,
): boolean {
	if (ring.length === 0) return false;
	return ring.every(
		(point) =>
			point.x >= 0 &&
			point.x <= viewport.width &&
			point.y >= 0 &&
			point.y <= viewport.height,
	);
}

const DEFAULT_SPACINGS: readonly number[] = [250, 500, 1000, 2000, 5000, 10000];

/**
 * The spacing to start with (spec §3.5): the largest choice whose third
 * circle fits inside the visible map, else `fallback`. `outline(radiusM)`
 * gives the screen points of the circle of that radius around the centre.
 */
export function initialSpacing(
	outline: (radiusM: number) => ScreenPoint[],
	viewport: Viewport,
	spacings: readonly number[] = DEFAULT_SPACINGS,
	fallback = 250,
): number {
	const bySize = [...spacings].sort((a, b) => b - a);
	for (const spacing of bySize) {
		if (ringFitsViewport(outline(3 * spacing), viewport)) return spacing;
	}
	return fallback;
}

/** An estimate for an 11 px sans-serif label in a pill. */
export const estimateTextWidth = (text: string): number =>
	Math.max(28, Math.round(14 + text.length * 6.2));

export type CircleLabelInput = {
	radius: number;
	text: string;
	/** the north point of the circle, where its label sits */
	x: number;
	y: number;
};

export type CircleLabel = CircleLabelInput & {
	width: number;
	shown: boolean;
};

type Rect = { x1: number; y1: number; x2: number; y2: number };

/** Strict overlap — touching edges do not count (mirrors `rectsOverlap` in src/map/overlay.ts). */
const rectsOverlap = (a: Rect, b: Rect): boolean =>
	a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/**
 * Which circle labels to show (spec §3.5). `labels` arrive in ascending
 * radius, each at its circle's north point. A pill is centred on `x` and
 * sits just above the circle line. Walking from the outermost inwards, the
 * outermost is always shown and each inner one only where its pill overlaps
 * no pill already shown. Output order and length match the input.
 */
export function layoutCircleLabels(
	labels: readonly CircleLabelInput[],
): CircleLabel[] {
	const widths = labels.map((label) => estimateTextWidth(label.text));
	const rects: Rect[] = labels.map((label, i) => {
		const half = widths[i] / 2;
		return {
			x1: label.x - half,
			y1: label.y - CIRCLE_LABEL_HEIGHT - CIRCLE_LABEL_GAP,
			x2: label.x + half,
			y2: label.y - CIRCLE_LABEL_GAP,
		};
	});
	const shown = labels.map(() => false);
	const shownRects: Rect[] = [];
	for (let i = labels.length - 1; i >= 0; i--) {
		const isOutermost = i === labels.length - 1;
		if (isOutermost || !shownRects.some((rect) => rectsOverlap(rects[i], rect))) {
			shown[i] = true;
			shownRects.push(rects[i]);
		}
	}
	return labels.map((label, i) => ({
		...label,
		width: widths[i],
		shown: shown[i],
	}));
}

export type SegmentLabel = {
	/** the segment's midpoint */
	x: number;
	y: number;
	lengthM: number;
	/**
	 * The segment's initial great-circle bearing, degrees true — present
	 * only when the caller passed bearings (the toolkit round's §4.1); the
	 * two-argument output shape is unchanged so existing assertions hold.
	 */
	bearing?: number | null;
	shown: boolean;
};

/**
 * One label per consecutive pair of points: at the midpoint, carrying
 * `lengthsM[i]` (0 when absent) and shown only when the segment is at least
 * `MIN_LABEL_PX` long on screen (spec §3.3). `bearings[i]` (degrees true,
 * null when unknown) rides along for the pill text when given.
 */
export function segmentLabels(
	points: readonly ScreenPoint[],
	lengthsM: readonly number[],
	bearings?: readonly (number | null)[],
): SegmentLabel[] {
	const labels: SegmentLabel[] = [];
	for (let i = 0; i + 1 < points.length; i++) {
		const a = points[i];
		const b = points[i + 1];
		labels.push({
			x: (a.x + b.x) / 2,
			y: (a.y + b.y) / 2,
			lengthM: lengthsM[i] ?? 0,
			...(bearings ? { bearing: bearings[i] ?? null } : {}),
			shown: Math.hypot(b.x - a.x, b.y - a.y) >= MIN_LABEL_PX,
		});
	}
	return labels;
}

/**
 * The segment pill's text (the toolkit round's §4.1): `1.24 km · 344° NNW`
 * — the measure distance, a middot, degrees true as an integer, then the
 * 16-point compass abbreviation. Without a bearing it is the distance
 * alone (the pre-bearing pill).
 */
export function segmentLabelText(
	lengthM: number,
	bearing: number | null | undefined,
): string {
	const distance = formatDistance(lengthM);
	if (bearing == null) return distance;
	return tm("measure.segment", {
		distance,
		bearing: tm("measure.bearing", {
			deg: Math.round(bearing) % 360,
			compass: compass16(bearing),
		}),
	});
}
