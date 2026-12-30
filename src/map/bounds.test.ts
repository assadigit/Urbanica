import { describe, expect, it } from "vitest";
import {
	boundsOf,
	metroFitZoom,
	metroOpeningCamera,
	OPENING_MAX_ZOOM,
	openingBounds,
	openingCamera,
	sameCamera,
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

	it("metroFitZoom is the opening fit per viewport (the zoom floor)", () => {
		const desktop = metroFitZoom(metro, sampleSuburbs, { width: 1280, height: 800 }, false);
		const phone = metroFitZoom(metro, sampleSuburbs, { width: 390, height: 844 }, true);
		expect(desktop).toBeCloseTo(metroOpeningCamera(metro, sampleSuburbs, { width: 1280, height: 800 }, false)?.zoom ?? -1, 10);
		expect(phone).toBeLessThan(desktop);
		expect(phone).toBeGreaterThan(7);
	});
	it("sameCamera tolerates sub-pixel differences only", () => {
		const a = { center: [145, -37.8] as [number, number], zoom: 8.4 };
		expect(sameCamera(a, { center: [145.001, -37.8] as [number, number], zoom: 8.41 })).toBe(true);
		expect(sameCamera(a, { center: [145.1, -37.8] as [number, number], zoom: 8.41 })).toBe(false);
	});
});
