import { describe, expect, it, vi } from "vitest";
import {
	CIRCLE_LABEL_GAP,
	CIRCLE_LABEL_HEIGHT,
	HIT_RADIUS_MOUSE_PX,
	HIT_RADIUS_TOUCH_PX,
	MIN_LABEL_PX,
	estimateTextWidth,
	hitRadius,
	initialSpacing,
	layoutCircleLabels,
	nearestPoint,
	ringFitsViewport,
	segmentLabelText,
	segmentLabels,
} from "./layout";

describe("nearestPoint", () => {
	const points = [
		{ x: 10, y: 10 },
		{ x: 50, y: 50 },
		{ x: 100, y: 100 },
	];

	it("returns the index of the point within the radius", () => {
		expect(nearestPoint(points, { x: 52, y: 50 }, 8)).toBe(1);
		expect(nearestPoint(points, { x: 100, y: 100 }, 8)).toBe(2);
	});

	it("returns -1 when nothing is within the radius", () => {
		expect(nearestPoint(points, { x: 52, y: 50 }, 1)).toBe(-1);
		expect(nearestPoint(points, { x: 500, y: 500 }, 8)).toBe(-1);
	});

	it("counts a point exactly on the radius as a hit", () => {
		expect(nearestPoint([{ x: 8, y: 0 }], { x: 0, y: 0 }, 8)).toBe(0);
		expect(nearestPoint([{ x: 8, y: 0 }], { x: 0, y: 0 }, 7.999)).toBe(-1);
	});

	it("prefers the closest of several points in range", () => {
		const close = [
			{ x: 10, y: 0 },
			{ x: 3, y: 0 },
			{ x: 7, y: 0 },
		];
		expect(nearestPoint(close, { x: 0, y: 0 }, 8)).toBe(1);
	});

	it("breaks ties towards the lowest index", () => {
		const tied = [
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 5, y: 5 },
		];
		expect(nearestPoint(tied, { x: 5, y: 0 }, 10)).toBe(0);
	});

	it("returns -1 for an empty list", () => {
		expect(nearestPoint([], { x: 5, y: 5 }, 100)).toBe(-1);
	});
});

describe("ringFitsViewport", () => {
	const viewport = { width: 100, height: 80 };

	it("is true when every point is inside the viewport", () => {
		expect(
			ringFitsViewport(
				[
					{ x: 10, y: 10 },
					{ x: 90, y: 70 },
				],
				viewport,
			),
		).toBe(true);
	});

	it("counts the edges as inside", () => {
		expect(
			ringFitsViewport(
				[
					{ x: 0, y: 0 },
					{ x: 100, y: 80 },
				],
				viewport,
			),
		).toBe(true);
	});

	it("is false as soon as one point is outside, on any side", () => {
		expect(ringFitsViewport([{ x: 10, y: 10 }, { x: 100.5, y: 70 }], viewport)).toBe(false);
		expect(ringFitsViewport([{ x: 10, y: 10 }, { x: -0.5, y: 70 }], viewport)).toBe(false);
		expect(ringFitsViewport([{ x: 10, y: 10 }, { x: 50, y: 80.5 }], viewport)).toBe(false);
		expect(ringFitsViewport([{ x: 10, y: 10 }, { x: 50, y: -0.5 }], viewport)).toBe(false);
	});

	it("is false for an empty ring", () => {
		expect(ringFitsViewport([], viewport)).toBe(false);
	});
});

