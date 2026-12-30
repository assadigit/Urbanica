import { describe, expect, it } from "vitest";
import { dropNearDuplicates, isLabelledStreet, landmarkRank, NAMED_SHOPPING, shoppingRank, streetKindRank, toNamePoints, toStreetCandidates } from "./labels";

const project = (lngLat: [number, number]) => ({ x: lngLat[0], y: -lngLat[1] });
const line = (name: string | undefined, kind: string, coords: number[][]) => ({ properties: { ...(name === undefined ? {} : { name }), kind }, geometry: { type: "LineString", coordinates: coords } });

describe("street name ranking", () => {
	it("ranks freeway before arterial before street; lanes and footpaths are never named", () => {
		expect(streetKindRank("freeway")).toBe(0);
		expect(streetKindRank("arterial")).toBe(1);
		expect(streetKindRank("street")).toBe(2);
		expect(streetKindRank("lane")).toBe(3);
		expect(isLabelledStreet({ name: "L", kind: "lane" })).toBe(false);
		expect(isLabelledStreet({ name: "F", kind: "footpath" })).toBe(false);
		expect(isLabelledStreet({ kind: "street" })).toBe(false);
		expect(isLabelledStreet({ name: "", kind: "street" })).toBe(false);
		expect(isLabelledStreet({ name: "S", kind: "street" })).toBe(true);
	});
	it("keeps one candidate per name on its longest segment and never upside-down", () => {
		const candidates = toStreetCandidates([line("Collins Street", "street", [[0, 0], [30, 0]]), line("Collins Street", "street", [[100, 0], [260, 0]])], project);
		expect(candidates).toHaveLength(1);
		expect(candidates[0].anchor).toEqual([180, 0]);
		expect(candidates[0].lengthPx).toBe(160);
		expect(toStreetCandidates([line("West", "street", [[100, 0], [0, 0]])], project)[0].angle).toBeCloseTo(0, 6);
		expect(toStreetCandidates([line("Lane", "lane", [[0, 0], [100, 0]])], project)).toEqual([]);
	});
});

describe("point name ranking", () => {
	it("ranks landmark classes and shopping kinds; supermarkets are never named", () => {
		expect(landmarkRank("museum")).toBeLessThan(landmarkRank("hospital"));
		expect(shoppingRank("market")).toBe(0);
		expect(NAMED_SHOPPING).not.toContain("supermarket");
		expect(shoppingRank("supermarket")).toBe(-1);
	});
	it("flattens named point features and skips the rest", () => {
		const points = toNamePoints([
			{ geometry: { type: "Point", coordinates: [144.95, -37.81] }, properties: { name: "Southern Cross", kind: "station" } },
			{ geometry: { type: "Point", coordinates: [1, 2] }, properties: { kind: "bus_stop" } },
			{ geometry: { type: "LineString", coordinates: [1, 2] }, properties: { name: "Nope" } },
		], () => 0);
		expect(points.map((p) => p.name)).toEqual(["Southern Cross"]);
		expect(points[0].lng).toBe(144.95);
	});
	it("keys a place identically wherever the query lists it (Round 4: an index in the key remade every element on every late tile)", () => {
		const a = { geometry: { type: "Point", coordinates: [144.902, -37.801] }, properties: { name: "Footscray Market", kind: "market" } };
		const b = { geometry: { type: "Point", coordinates: [144.9, -37.8] }, properties: { name: "Elsewhere", kind: "chemist" } };
		const first = toNamePoints([a, b], () => 0).map((p) => p.key).sort();
		const second = toNamePoints([b, a], () => 0).map((p) => p.key).sort();
		expect(first).toEqual(second);
		expect(new Set(first).size).toBe(first.length);
	});
});

describe("stations duplicated across tile edges", () => {
	const station = (lng: number) => ({ key: `s-${lng}`, name: "Southern Cross", lng, lat: -37.8184, priority: 0 });
	it("keeps one label per name within 60 m and nothing is merged further apart", () => {
		// 0.0004° of longitude is about 35 m at this latitude; 0.0008° about 70 m
		expect(dropNearDuplicates([station(144.9525), station(144.9529)], 60)).toHaveLength(1);
		expect(dropNearDuplicates([station(144.9525), station(144.9533)], 60)).toHaveLength(2);
		expect(dropNearDuplicates([station(144.9525), station(144.9529)], 0)).toHaveLength(2);
	});
	it("the flatten step applies it", () => {
		const feature = (lng: number) => ({ geometry: { type: "Point", coordinates: [lng, -37.8184] }, properties: { name: "Southern Cross", kind: "station" } });
		expect(toNamePoints([feature(144.9525), feature(144.9529)], () => 0, 60)).toHaveLength(1);
	});
});
