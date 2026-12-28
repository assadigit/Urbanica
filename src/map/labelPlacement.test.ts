import { describe, expect, it } from "vitest";
import {
	areaSlots,
	calloutSlots,
	leaderEnd,
	placeGreedy,
	pointSlots,
	rectAround,
	rectInsideViewport,
} from "./labelPlacement";

describe("placeGreedy", () => {
	it("places the highest priority first and drops what does not fit", () => {
		const placed = placeGreedy(
			[
				{ key: "small", priority: 1, slots: [{ point: { x: 100, y: 100 }, rect: rectAround(100, 100, 50, 10), rank: 0 }] },
				{ key: "big", priority: 5, slots: [{ point: { x: 100, y: 100 }, rect: rectAround(100, 100, 50, 10), rank: 0 }] },
			],
			[],
		);
		expect([...placed.keys()]).toEqual(["big"]);
	});

	it("takes the first free alternate slot", () => {
		const slots = areaSlots({ x: 100, y: 100 }, 50, 10);
		const placed = placeGreedy(
			[
				{ key: "a", priority: 2, slots },
				{ key: "b", priority: 1, slots },
			],
			[],
		);
		expect(placed.get("a")?.rank).toBe(0);
		expect(placed.get("b")?.rank).toBe(1);
	});

	it("yields to blocked rectangles (an earlier pass) and forces highlighted labels", () => {
		const blocked = [rectAround(100, 100, 50, 10)];
		const slot = { point: { x: 100, y: 100 }, rect: rectAround(100, 100, 50, 10), rank: 0 };
		expect(placeGreedy([{ key: "x", priority: 1, slots: [slot] }], blocked).size).toBe(0);
		expect(placeGreedy([{ key: "x", priority: 1, slots: [slot], force: true }], blocked).size).toBe(1);
	});

	it("breaks priority ties by input order (deterministic)", () => {
		const placed = placeGreedy(
			["a", "b", "c"].map((k) => ({ key: k, priority: 1, slots: [{ point: { x: 10, y: 10 }, rect: rectAround(10, 10, 5, 5), rank: 0 }] })),
			[],
		);
		expect([...placed.keys()]).toEqual(["a"]);
	});
});

describe("slots", () => {
	it("point slots clear the dot and prefer the right", () => {
		const [right, left] = pointSlots({ x: 50, y: 50 }, 20, 10, 11);
		expect(right.rect.x1).toBe(61);
		expect(left.rect.x2).toBe(39);
		expect(right.point.y).toBe(50);
	});

	it("callout slots ring the anchor, nearest first", () => {
		const slots = calloutSlots({ x: 100, y: 100 }, 40, 12, 12);
		expect(slots).toHaveLength(24);
		expect(Math.hypot(slots[0].point.x - 100, slots[0].point.y - 100)).toBeLessThan(
			Math.hypot(slots[16].point.x - 100, slots[16].point.y - 100),
		);
	});

	it("the leader ends on the pill border nearest the anchor", () => {
		const slot = { point: { x: 150, y: 100 }, rect: rectAround(150, 100, 40, 12), rank: 0 };
		expect(leaderEnd(slot, { x: 100, y: 100 })).toEqual({ x: 130, y: 100 });
	});

	it("viewport rule keeps names below the header and inside the canvas", () => {
		expect(rectInsideViewport(rectAround(100, 60, 50, 10), 800, 600)).toBe(false);
		expect(rectInsideViewport(rectAround(100, 100, 50, 10), 800, 600)).toBe(true);
		expect(rectInsideViewport(rectAround(795, 100, 50, 10), 800, 600)).toBe(false);
	});
});
