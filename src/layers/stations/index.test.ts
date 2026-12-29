import type { FeatureCollection } from "geojson";
import { describe, expect, it } from "vitest";
import { DETAIL_ZOOMS } from "../detail";
import { stationLabelMinZoom, toStationPoints } from "./index";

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

describe("station labels (overlay data)", () => {
	it("label zoom sits above the detail tile dot zoom so CBD names never stack", () => {
		// the station DOTS now come from the detail tiles' pois layer
		// (detail-stop-station, 14.6); the DOM names stay above them until
		// the native station labels of Session 2 replace them
		expect(stationLabelMinZoom).toBeGreaterThan(DETAIL_ZOOMS.station);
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
