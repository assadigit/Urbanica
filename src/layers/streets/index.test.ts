import { describe, expect, it } from "vitest";
import {
	streetClassRank,
	streetLabelClasses,
	streetLabelFilter,
	streetLabelMinZoom,
	textAABB,
	toStreetCandidates,
} from "./index";

/** A flat fake projection: x = lng, y = -lat (screen space, y is down). */
const project = (lngLat: [number, number]) => ({ x: lngLat[0], y: -lngLat[1] });

const line = (name: string, cls: string | undefined, coords: number[][]) => ({
	properties: { name, ...(cls ? { class: cls } : {}) },
	geometry: { type: "LineString", coordinates: coords },
});

describe("street label data", () => {
	it("labels appear only once the streets themselves are named", () => {
		// the GL street layers are gone (src/layers/detail draws the roads
		// from zoom 14); the DOM overlay's own floor stays 15.5 until the
		// native road names of Session 2 replace it
		expect(streetLabelMinZoom).toBe(15.5);
	});

	it("the filter keeps named streets of the labelled classes, and the classless stand-in", () => {
		expect(streetLabelClasses).toEqual([
			"primary",
			"trunk",
			"secondary",
			"tertiary",
			"unclassified",
		]);
		// shape of the queryRenderedFeatures filter expression
		const filter = streetLabelFilter as unknown[];
		expect(filter[0]).toBe("all");
		expect(JSON.stringify(filter)).toContain('"has","name"');
		expect(JSON.stringify(filter)).toContain('"!"');
	});

	it("ranks majors before the Little streets; a missing class ranks last", () => {
		expect(streetClassRank("primary")).toBe(0);
		expect(streetClassRank("trunk")).toBe(1);
		expect(streetClassRank("secondary")).toBe(2);
		expect(streetClassRank("tertiary")).toBe(3);
		expect(streetClassRank("unclassified")).toBe(4);
		expect(streetClassRank("service")).toBe(4);
		expect(streetClassRank(undefined)).toBe(4);
	});
});

describe("toStreetCandidates", () => {
	it("keeps one candidate per street, on its longest segment's midpoint", () => {
		const candidates = toStreetCandidates(
			[
				line("Collins Street", "tertiary", [
					[0, 0],
					[30, 0],
				]),
				line("Collins Street", "tertiary", [
					[100, 0],
					[260, 0], // 160 px — the longest
				]),
			],
			project,
		);
		expect(candidates).toHaveLength(1);
		expect(candidates[0].name).toBe("Collins Street");
		// geographic midpoint of the winning segment
		expect(candidates[0].anchor).toEqual([180, 0]);
		expect(candidates[0].lengthPx).toBe(160);
	});

	it("runs text along the segment, never upside-down", () => {
		const east = toStreetCandidates(
			[line("East Street", "primary", [[0, 0], [100, 0]])],
			project,
		);
		expect(east[0].angle).toBeCloseTo(0, 6);
		const west = toStreetCandidates(
			[line("West Street", "primary", [[100, 0], [0, 0]])],
			project,
		);
		// pointing left would render upside-down; the flip keeps it readable
		expect(Math.abs(west[0].angle)).toBeCloseTo(0, 6);
		const diagonal = toStreetCandidates(
			[line("Diagonal", "primary", [[0, 0], [100, -100]])],
			project,
		);
		expect(diagonal[0].angle).toBeCloseTo(Math.PI / 4, 6);
	});

	it("skips segments too short to hold text, and unnamed or non-line features", () => {
		const candidates = toStreetCandidates(
			[
				line("Short Street", "residential", [
					[0, 0],
					[10, 0],
				]),
				line("", "primary", [
					[0, 0],
					[100, 0],
				]),
				{
					properties: { name: "Not a line", class: "primary" },
					geometry: { type: "Point", coordinates: [0, 0] },
				},
				line("Good Street", "primary", [
					[0, 0],
					[100, 0],
				]),
			],
			project,
		);
		expect(candidates.map((c) => c.name)).toEqual(["Good Street"]);
	});
});

describe("textAABB", () => {
	it("is the exact box at angle zero", () => {
		const box = textAABB({ x: 100, y: 200 }, 80, 16, 0);
		expect(box).toEqual({ x1: 60, y1: 192, x2: 140, y2: 208 });
	});

	it("tracks the rotation exactly", () => {
		const box = textAABB({ x: 0, y: 0 }, 80, 16, Math.PI / 2);
		// a 90 degree rotation swaps the dimensions
		expect(box.x2 - box.x1).toBeCloseTo(16, 6);
		expect(box.y2 - box.y1).toBeCloseTo(80, 6);
		const diagonal = textAABB({ x: 0, y: 0 }, 80, 16, Math.PI / 4);
		// the axis-aligned extent of the rotated rectangle
		expect(diagonal.x2 - diagonal.x1).toBeCloseTo((80 + 16) * Math.SQRT1_2, 6);
		expect(diagonal.y2 - diagonal.y1).toBeCloseTo((80 + 16) * Math.SQRT1_2, 6);
	});

	it("a flipped text gives the same box (the AABB is symmetric)", () => {
		const a = textAABB({ x: 50, y: 50 }, 60, 12, 0.3);
		const b = textAABB({ x: 50, y: 50 }, 60, 12, 0.3 + Math.PI);
		expect(b.x1).toBeCloseTo(a.x1, 9);
		expect(b.y1).toBeCloseTo(a.y1, 9);
		expect(b.x2).toBeCloseTo(a.x2, 9);
		expect(b.y2).toBeCloseTo(a.y2, 9);
	});
});
