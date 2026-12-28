import { describe, expect, it } from "vitest";
import { loadMapData, type MapData } from "./data";
import {
	sampleParks,
	sampleStreets,
	sampleSuburbs,
	sampleWater,
} from "./sample";

describe("sample stand-in data", () => {
	it("gives every suburb the contract properties", () => {
		for (const feature of sampleSuburbs.features) {
			expect(typeof feature.properties?.suburbId).toBe("string");
			expect(typeof feature.properties?.name).toBe("string");
			expect(typeof feature.properties?.inner).toBe("boolean");
		}
	});

	it("flags some suburbs inner and some outer", () => {
		const flags = sampleSuburbs.features.map((f) => f.properties?.inner);
		expect(flags).toContain(true);
		expect(flags).toContain(false);
	});

	it("includes polygons for water and parks, lines for streets", () => {
		expect(
			sampleWater.features.some((f) => f.geometry?.type === "Polygon"),
		).toBe(true);
		expect(
			sampleWater.features.some((f) => f.geometry?.type === "LineString"),
		).toBe(true);
		expect(
			sampleParks.features.every((f) => f.geometry?.type === "Polygon"),
		).toBe(true);
		expect(
			sampleStreets.features.every((f) => f.geometry?.type === "LineString"),
		).toBe(true);
	});
});

describe("loadMapData", () => {
	it("falls back to the samples when public/data is absent", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = (async () =>
			new Response("not found", { status: 404 })) as typeof fetch;
		try {
			const data: MapData = await loadMapData();
			expect(data.standIn).toEqual({
				suburbs: true,
				water: true,
				parks: true,
				streets: true,
			});
			expect(data.suburbs.features.length).toBeGreaterThan(0);
		} finally {
			globalThis.fetch = original;
		}
	});

	it("rejects suburb files without contract properties", async () => {
		const original = globalThis.fetch;
		const badSuburbs = {
			type: "FeatureCollection",
			features: [
				{
					type: "Feature",
					properties: { name: "No id here" },
					geometry: {
						type: "Polygon",
						coordinates: [
							[
								[0, 0],
								[1, 0],
								[1, 1],
								[0, 0],
							],
						],
					},
				},
			],
		};
		globalThis.fetch = (async (url: RequestInfo | URL) =>
			url.toString().endsWith("suburbs.geojson")
				? new Response(JSON.stringify(badSuburbs), {
						status: 200,
						headers: { "Content-Type": "application/json" },
					})
				: new Response("not found", { status: 404 })) as typeof fetch;
		try {
			const data = await loadMapData();
			expect(data.standIn.suburbs).toBe(true);
		} finally {
			globalThis.fetch = original;
		}
	});
});
