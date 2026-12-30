/**
 * The corridor buffer ring (docs/features/toolkit/SPEC.md §4.2): the
 * region within `width` metres of a drawn line, as one closed ring of
 * lng/lat points.
 *
 * Construction: every offset point is `destinationPoint(vertex,
 * segmentBearing ± 90°, width)` — a point per segment end on each side
 * (a bevel join at interior vertices: both the incoming and the outgoing
 * segment's offsets are kept, so bends notch honestly instead of
 * mitering past the width). The two ends close with round caps sampled
 * as 16-segment arcs (`circleOutline`-style) — the two caps together add
 * 32 segments to the ring. Concave self-overlaps are left in place; the
 * overlay draws the ring with `fill-rule: evenodd` so an overlapping bend
 * does not double-darken (§4.2, §9).
 */
import type { LngLat } from "../map/geometry";
import { destinationPoint, initialBearing } from "../measure/geodesy";

/** Points per round end cap, `circleOutline`-style (16 segments each). */
export const CAP_SEGMENTS = 16;

/**
 * The corridor's closed ring. Fewer than two points or a non-positive
 * width give an empty ring. The last point is not repeated at the end
 * (the caller closes the path).
 */
export function corridorRing(
	points: readonly LngLat[],
	width: number,
): LngLat[] {
	const n = points.length;
	if (n < 2 || !(width > 0)) return [];

	// one bearing per segment
	const bearings: number[] = [];
	for (let i = 0; i + 1 < n; i++) {
		bearings.push(initialBearing(points[i], points[i + 1]));
	}

	// the right-side chain (bearing + 90°) and the left-side chain
	// (bearing − 90°): each segment's start and end offsets, in line order
	const right: LngLat[] = [];
	const left: LngLat[] = [];
	for (let i = 0; i + 1 < n; i++) {
		right.push(
			destinationPoint(points[i], bearings[i] + 90, width),
			destinationPoint(points[i + 1], bearings[i] + 90, width),
		);
		left.push(
			destinationPoint(points[i], bearings[i] - 90, width),
			destinationPoint(points[i + 1], bearings[i] - 90, width),
		);
	}

	const capStep = 180 / CAP_SEGMENTS;
	/** The start cap: from the left of v0 around the back to its right. */
	const startCap: LngLat[] = [];
	for (let j = 0; j < CAP_SEGMENTS; j++) {
		startCap.push(
			destinationPoint(points[0], bearings[0] - 90 - capStep * j, width),
		);
	}
	/**
	 * The end cap: from the right of the last vertex around the FRONT (the
	 * direction of travel) to its left — decreasing angles, or the cap
	 * would carve the start cap's area straight back out of the ring.
	 */
	const last = n - 2;
	const endCap: LngLat[] = [];
	for (let j = 0; j < CAP_SEGMENTS; j++) {
		endCap.push(
			destinationPoint(points[n - 1], bearings[last] + 90 - capStep * j, width),
		);
	}

	// one closed loop: cap (without its last point, which is right[0]),
	// the right chain, the far cap (without its last point, which is the
	// left chain's end), then the left chain back — its final point is
	// the ring's first, so it is dropped and the path's Z closes the loop
	return [...startCap, ...right, ...endCap, ...left.reverse().slice(0, -1)];
}
