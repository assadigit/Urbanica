import { describe, expect, it } from "vitest";
import {
	areaSlots,
	calloutSlots,
	leaderEnd,
	placeGreedy,
	pointSlots,
	rectAround,
	rectInsideViewport,
	selectedLabelRect,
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

describe("selectedLabelRect — the selected locality's bold label (round 4)", () => {
	/** a stand-in for the bold element: its client rect is the text box */
	const boldBox = (width: number, height: number) => ({
		getBoundingClientRect: () => ({ width, height }),
	});

	it("centres the bold text box on the projected anchor, at the measured bold size", () => {
		const rect = selectedLabelRect({ x: 500, y: 250 }, boldBox(70.5, 18));
		expect(rect).toEqual({ x1: 500 - 35.25, y1: 250 - 9, x2: 500 + 35.25, y2: 250 + 9 });
	});

	it("is null when the label cannot be on screen: no anchor, no element, or hidden (zero size)", () => {
		expect(selectedLabelRect(null, boldBox(70, 18))).toBeNull();
		expect(selectedLabelRect({ x: 500, y: 250 }, null)).toBeNull();
		// a hidden element's client rect is zero — a hidden label never blocks
		expect(selectedLabelRect({ x: 500, y: 250 }, boldBox(0, 0))).toBeNull();
	});

	it("a centre label whose slot would sit on the bold label takes another slot instead", () => {
		// the bold "Melbourne" at the selected anchor…
		const bold = selectedLabelRect({ x: 400, y: 300 }, boldBox(71, 18));
		if (bold === null) throw new Error("selectedLabelRect returned null");
		// …and the "Melbourne central city" label beside a marker at the same
		// place: its right slot (rank 0) and left slot (rank 1) both sit on
		// the bold text, the below slot is the first free one. (At the real
		// camera the below slot also meets the CBD pill, so the label settles
		// above its marker — the greedy pass's job is only to find a free slot.)
		const slots = pointSlots({ x: 403, y: 300 }, 114, 16, 11);
		expect(rectsOverlapStrict(slots[0].rect, bold), "right slot collides").toBe(true);
		expect(rectsOverlapStrict(slots[1].rect, bold), "left slot collides").toBe(true);
		const free = slots.find((slot) => !rectsOverlapStrict(slot.rect, bold));
		expect(free?.rank).toBe(2);
	});
});

const rectsOverlapStrict = (
	a: { x1: number; y1: number; x2: number; y2: number },
	b: { x1: number; y1: number; x2: number; y2: number },
) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
