import metroRaw from "../../public/data/metro-boundary.geojson?raw";
import suburbsRaw from "../../public/data/suburbs.geojson?raw";
import { describe, expect, it } from "vitest";
import {
	boundsOf,
	MAX_ZOOM,
	metroMinZoom,
	metroOpeningCamera,
	MIN_ZOOM,
	OPENING_MAX_ZOOM,
	openingBounds,
	openingCamera,
	sameCamera,
	type Camera,
	ZOOM_OUT_SLACK,
} from "./bounds";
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

describe("openingCamera", () => {
        it("centres on the inner bbox", () => {
                const camera = openingCamera(collection, { width: 964, height: 772 }, 12.3);
                expect(camera).not.toBeNull();
                expect(camera?.center).toEqual([144.95, -37.75]);
        });

        it("never opens below the floor zoom (fitting the inner set zoomed out to the whole metro)", () => {
                // a huge viewport fits the inner set at a low zoom…
                const camera = openingCamera(collection, { width: 3000, height: 2000 }, 12.3);
                expect(camera?.zoom).toBeGreaterThanOrEqual(12.3);
        });

        it("keeps the natural fit when it is tighter than the floor", () => {
                // a small viewport fits the inner set below the floor; a low
                // floor lets the natural fit win instead
                const camera = openingCamera(collection, { width: 200, height: 150 }, 8);
                expect(camera?.zoom).toBeGreaterThan(8);
                expect(camera?.zoom).toBeLessThan(12.3);
        });

        it("is null when there is no geometry", () => {
                expect(
                        openingCamera(
                                { type: "FeatureCollection", features: [] },
                                { width: 800, height: 600 },
                                12.3,
                        ),
                ).toBeNull();
        });
});

describe("metropolitan opening camera (CONTRACTS §5.4)", () => {
	const metro = {
		type: "FeatureCollection",
		features: [
			{
				type: "Feature",
				properties: {},
				geometry: {
					type: "Polygon",
					coordinates: [[
						[144.52, -38.26], [145.56, -38.26], [145.56, -37.34], [144.52, -37.34], [144.52, -38.26],
					]],
				},
			},
		],
	} as typeof sampleSuburbs;

	it("fits the metro boundary into the desktop free area at an overview zoom", () => {
		const camera = metroOpeningCamera(metro, sampleSuburbs, { width: 1280, height: 800 }, false);
		expect(camera).not.toBeNull();
		expect(camera?.zoom).toBeGreaterThanOrEqual(8.3);
		expect(camera?.zoom).toBeLessThanOrEqual(9.3);
		// the map centre shifts WEST so the metro renders in the free area east of the panel
		expect(camera?.center[0]).toBeLessThan(145.04);
	});

	it("fits on a phone above the bottom sheet and within the min zoom", () => {
		const camera = metroOpeningCamera(metro, sampleSuburbs, { width: 390, height: 844 }, true);
		expect(camera?.zoom).toBeGreaterThanOrEqual(7);
		expect(camera?.zoom).toBeLessThanOrEqual(8);
	});

	it("uses the suburb extent until the boundary arrives and caps tiny extents", () => {
		const standIn = metroOpeningCamera(null, sampleSuburbs, { width: 1280, height: 800 }, false);
		expect(standIn?.zoom).toBe(OPENING_MAX_ZOOM);
		expect(metroOpeningCamera(null, { type: "FeatureCollection", features: [] }, { width: 1280, height: 800 }, false)).toBeNull();
	});

	it("sameCamera tolerates sub-pixel differences only", () => {
		const a = { center: [145, -37.8] as [number, number], zoom: 8.4 };
		expect(sameCamera(a, { center: [145.001, -37.8] as [number, number], zoom: 8.41 })).toBe(true);
		expect(sameCamera(a, { center: [145.1, -37.8] as [number, number], zoom: 8.41 })).toBe(false);
	});
});

describe("zoom limits (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §3)", () => {
	/** the shipped extent: the derived boundary and the 489 localities */
	const METRO = JSON.parse(metroRaw) as Parameters<typeof metroOpeningCamera>[0];
	const SUBURBS = JSON.parse(suburbsRaw) as Parameters<typeof metroOpeningCamera>[1];

	it("the ceiling allows close inspection and the floor keeps the global safety minimum", () => {
		expect(MAX_ZOOM).toBe(19);
		expect(MIN_ZOOM).toBe(7);
		expect(ZOOM_OUT_SLACK).toBe(0.5);
	});

	it("the floor sits half a level below the metropolitan fit on a desktop viewport", () => {
		const camera = metroOpeningCamera(METRO, SUBURBS, { width: 1280, height: 800 }, false);
		expect(camera).not.toBeNull();
		const floor = metroMinZoom((camera as Camera).zoom);
		expect(floor).toBeCloseTo((camera as Camera).zoom - 0.5, 3);
		// the floor never reaches the fit itself
		expect(floor).toBeLessThan((camera as Camera).zoom);
	});

	it("the phone fit lands just above the safety floor, so a phone keeps the full extent", () => {
		const camera = metroOpeningCamera(METRO, SUBURBS, { width: 390, height: 844 }, true);
		expect(camera).not.toBeNull();
		const fit = (camera as Camera).zoom;
		const floor = metroMinZoom(fit);
		expect(floor).toBe(MIN_ZOOM);
		expect(floor).toBeLessThanOrEqual(fit);
	});

	it("an unusually small viewport clamps to the safety floor; a huge one keeps the slack", () => {
		expect(metroMinZoom(6.2)).toBe(MIN_ZOOM);
		expect(metroMinZoom(7.0001)).toBe(MIN_ZOOM);
		expect(metroMinZoom(8.948)).toBeCloseTo(8.448, 3);
		expect(metroMinZoom(12)).toBe(11.5);
	});

	it("the floor stays under the ceiling and ignores a non-finite fit", () => {
		expect(metroMinZoom(30)).toBe(MAX_ZOOM - 1);
		expect(metroMinZoom(Number.NaN)).toBe(MIN_ZOOM);
		expect(metroMinZoom(Number.POSITIVE_INFINITY)).toBe(MIN_ZOOM);
	});

	it("a resize that changes the fit changes the floor with it", () => {
		const desktop = metroMinZoom(
			(metroOpeningCamera(METRO, SUBURBS, { width: 1280, height: 800 }, false) as Camera)
				.zoom,
		);
		const wide = metroMinZoom(
			(metroOpeningCamera(METRO, SUBURBS, { width: 1920, height: 1080 }, false) as Camera)
				.zoom,
		);
		expect(wide).toBeGreaterThan(desktop);
	});
});
