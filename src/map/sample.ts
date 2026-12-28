/**
 * Small stand-in datasets used until Agent B's real files exist under
 * public/data (see docs/SPEC.md "Contracts"). The shapes below are
 * hand-drawn approximations of inner Melbourne, good enough to develop and
 * verify the map layers; they are NOT survey data. MapView tries the real
 * paths first (src/core/contracts.ts DATA) and only falls back to these.
 */
import type { Feature, FeatureCollection, LineString, Polygon } from "geojson";

const suburb = (
	suburbId: string,
	name: string,
	inner: boolean,
	ring: number[][],
): Feature<Polygon, { suburbId: string; name: string; inner: boolean }> => ({
	type: "Feature",
	properties: { suburbId, name, inner },
	geometry: { type: "Polygon", coordinates: [ring] },
});

/** Approximate inner-Melbourne suburbs around the Hoddle grid. */
export const sampleSuburbs: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		suburb("melbourne", "Melbourne", true, [
			[144.9556, -37.8186],
			[144.9724, -37.8183],
			[144.9727, -37.8075],
			[144.9556, -37.8073],
			[144.9556, -37.8186],
		]),
		suburb("carlton", "Carlton", true, [
			[144.956, -37.803],
			[144.967, -37.803],
			[144.967, -37.793],
			[144.956, -37.793],
			[144.956, -37.803],
		]),
		suburb("east-melbourne", "East Melbourne", true, [
			[144.9727, -37.8183],
			[144.985, -37.8186],
			[144.985, -37.8073],
			[144.9724, -37.8075],
			[144.9727, -37.8183],
		]),
		suburb("west-melbourne", "West Melbourne", true, [
			[144.9395, -37.8073],
			[144.9556, -37.8075],
			[144.9556, -37.7955],
			[144.9395, -37.795],
			[144.9395, -37.8073],
		]),
		suburb("north-melbourne", "North Melbourne", true, [
			[144.945, -37.803],
			[144.956, -37.803],
			[144.956, -37.789],
			[144.945, -37.789],
			[144.945, -37.803],
		]),
		suburb("parkville", "Parkville", true, [
			[144.945, -37.789],
			[144.96, -37.789],
			[144.96, -37.778],
			[144.945, -37.777],
			[144.945, -37.789],
		]),
		suburb("fitzroy", "Fitzroy", true, [
			[144.967, -37.803],
			[144.98, -37.8033],
			[144.98, -37.789],
			[144.967, -37.789],
			[144.967, -37.803],
		]),
		suburb("collingwood", "Collingwood", true, [
			[144.98, -37.8033],
			[144.993, -37.804],
			[144.993, -37.79],
			[144.98, -37.789],
			[144.98, -37.8033],
		]),
		suburb("docklands", "Docklands", true, [
			[144.938, -37.8098],
			[144.9556, -37.81],
			[144.9556, -37.819],
			[144.938, -37.8205],
			[144.938, -37.8098],
		]),
		suburb("southbank", "Southbank", true, [
			[144.9556, -37.8208],
			[144.9702, -37.8205],
			[144.9695, -37.833],
			[144.9542, -37.832],
			[144.9556, -37.8208],
		]),
		suburb("south-melbourne", "South Melbourne", true, [
			[144.938, -37.8205],
			[144.9556, -37.8208],
			[144.9542, -37.832],
			[144.954, -37.84],
			[144.938, -37.839],
			[144.938, -37.8205],
		]),
		suburb("port-melbourne", "Port Melbourne", true, [
			[144.948, -37.828],
			[144.962, -37.837],
			[144.959, -37.858],
			[144.941, -37.852],
			[144.948, -37.828],
		]),
		suburb("south-yarra", "South Yarra", true, [
			[144.9702, -37.8205],
			[144.99, -37.8213],
			[144.99, -37.848],
			[144.966, -37.847],
			[144.9702, -37.8205],
		]),
		suburb("prahran", "Prahran", true, [
			[144.985, -37.845],
			[145.005, -37.845],
			[145.005, -37.86],
			[144.985, -37.86],
			[144.985, -37.845],
		]),
		suburb("windsor", "Windsor", true, [
			[144.985, -37.86],
			[145.005, -37.86],
			[145.005, -37.872],
			[144.985, -37.872],
			[144.985, -37.86],
		]),
		suburb("toorak", "Toorak", true, [
			[145.0, -37.83],
			[145.025, -37.8295],
			[145.025, -37.85],
			[145.0, -37.851],
			[145.0, -37.83],
		]),
		// outer-ring stand-ins: `inner: false` stays out of the opening view
		suburb("brunswick", "Brunswick", false, [
			[144.95, -37.778],
			[144.975, -37.778],
			[144.975, -37.755],
			[144.95, -37.754],
			[144.95, -37.778],
		]),
		suburb("footscray", "Footscray", false, [
			[144.89, -37.79],
			[144.92, -37.79],
			[144.92, -37.815],
			[144.89, -37.814],
			[144.89, -37.79],
		]),
	],
};