describe("initialSpacing", () => {
	const viewport = { width: 1000, height: 800 };
	/** A circle around (cx, cy) drawn at `pxPerM` pixels per metre: its four cardinal points. */
	const outlineAround =
		(cx: number, cy: number, pxPerM: number) =>
		(radiusM: number): { x: number; y: number }[] => {
			const r = radiusM * pxPerM;
			return [
				{ x: cx - r, y: cy },
				{ x: cx + r, y: cy },
				{ x: cx, y: cy - r },
				{ x: cx, y: cy + r },
			];
		};

	it("picks the largest spacing whose third circle fits", () => {
		const outline = vi.fn(outlineAround(500, 400, 0.01));
		// 3 × 10 km is 300 px: it fits in a 1000 × 800 view
		expect(initialSpacing(outline, viewport)).toBe(10000);
		// it asks about the largest first, and about the third circle (3 × the spacing)
		expect(outline.mock.calls[0]).toEqual([30000]);
	});

	it("picks a smaller spacing when the largest overflows", () => {
		// the centre sits 200 px from the left edge: 3 × 10 km (300 px) is cut off, 3 × 5 km (150 px) is not
		expect(initialSpacing(outlineAround(200, 400, 0.01), viewport)).toBe(5000);
		// at twice the scale only 3 × 2 km (120 px) fits
		expect(initialSpacing(outlineAround(200, 400, 0.02), viewport)).toBe(2000);
	});

	it("falls back to 250 m when nothing fits", () => {
		expect(initialSpacing(outlineAround(200, 400, 10), viewport)).toBe(250);
	});

	it("honours a custom fallback and an empty list of choices", () => {
		expect(initialSpacing(outlineAround(200, 400, 10), viewport, undefined, 42)).toBe(42);
		expect(initialSpacing(outlineAround(500, 400, 0.01), viewport, [], 42)).toBe(42);
	});

	it("respects a custom list of spacings", () => {
		// 3 × 700 m at 0.4 px/m is 840 px: too tall for 400 px above the centre; 3 × 300 m is 360 px: fits
		expect(initialSpacing(outlineAround(500, 400, 0.4), viewport, [100, 300, 700])).toBe(300);
		// whatever order the list is in, the largest fitting one wins
		expect(initialSpacing(outlineAround(500, 400, 0.4), viewport, [300, 700, 100])).toBe(300);
		// a list with a larger choice than the default can pick it
		expect(initialSpacing(outlineAround(500, 400, 0.01), viewport, [250, 12000])).toBe(12000);
	});

	it("does not reorder the list it was given", () => {
		const spacings = [300, 100];
		initialSpacing(outlineAround(500, 400, 0.01), viewport, spacings);
		expect(spacings).toEqual([300, 100]);
	});
});

