import { describe, expect, it } from "vitest";
import {
	clearOwnLabels,
	labelFrame,
	placeLabel,
	rectsOverlap,
} from "./overlay";

describe("rectsOverlap", () => {
	const a = { x1: 10, y1: 10, x2: 50, y2: 20 };

	it("is true for a real intersection in either axis order", () => {
		expect(rectsOverlap(a, { x1: 40, y1: 15, x2: 60, y2: 30 })).toBe(true);
		expect(rectsOverlap({ x1: 40, y1: 15, x2: 60, y2: 30 }, a)).toBe(true);
	});

	it("is false for touching edges (strict overlap)", () => {
		expect(rectsOverlap(a, { x1: 50, y1: 10, x2: 70, y2: 20 })).toBe(false);
		expect(rectsOverlap(a, { x1: 0, y1: 0, x2: 10, y2: 30 })).toBe(false);
	});

	it("is false for disjoint rectangles", () => {
		expect(rectsOverlap(a, { x1: 100, y1: 100, x2: 110, y2: 110 })).toBe(
			false,
		);
	});

	it("treats an empty rect as colliding with nothing", () => {
		expect(rectsOverlap(a, { x1: 5, y1: 5, x2: 5, y2: 5 })).toBe(false);
	});
});

describe("the cross-layer label registry", () => {
	it("accumulates placements in priority order", () => {
		placeLabel("suburbs", { x1: 0, y1: 70, x2: 80, y2: 82 });
		placeLabel("stations", { x1: 100, y1: 70, x2: 160, y2: 82 });
		expect(labelFrame("parks")).toHaveLength(2);
		expect(labelFrame("parks")[0].x1).toBe(0);
		expect(labelFrame("parks")[1].x1).toBe(100);
		clearOwnLabels("suburbs");
		clearOwnLabels("stations");
	});

	it("hides only the owner's own rects, so a layer never self-collides", () => {
		placeLabel("water", { x1: 0, y1: 70, x2: 80, y2: 82 });
		placeLabel("suburbs", { x1: 100, y1: 70, x2: 160, y2: 82 });
		// water re-running (a fonts.ready pass without a move between)
		// must not see its own previous rectangle
		expect(labelFrame("water")).toHaveLength(1);
		expect(labelFrame("water")[0].x1).toBe(100);
		// but every other layer yields to both
		expect(labelFrame("parks")).toHaveLength(2);
		clearOwnLabels("water");
		clearOwnLabels("suburbs");
	});

	it("clearOwnLabels reclaims exactly the owner's rectangles", () => {
		placeLabel("suburbs", { x1: 0, y1: 70, x2: 80, y2: 82 });
		placeLabel("suburbs", { x1: 200, y1: 70, x2: 260, y2: 82 });
		placeLabel("parks", { x1: 400, y1: 70, x2: 480, y2: 82 });
		clearOwnLabels("suburbs");
		// only the park rect remains, and it is what suburbs would yield
		// against (labelFrame excludes the caller's own rects)
		expect(labelFrame("suburbs")).toHaveLength(1);
		expect(labelFrame("suburbs")[0].x1).toBe(400);
		clearOwnLabels("parks");
		expect(labelFrame("suburbs")).toHaveLength(0);
	});
});
