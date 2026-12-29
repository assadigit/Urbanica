import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import type { LgaProps } from "../../core/contracts";
import { FIXTURE_NOTE } from "../../map/fixtures";
import { pointInRing } from "../../map/geometry";
import {
	ADJACENT_DEG,
	LOCK_MIN_DEG,
	LOCK_TARGET_DEG,
	MAX_LOCKS,
	PREFERRED_LOCK_LGAS,
	toLockMarkers,
} from "./locks";

/**
 * Synthetic squares for the placement rule only (CONTRACTS §8: never
 * geographic data). A 0.4° square stands in for the metropolitan
 * perimeter; regional rectangles share one of its edges or float far away.
 */
const square = (
	west: number,
	south: number,
	east: number,
	north: number,
): number[][][] => [
	[
		[west, south],
		[east, south],
		[east, north],
		[west, north],
		[west, south],
	],
];

const lga = (
	lgaId: string,
	name: string,
	west: number,
	south: number,
	east: number,
	north: number,
): FeatureCollection["features"][number] => ({
	type: "Feature",
	properties: { lgaId, name, note: FIXTURE_NOTE } as unknown as LgaProps,
	geometry: { type: "Polygon", coordinates: square(west, south, east, north) },
});

/** the perimeter: [145.0, −38.0] – [145.4, −37.6] */
const metro: FeatureCollection = {
	type: "FeatureCollection",
	features: [lga("metro", "Fixture metro", 145.0, -38.0, 145.4, -37.6)],
};

/** Shares the whole northern edge (long border); the preferred name wins over it. */
const northLong = lga("r-north-long", "North Long", 145.0, -37.6, 145.4, -37.2);
/** Shares the whole northern edge too and carries a preferred name. */
const mitchell = lga(
	"r-mitchell",
	PREFERRED_LOCK_LGAS[0],
	145.0,
	-37.6,
	145.4,
	-37.2,
);
/** Shares a quarter of the western edge (short border). */
const westShort = lga("r-west-short", "West Short", 144.7, -37.9, 145.0, -37.8);
/** Touches no perimeter vertex: 0.3° west of the perimeter. */
const far = lga("r-far", "Far Away", 144.0, -37.9, 144.4, -37.7);
/** Inside the perimeter ring but failing the shape check (no name). */
const unnamed: FeatureCollection["features"][number] = {
	type: "Feature",
	properties: { lgaId: "r-unnamed", note: FIXTURE_NOTE } as unknown as LgaProps,
	geometry: {
		type: "Polygon",
		coordinates: square(145.0, -38.4, 145.4, -38.0),
	},
};

const collection = (
	...features: FeatureCollection["features"]
): FeatureCollection => ({ type: "FeatureCollection", features });

describe("lock marker placement (spec §9.2: sparse, adjacent, never inside coverage)", () => {
	it("places nothing without a perimeter or without regional context (fail-closed)", () => {
		expect(toLockMarkers(null, collection(mitchell))).toEqual([]);
		expect(toLockMarkers(metro, null)).toEqual([]);
		expect(toLockMarkers(collection(), collection(mitchell))).toEqual([]);
	});

	it("keeps only councils adjacent to active coverage and never more than three", () => {
		const markers = toLockMarkers(
			metro,
			collection(far, westShort, northLong, mitchell, unnamed),
		);
		expect(markers.map((m) => m.lgaId)).toEqual([
			"r-mitchell",
			"r-north-long",
			"r-west-short",
		]);
		expect(markers.length).toBeLessThanOrEqual(MAX_LOCKS);
		expect(markers.some((m) => m.lgaId === "r-far")).toBe(false);
		expect(markers.some((m) => m.lgaId === "r-unnamed")).toBe(false);
	});

	it("prefers the brief's councils, then the longest shared border, in a stable order", () => {
		// without a preferred name the longest shared border wins, then file order
		const markers = toLockMarkers(metro, collection(westShort, northLong));
		expect(markers.map((m) => m.lgaId)).toEqual([
			"r-north-long",
			"r-west-short",
		]);
		// the preferred name outranks the longer border
		const regional = collection(
			lga("r-geelong", PREFERRED_LOCK_LGAS[2], 145.0, -38.4, 145.4, -38.0),
			northLong,
			westShort,
			lga("r-macedon", PREFERRED_LOCK_LGAS[1], 144.6, -37.9, 145.0, -37.7),
		);
		expect(toLockMarkers(metro, regional).map((m) => m.name)).toEqual([
			"Macedon Ranges",
			"Greater Geelong",
			"North Long",
		]);
	});

	it("anchors every marker inside its own council, outside the perimeter and a few km beyond it", () => {
		const regional = collection(westShort, northLong, mitchell);
		const byId = new Map(
			regional.features.map((f) => [(f.properties as LgaProps).lgaId, f]),
		);
		for (const marker of toLockMarkers(metro, regional)) {
			const feature = byId.get(marker.lgaId);
			if (!feature) throw new Error(`unknown marker ${marker.lgaId}`);
			const rings = (feature.geometry as { coordinates: number[][][] })
				.coordinates;
			expect(
				pointInRing(marker.anchor, rings[0]),
				`${marker.name}: the anchor sits inside the council`,
			).toBe(true);
			const metroRing = (
				metro.features[0].geometry as { coordinates: number[][][] }
			).coordinates[0];
			expect(
				pointInRing(marker.anchor, metroRing),
				`${marker.name}: never inside active coverage`,
			).toBe(false);
			// outside the perimeter by between LOCK_MIN_DEG and LOCK_MAX_DEG
			// (latitude degrees; the longitude is scaled by cos lat)
			const cosLat = Math.cos((-37.8 * Math.PI) / 180);
			const ring = metroRing.map(([lng, lat]) => [(lng - 145.2) * cosLat, lat]);
			const point = [(marker.anchor[0] - 145.2) * cosLat, marker.anchor[1]] as [
				number,
				number,
			];
			let nearest = Number.POSITIVE_INFINITY;
			for (let i = 0; i < ring.length - 1; i++) {
				const [ax, ay] = ring[i];
				const [bx, by] = ring[i + 1];
				const dx = bx - ax;
				const dy = by - ay;
				const t =
					dx * dx + dy * dy === 0
						? 0
						: Math.max(
								0,
								Math.min(
									1,
									((point[0] - ax) * dx + (point[1] - ay) * dy) /
										(dx * dx + dy * dy),
								),
							);
				nearest = Math.min(
					nearest,
					Math.hypot(point[0] - (ax + t * dx), point[1] - (ay + t * dy)),
				);
			}
			expect(nearest).toBeGreaterThanOrEqual(LOCK_MIN_DEG - 1e-9);
			expect(nearest).toBeLessThanOrEqual(LOCK_TARGET_DEG * 1.4);
			expect(marker.distanceKm).toBeGreaterThan(0);
		}
	});

	it("is deterministic and needs adjacency within the shared-border tolerance", () => {
		const regional = collection(westShort, northLong, mitchell);
		expect(toLockMarkers(metro, regional)).toEqual(
			toLockMarkers(metro, regional),
		);
		// a council whose nearest vertex is further than ADJACENT_DEG from
		// every perimeter vertex is not adjacent: slide the short one away
		const detached = lga(
			"r-detached",
			"Detached",
			144.7,
			-37.9,
			145.0 - ADJACENT_DEG * 2,
			-37.8,
		);
		expect(toLockMarkers(metro, collection(detached))).toEqual([]);
	});
});