describe("layoutCircleLabels", () => {
	/** A label for the circle of `radius` m whose north point is (400, y); labels are listed inner first. */
	const label = (radius: number, text: string, y: number) => ({ radius, text, x: 400, y });

	it("shows three well-separated labels, in input order, with their text width", () => {
		const labels = [label(250, "250 m", 300), label(500, "500 m", 260), label(1000, "1 km", 220)];
		const laidOut = layoutCircleLabels(labels);
		expect(laidOut.map((l) => l.shown)).toEqual([true, true, true]);
		expect(laidOut.map((l) => l.radius)).toEqual([250, 500, 1000]);
		expect(laidOut.map((l) => l.width)).toEqual([
			estimateTextWidth("250 m"),
			estimateTextWidth("500 m"),
			estimateTextWidth("1 km"),
		]);
		expect(laidOut[2]).toEqual({ radius: 1000, text: "1 km", x: 400, y: 220, width: estimateTextWidth("1 km"), shown: true });
	});

	it("keeps only the outermost when labels are 10 px apart", () => {
		const labels = [label(250, "250 m", 300), label(500, "500 m", 290)];
		expect(layoutCircleLabels(labels).map((l) => l.shown)).toEqual([false, true]);
		// three labels 8 px apart: the inner one overlaps the outermost too
		const tighter = [label(250, "250 m", 300), label(500, "500 m", 292), label(1000, "1 km", 284)];
		expect(layoutCircleLabels(tighter).map((l) => l.shown)).toEqual([false, false, true]);
	});

	it("shows the outer two and drops the inner one when only the inner pair collides", () => {
		// pills are 18 px tall: 14 px apart they overlap, exactly 18 px apart they only touch
		const labels = [label(250, "250 m", 132), label(500, "500 m", 118), label(1000, "1 km", 100)];
		expect(layoutCircleLabels(labels).map((l) => l.shown)).toEqual([false, true, true]);
	});

	it("compares an inner label with the labels shown, not with the ones dropped", () => {
		// inner and outermost are 24 px apart, so the inner one is shown even though the middle one (dropped) was in between
		const labels = [label(250, "250 m", 100), label(500, "500 m", 112), label(1000, "1 km", 124)];
		expect(layoutCircleLabels(labels).map((l) => l.shown)).toEqual([true, false, true]);
	});

	it("always shows the outermost label, however much it overlaps", () => {
		const stacked = [label(250, "250 m", 300), label(500, "500 m", 296), label(750, "750 m", 292), label(1000, "1 km", 288)];
		expect(layoutCircleLabels(stacked).map((l) => l.shown)).toEqual([false, false, false, true]);
		const sameSpot = [label(250, "250 m", 300), label(500, "500 m", 300)];
		expect(layoutCircleLabels(sameSpot).map((l) => l.shown)).toEqual([false, true]);
	});

	it("shows a single label", () => {
		expect(layoutCircleLabels([label(250, "250 m", 300)])).toEqual([
			{ radius: 250, text: "250 m", x: 400, y: 300, width: estimateTextWidth("250 m"), shown: true },
		]);
	});

	it("treats touching pills as not overlapping", () => {
		const labels = [label(250, "250 m", 120), label(500, "500 m", 120 - CIRCLE_LABEL_HEIGHT)];
		expect(layoutCircleLabels(labels).map((l) => l.shown)).toEqual([true, true]);
	});

	it("lays each pill out centred on its own x, so pills side by side do not collide", () => {
		// both 45 px wide: 40 px apart they overlap, 50 px apart they do not
		const touching = [
			{ radius: 250, text: "250 m", x: 100, y: 300 },
			{ radius: 500, text: "500 m", x: 140, y: 300 },
		];
		expect(layoutCircleLabels(touching).map((l) => l.shown)).toEqual([false, true]);
		const apart = [
			{ radius: 250, text: "250 m", x: 100, y: 300 },
			{ radius: 500, text: "500 m", x: 150, y: 300 },
		];
		expect(layoutCircleLabels(apart).map((l) => l.shown)).toEqual([true, true]);
	});

	it("returns nothing for no labels", () => {
		expect(layoutCircleLabels([])).toEqual([]);
	});

	it("returns new objects and leaves the input untouched", () => {
		const labels = [label(250, "250 m", 300), label(500, "500 m", 260)];
		const snapshot = labels.map((l) => ({ ...l }));
		const laidOut = layoutCircleLabels(labels);
		expect(laidOut[0]).not.toBe(labels[0]);
		expect(labels).toEqual(snapshot);
	});
});

describe("segmentLabels", () => {
	it("puts a label at each segment's midpoint with its length", () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
			{ x: 100, y: 100 },
		];
		expect(segmentLabels(points, [123.4, 567.8])).toEqual([
			{ x: 50, y: 0, lengthM: 123.4, shown: true },
			{ x: 100, y: 50, lengthM: 567.8, shown: true },
		]);
	});

	it("hides the label of a segment under 48 px on screen", () => {
		expect(segmentLabels([{ x: 0, y: 0 }, { x: 47, y: 0 }], [12])[0].shown).toBe(false);
		// measured on screen, so a short diagonal counts as short too (42 px)
		expect(segmentLabels([{ x: 0, y: 0 }, { x: 30, y: 30 }], [12])[0].shown).toBe(false);
	});

	it("shows the label of a segment of exactly 48 px", () => {
		expect(segmentLabels([{ x: 0, y: 0 }, { x: MIN_LABEL_PX, y: 0 }], [12])[0].shown).toBe(true);
		expect(segmentLabels([{ x: 0, y: 0 }, { x: MIN_LABEL_PX - 1, y: 0 }], [12])[0].shown).toBe(false);
		// a 40 × 40 diagonal is 57 px
		expect(segmentLabels([{ x: 0, y: 0 }, { x: 40, y: 40 }], [12])[0].shown).toBe(true);
	});

	it("uses 0 for a segment with no length given", () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
			{ x: 200, y: 0 },
		];
		expect(segmentLabels(points, []).map((l) => l.lengthM)).toEqual([0, 0]);
		expect(segmentLabels(points, [12]).map((l) => l.lengthM)).toEqual([12, 0]);
	});

	it("returns nothing for fewer than two points", () => {
		expect(segmentLabels([{ x: 0, y: 0 }], [12])).toEqual([]);
		expect(segmentLabels([], [])).toEqual([]);
	});
});

