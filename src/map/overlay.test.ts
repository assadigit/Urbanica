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


import {
	attachFreezeTracker,
	isPlacementFrozen,
	labelsOf,
	PlacementFreeze,
} from "./overlay";
import type { MapRef } from "react-map-gl/maplibre";

/** A minimal fake map: event registry + a project() that pans by an offset. */
function fakeMap() {
	const handlers = new Map<string, (() => void)[]>();
	let zoom = 11.5;
	let offset = { x: 0, y: 0 };
	const map = {
		on: (event: string, handler: () => void) => {
			handlers.set(event, [...(handlers.get(event) ?? []), handler]);
		},
		off: (event: string, handler: () => void) => {
			handlers.set(
				event,
				(handlers.get(event) ?? []).filter((h) => h !== handler),
			);
		},
		emit: (event: string) => {
			for (const handler of handlers.get(event) ?? []) handler();
		},
		getZoom: () => zoom,
		setZoom: (z: number) => {
			zoom = z;
		},
		panBy: (dx: number, dy: number) => {
			offset = { x: offset.x + dx, y: offset.y + dy };
		},
		project: (anchor: [number, number]) => ({
			x: anchor[0] + offset.x,
			y: anchor[1] + offset.y,
		}),
	};
	return map as typeof map & MapRef;
}

describe("placement freeze while panning (owner report, 2026-12-31)", () => {
	it("freezes only during a constant-zoom move and translates recorded labels", () => {
		const map = fakeMap();
		attachFreezeTracker(map);
		const freeze = new PlacementFreeze();
		const element = { style: { display: "none", transform: "" } } as HTMLElement;
		freeze.record([
			{ element, anchor: [100, 100], dx: 0, dy: -14, w: 60, h: 12 },
		]);

		// at rest: not frozen, apply declines and touches nothing
		expect(isPlacementFrozen(map)).toBe(false);
		expect(freeze.apply(map, "test-owner")).toBe(false);
		expect(element.style.display).toBe("none");

		// pan at constant zoom: frozen; the label translates exactly
		// with its anchor, keeping its slot offset, and republishes
		map.emit("movestart");
		map.panBy(40, 10);
		expect(isPlacementFrozen(map)).toBe(true);
		expect(freeze.apply(map, "test-owner")).toBe(true);
		expect(element.style.display).toBe("");
		expect(element.style.transform).toContain("translate3d(140px, 96px, 0)");
		expect(labelsOf("test-owner")).toEqual([
			{ x1: 110, y1: 90, x2: 170, y2: 102 },
		]);

		// a zoom change unfreezes immediately (generalisation follows zoom)
		map.setZoom(12.5);
		expect(isPlacementFrozen(map)).toBe(false);
		expect(freeze.apply(map, "test-owner")).toBe(false);

		// moveend clears the freeze for the settle pass
		map.setZoom(11.5);
		expect(isPlacementFrozen(map)).toBe(true);
		map.emit("moveend");
		expect(isPlacementFrozen(map)).toBe(false);
		clearOwnLabels("test-owner");
	});

	it("freezes even an empty recorded set so nothing pops in mid-drag", () => {
		const map = fakeMap();
		attachFreezeTracker(map);
		map.emit("movestart");
		expect(new PlacementFreeze().apply(map, "test-owner")).toBe(true);
		map.emit("moveend");
		clearOwnLabels("test-owner");
	});
});