/** Port Phillip Bay and the Yarra, simplified. */
export const sampleWater: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: { kind: "bay" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.946, -37.826],
						[144.95, -37.818],
						[144.912, -37.822],
						[144.9, -37.832],
						[144.875, -37.85],
						[144.878, -37.885],
						[144.912, -37.92],
						[144.948, -37.955],
						[145.006, -37.986],
						[145.038, -37.93],
						[145.01, -37.868],
						[144.987, -37.851],
						[144.962, -37.837],
						[144.946, -37.826],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { kind: "river" },
			geometry: {
				type: "LineString",
				coordinates: [
					[145.012, -37.823],
					[144.966, -37.819],
					[144.93, -37.821],
					[144.905, -37.824],
					[144.89, -37.838],
					[144.88, -37.85],
				],
			},
		},
	],
};

/** A few well-known open spaces (VEAC stand-ins). */
export const sampleParks: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: { name: "Royal Park" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.948, -37.779],
						[144.96, -37.779],
						[144.96, -37.789],
						[144.948, -37.789],
						[144.948, -37.779],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { name: "Carlton Gardens" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.958, -37.799],
						[144.966, -37.799],
						[144.966, -37.803],
						[144.958, -37.803],
						[144.958, -37.799],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { name: "Princes Park" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.958, -37.793],
						[144.966, -37.793],
						[144.966, -37.796],
						[144.958, -37.796],
						[144.958, -37.793],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { name: "Flagstaff Gardens" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.954, -37.81],
						[144.958, -37.81],
						[144.958, -37.813],
						[144.954, -37.813],
						[144.954, -37.81],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { name: "Fitzroy Gardens" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.975, -37.81],
						[144.982, -37.81],
						[144.982, -37.816],
						[144.975, -37.816],
						[144.975, -37.81],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { name: "Treasury Gardens" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.973, -37.816],
						[144.978, -37.816],
						[144.978, -37.82],
						[144.973, -37.82],
						[144.973, -37.816],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { name: "Royal Botanic Gardens" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.972, -37.83],
						[144.983, -37.83],
						[144.983, -37.842],
						[144.972, -37.842],
						[144.972, -37.83],
					],
				],
			},
		},
		{
			type: "Feature",
			properties: { name: "Albert Park" },
			geometry: {
				type: "Polygon",
				coordinates: [
					[
						[144.952, -37.843],
						[144.968, -37.843],
						[144.968, -37.857],
						[144.952, -37.857],
						[144.952, -37.843],
					],
				],
			},
		},
	],
};

/** Hoddle-grid streets plus a taste of Southbank (OSM stand-ins). */
const street = (
	name: string,
	line: number[][],
): Feature<LineString, { name: string; kind: string }> => ({
	type: "Feature",
	properties: { name, kind: "street" },
	geometry: { type: "LineString", coordinates: line },
});

export const sampleStreets: FeatureCollection = {
	type: "FeatureCollection",
	features: [
		street("Flinders Street", [
			[144.9556, -37.8183],
			[144.9724, -37.818],
		]),
		street("Collins Street", [
			[144.9556, -37.8159],
			[144.9724, -37.8157],
		]),
		street("Bourke Street", [
			[144.9556, -37.8131],
			[144.9724, -37.813],
		]),
		street("Lonsdale Street", [
			[144.9556, -37.8105],
			[144.9724, -37.8103],
		]),
		street("La Trobe Street", [
			[144.9556, -37.8078],
			[144.9724, -37.8076],
		]),
		street("Spencer Street", [
			[144.9556, -37.8186],
			[144.9556, -37.8073],
		]),
		street("King Street", [
			[144.958, -37.8185],
			[144.958, -37.8074],
		]),
		street("William Street", [
			[144.9604, -37.8184],
			[144.9604, -37.8074],
		]),
		street("Queen Street", [
			[144.9628, -37.8183],
			[144.9628, -37.8074],
		]),
		street("Elizabeth Street", [
			[144.9652, -37.8182],
			[144.9652, -37.8074],
		]),
		street("Swanston Street", [
			[144.9676, -37.8181],
			[144.9676, -37.8074],
		]),
		street("Russell Street", [
			[144.97, -37.818],
			[144.97, -37.8075],
		]),
		street("Spring Street", [
			[144.9724, -37.8179],
			[144.9724, -37.8076],
		]),
		street("Southbank Boulevard", [
			[144.962, -37.822],
			[144.968, -37.826],
		]),
		street("Queensbridge Street", [
			[144.958, -37.823],
			[144.966, -37.829],
		]),
	],
};