describe("constants", () => {
	it("the hit radius is 22 px for a coarse pointer and 8 px otherwise", () => {
		expect(hitRadius(true)).toBe(HIT_RADIUS_TOUCH_PX);
		expect(hitRadius(false)).toBe(HIT_RADIUS_MOUSE_PX);
		expect(HIT_RADIUS_TOUCH_PX).toBe(22);
		expect(HIT_RADIUS_MOUSE_PX).toBe(8);
	});

	it("a label shorter than 48 px is hidden", () => {
		expect(MIN_LABEL_PX).toBe(48);
	});

	it("the pill is 18 px tall with a 2 px gap to the circle", () => {
		expect(CIRCLE_LABEL_HEIGHT).toBe(18);
		expect(CIRCLE_LABEL_GAP).toBe(2);
	});

	it("estimates text width with a 28 px minimum", () => {
		expect(estimateTextWidth("")).toBe(28);
		expect(estimateTextWidth("a")).toBe(28);
		expect(estimateTextWidth("1 km")).toBe(39);
		expect(estimateTextWidth("250 m")).toBe(45);
		expect(estimateTextWidth("1.5 km")).toBe(51);
	});
});

/* ---- the bearing pill (the toolkit round's SPEC §4.1) ---- */

describe("segmentLabels with bearings", () => {
	it("carries the bearing alongside the length when one is given", () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
			{ x: 100, y: 100 },
		];
		const labels = segmentLabels(points, [1234, 567], [343.55, 180]);
		expect(labels[0]).toEqual({
			x: 50,
			y: 0,
			lengthM: 1234,
			bearing: 343.55,
			shown: true,
		});
		expect(labels[1].bearing).toBe(180);
	});

	it("keeps the two-argument output shape byte-identical (no bearing key)", () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
		];
		expect(segmentLabels(points, [12])).toEqual([
			{ x: 50, y: 0, lengthM: 12, shown: true },
		]);
		expect("bearing" in segmentLabels(points, [12])[0]).toBe(false);
	});

	it("maps a missing bearing to null, not undefined", () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
		];
		expect(segmentLabels(points, [12], [])[0].bearing).toBeNull();
	});
});

describe("segmentLabelText (§4.1: `1.24 km · 344° NNW`)", () => {
	it("composes distance, middot, integer degrees and the compass point", () => {
		expect(segmentLabelText(1240, 343.55)).toBe("1.24 km · 344° NNW");
	});

	it("renders the §6 display rows exactly", () => {
		expect(segmentLabelText(111000, 180)).toMatch(/· 180° S$/);
		expect(segmentLabelText(111000, 0)).toMatch(/· 0° N$/);
		expect(segmentLabelText(88000, 90.3)).toMatch(/· 90° E$/);
	});

	it("rounds degrees to the nearest integer, never padding", () => {
		expect(segmentLabelText(500, 4.6)).toContain("5° N");
		expect(segmentLabelText(500, 359.7)).toContain("0° N");
	});

	it("falls back to the distance alone without a bearing", () => {
		expect(segmentLabelText(850, null)).toBe("850 m");
		expect(segmentLabelText(850, undefined)).toBe("850 m");
	});
});
