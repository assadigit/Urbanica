import { describe, expect, it } from "vitest";
import { boundsOf, openingBounds } from "./bounds";
import { sampleSuburbs } from "./sample";

const collection = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: { suburbId: "a", name: "A", inner: true },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.9, -37.8],
						[145, -37.8],
						[145, -37.7],
						[144.9, -37.7],
						[144.9, -37.8],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { suburbId: "b", name: "B", inner: false },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[145.1, -37.9],
						[145.2, -37.9],
						[145.2, -37.85],
						[145.1, -37.85],
						[145.1, -37.9],
					],
				],
			},
		},
	],
} as typeof sampleSuburbs;

describe("boundsOf", () => {
	it("covers every feature by default", () => {
		expect(boundsOf(collection)).toEqual([
			[144.9, -37.9],
			[145.2, -37.7],
		]);
	});

	it("honours a property predicate", () => {
		expect(boundsOf(collection, (p) => p.inner === true)).toEqual([
			[144.9, -37.8],
			[145, -37.7],
		]);
	});

	it("returns null for empty collections", () => {
		expect(boundsOf({ type: "FeatureCollection", features: [] })).toBeNull();
	});
});

describe("openingBounds", () => {
	it("frames inner suburbs only", () => {
		const bounds = openingBounds(collection);
		expect(bounds).toEqual([
			[144.9, -37.8],
			[145, -37.7],
		]);
	});

	it("falls back to the full extent when nothing is flagged inner", () => {
		const none = {
			type: "FeatureCollection",
			features: [
				{
					type: "Feature",
					properties: { suburbId: "c", name: "C", inner: false },
					geometry: {
						type: "Polygon",
						coordinates: [
							[
								[144.9, -37.8],
								[145, -37.8],
								[145, -37.7],
								[144.9, -37.7],
								[144.9, -37.8],
							],
						],
					},
				},
			],
		} as typeof sampleSuburbs;
		expect(openingBounds(none)).not.toBeNull();
	});

	it("covers the sample inner set: Carlton north, Toorak east, Windsor south", () => {
		const bounds = openingBounds(sampleSuburbs);
		expect(bounds).not.toBeNull();
		const [[west, south], [east, north]] = bounds as [
			[number, number],
			[number, number],
		];
		// Melbourne (inner flag) bbox from the stand-in geometry
		expect(west).toBeLessThan(144.94);
		expect(east).toBeGreaterThan(145.02);
		expect(south).toBeLessThan(-37.87);
		expect(north).toBeGreaterThan(-37.78);
	});
});
