import type { Feature, FeatureCollection, Polygon } from "geojson";
import { describe, expect, it } from "vitest";
import {
	PARK_LABEL_MAX_ZOOM,
	parkLabelMinSize,
	toParkLabels,
} from "./index";

/** A square park in metres, as a closed ring around [lng, lat]. */
const squarePark = (
	name: string,
	lng: number,
	lat: number,
	edgeMetres: number,
): Feature<Polygon, { name: string }> => {
	// degrees per metre at this latitude
	const cosLat = Math.cos((lat * Math.PI) / 180);
	const dLng = edgeMetres / (111319.49 * cosLat);
	const dLat = edgeMetres / 110574;
	return {
		type: "Feature",
		properties: { name },
		geometry: {
			type: "Polygon",
			coordinates: [
				[
					[lng - dLng / 2, lat - dLat / 2],
					[lng + dLng / 2, lat - dLat / 2],
					[lng + dLng / 2, lat + dLat / 2],
					[lng - dLng / 2, lat + dLat / 2],
					[lng - dLng / 2, lat - dLat / 2],
				],
			],
		},
	};
};

/** The zoom from which an `edgeMetres` square park covers minPixels. */
const expectedMinZoom = (
	lat: number,
	edgeMetres: number,
	minPixels: number,
): number => {
	const cosLat = Math.cos((lat * Math.PI) / 180);
	return Math.log2((156543.03392 * cosLat * minPixels) / edgeMetres);
};

describe("park labels (overlay data)", () => {
	it("keeps every named park, exactly as named, with stable ids", () => {
		const labels = toParkLabels({
			type: "FeatureCollection",
			features: [
				squarePark("ROYAL PARK", 144.955, -37.783, 1800),
				squarePark("FLAGSTAFF GARDENS", 144.9585, -37.8105, 240),
			],
		});
		expect(labels.map((l) => l.name)).toEqual([
			"ROYAL PARK",
			"FLAGSTAFF GARDENS",
		]);
		expect(labels.map((l) => l.id)).toEqual(["park-0", "park-1"]);
	});

	it("drops parks without a name or without polygon geometry", () => {
		const labels = toParkLabels({
			type: "FeatureCollection",
			features: [
				squarePark("", 144.955, -37.783, 1800),
				{
					type: "Feature",
					properties: { class: "reserve" },
					geometry: { type: "Point", coordinates: [144.9, -37.8] },
				},
				{
					type: "Feature",
					properties: { name: "No geometry" },
					geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] },
				},
			],
		});
		expect(labels).toEqual([]);
	});

	it("answers null with no labels", () => {
		expect(toParkLabels(null)).toEqual([]);
	});

	it("anchors each name at the centroid of the largest polygon", () => {
		const small = squarePark("small", 144.9, -37.7, 200);
		const big = squarePark("big", 144.96, -37.8, 1000);
		const labels = toParkLabels({
			type: "FeatureCollection",
			features: [
				{
					type: "Feature",
					properties: { name: "TWO SQUARES" },
					geometry: {
						type: "MultiPolygon",
						coordinates: [
							// the small polygon first: the anchor must still
							// sit in the big one (mainRing picks by area)
							small.geometry.coordinates,
							big.geometry.coordinates,
						],
					},
				},
			],
		});
		expect(labels).toHaveLength(1);
		expect(labels[0].anchor[0]).toBeCloseTo(144.96, 4);
		expect(labels[0].anchor[1]).toBeCloseTo(-37.8, 4);
	});

	it("computes the zoom bar from ground size through the Mercator scale", () => {
		const labels = toParkLabels({
			type: "FeatureCollection",
			features: [
				squarePark("NEAR CBD", 144.96, -37.81, 900),
				squarePark("AT THE EQUATOR", 144.96, 0, 900),
			],
		});
		expect(labels[0].minZoom).toBeCloseTo(
			expectedMinZoom(-37.81, 900, parkLabelMinSize.width),
			2,
		);
		// Mercator enlarges ground sizes away from the equator: the same
		// 900 m square clears the pixel bar log2(1/cos(lat)) zooms
		// EARLIER at Melbourne than at the equator — the conformal
		// latitude correction, not a degree-size artefact
		expect(labels[1].minZoom - labels[0].minZoom).toBeCloseTo(
			Math.log2(1 / Math.cos((37.81 * Math.PI) / 180)),
			2,
		);
	});

	it("drops parks that can never cover the bar by max zoom", () => {
		const labels = toParkLabels({
			type: "FeatureCollection",
			features: [
				// 60 m garden: 60 m / 1.9 m per px at z16 = 32 px < 120 px
				squarePark("TINY GARDEN", 144.96, -37.81, 60),
				// 400 m park: 210 px at z16 — well over the bar
				squarePark("REAL PARK", 144.96, -37.81, 400),
			],
		});
		expect(labels.map((l) => l.name)).toEqual(["REAL PARK"]);
		expect(labels[0].minZoom).toBeLessThanOrEqual(PARK_LABEL_MAX_ZOOM);
		// a 400 m square reaches 120 px around z15.5 (400/1.9 ≈ 210 px at
		// z16, so the bar is crossed one and a half zooms earlier)
		expect(labels[0].minZoom).toBeGreaterThan(14.5);
		expect(labels[0].minZoom).toBeLessThan(16);
	});

	it("measures the bbox across every polygon of a feature", () => {
		const a = squarePark("A", 144.95, -37.8, 300);
		const b = squarePark("B", 144.97, -37.8, 300);
		const labels = toParkLabels({
			type: "FeatureCollection",
			features: [
				{
					type: "Feature",
					properties: { name: "LINEAR RESERVE" },
					geometry: {
						type: "MultiPolygon",
						coordinates: [a.geometry.coordinates, b.geometry.coordinates],
					},
				},
			],
		});
		expect(labels).toHaveLength(1);
		// ~1.7 km between the two squares' far edges
		expect(labels[0].box[2] - labels[0].box[0]).toBeGreaterThan(0.015);
		expect(labels[0].box[3] - labels[0].box[1]).toBeGreaterThan(0);
	});

	it("treats a degenerate sliver as never eligible instead of NaN", () => {
		const labels = toParkLabels({
			type: "FeatureCollection",
			features: [
				{
					type: "Feature",
					properties: { name: "FLAT LINE" },
					geometry: {
						type: "Polygon",
						coordinates: [
							[
								[144.95, -37.8],
								[144.96, -37.8],
								[144.95, -37.8],
							],
						],
					},
				},
			],
		});
		expect(labels).toEqual([]);
	});
});

