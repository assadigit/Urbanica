import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { theme } from "../../map/theme";
import {
        stationsLayers,
        stationsMinZoom,
        stationsSource,
        stationLabelMinZoom,
        toStationPoints,
} from "./index";

const stations: FeatureCollection = {
        type: "FeatureCollection",
        features: [
                {
                        type: "Feature",
                        properties: { name: "Flinders Street", class: "station" },
                        geometry: { type: "Point", coordinates: [144.96648, -37.81842] },
                },
                {
                        type: "Feature",
                        properties: { name: "Anzac", class: "station" },
                        geometry: { type: "Point", coordinates: [144.97283, -37.8333] },
                },
        ],
};

describe("stationsSource", () => {
        it("serves the collection as GeoJSON", () => {
                const source = stationsSource(stations);
                expect(source.type).toBe("geojson");
                expect(source.type === "geojson" && source.data).toBe(stations);
        });

        it("answers null with an empty collection, never undefined", () => {
                const source = stationsSource(null);
                expect(source.type === "geojson" && source.data).toEqual({
                        type: "FeatureCollection",
                        features: [],
                });
        });
});

describe("stationsLayers", () => {
        it("is a single circle layer above the streets with a white halo", () => {
                expect(stationsLayers).toHaveLength(1);
                const dot = stationsLayers[0];
                expect(dot.type).toBe("circle");
                expect(dot.minzoom).toBe(stationsMinZoom);
                expect(dot.minzoom).toBe(14);
                if (dot.type !== "circle") return;
                expect(dot.paint?.["circle-color"]).toBe(theme.stationDot);
                expect(dot.paint?.["circle-stroke-color"]).toBe(
                        theme.stationDotCasing,
                );
        });

        it("grows the dots with zoom like the street widths do", () => {
                const dot = stationsLayers[0];
                if (dot.type !== "circle") return;
                const radius = dot.paint?.["circle-radius"] as unknown as unknown[];
                expect(radius[0]).toBe("interpolate");
                expect(radius[1]).toEqual(["linear"]);
                expect(radius[2]).toEqual(["zoom"]);
                // interpolating from z14 to z16 must end wider than it starts
                const z14 = radius[3] as number;
                const r14 = radius[4] as number;
                const z16 = radius[5] as number;
                const r16 = radius[6] as number;
                expect(z14).toBe(14);
                expect(z16).toBe(16);
                expect(r16).toBeGreaterThan(r14);
        });
});

describe("station labels (overlay data)", () => {
        it("label zoom sits above the dot zoom so CBD names never stack", () => {
                expect(stationLabelMinZoom).toBeGreaterThan(stationsMinZoom);
        });

        it("flattens B's points and skips anything without a Point geometry and a name", () => {
                const points = toStationPoints({
                        type: "FeatureCollection",
                        features: [
                                ...stations.features,
                                {
                                        type: "Feature",
                                        properties: { name: "No geometry" },
                                        geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
                                },
                                {
                                        type: "Feature",
                                        properties: { class: "station" },
                                        geometry: { type: "Point", coordinates: [1, 2] },
                                },
                                {
                                        type: "Feature",
                                        properties: { name: "" },
                                        geometry: { type: "Point", coordinates: [1, 2] },
                                },
                        ],
                });
                expect(points).toHaveLength(2);
                expect(points.map((p) => p.name)).toEqual([
                        "Flinders Street",
                        "Anzac",
                ]);
                expect(points[0].lng).toBe(144.96648);
                expect(points[0].lat).toBe(-37.81842);
        });

        it("answers null with no points", () => {
                expect(toStationPoints(null)).toEqual([]);
        });
});