// the shipped file, imported as text the way src/map/worker.ts embeds
// the MapLibre worker (the `*?raw` declaration lives in src/map/css.d.ts);
// public/data is Agent B's lane, the prep must be proven on the real shapes
import parksRaw from "../../../public/data/parks.geojson?raw";

describe("the real B dataset, as shipped", () => {
	const parks = JSON.parse(parksRaw) as FeatureCollection;

	it("keeps the famous parks with sensible zoom bars", () => {
		const labels = toParkLabels(parks);
		const byName = new Map(labels.map((l) => [l.name, l]));
		// the big four from the SPEC's opening view area
		for (const name of [
			"ROYAL PARK",
			"PRINCES PARK",
			"FITZROY GARDENS",
			"ROYAL BOTANIC GARDENS",
		]) {
			const label = byName.get(name);
			expect(label, name).toBeDefined();
		}
		// Royal Park (~1.8 km wide) clears the bar before zoom 14;
		// Fitzroy Gardens (509 x 653 m in B's file — Vicmap includes the
		// surrounding reserve) around 14.8, inside the CBD deep-zoom band
		expect(byName.get("ROYAL PARK")?.minZoom).toBeLessThan(14);
		expect(byName.get("ROYAL PARK")?.minZoom).toBeGreaterThan(9);
		expect(byName.get("FITZROY GARDENS")?.minZoom).toBeGreaterThan(14);
		expect(byName.get("FITZROY GARDENS")?.minZoom).toBeLessThan(15.5);
		// every kept label can actually appear
		for (const label of labels)
			expect(label.minZoom).toBeLessThanOrEqual(PARK_LABEL_MAX_ZOOM);
	});

	it("bounds the overlay: unnamed and never-eligible parks are not in the DOM set", () => {
		const named = parks.features.filter(
			(f) => typeof f.properties?.name === "string" && f.properties.name,
		).length;
		const labels = toParkLabels(parks);
		expect(labels.length).toBeGreaterThan(700);
		expect(labels.length).toBeLessThan(named);
		expect(labels.length).toBeLessThan(2000);
	});

	it("keeps names byte-identical to B's file (no case invention)", () => {
		const shipped = new Set(
			parks.features
				.map((f) => f.properties?.name)
				.filter((n): n is string => typeof n === "string" && n !== ""),
		);
		for (const label of toParkLabels(parks))
			expect(shipped.has(label.name)).toBe(true);
	});
});
