/**
 * Fixture-derived sample points for the map-detail gates — the pure,
 * unit-testable half of tests/e2e/detail.ts (the A6 helpers
 * reorganisation, PR 1): road/stop/park/taxi/landmark/shop sample points
 * are derived from the committed fixture at import time
 * (tests/lib/fixtureTiles.ts) — the gates sample where the tiles really
 * hold that geometry, never invented coordinates. Extracted so the
 * selection can be unit-tested without a browser (PR 4 of the A6 plan);
 * detail.ts re-exports every name, so no spec changes.
 */
import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	distanceM,
	fixtureAreas,
	fixturePois,
	fixtureRoads,
	fixtureShopping,
	fixtureTransit,
	pointInArea,
	roadClassOf,
} from "../../lib/fixtureTiles";

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
	"..",
);

export type RoadSample = {
	kind: "highway" | "street" | "lane";
	lngLat: [number, number];
	name: string | null;
	isolationM: number;
};

/** ~220 m grid over road vertices for fast isolation lookups. */
const gridOf = (vertices: [number, number][]) => {
	const cell = (p: [number, number]) =>
		`${Math.round(p[0] * 450)},${Math.round(p[1] * 450)}`;
	const grid = new Map<string, [number, number][]>();
	for (const v of vertices) {
		const key = cell(v);
		const bucket = grid.get(key);
		if (bucket) bucket.push(v);
		else grid.set(key, [v]);
	}
	return { grid, cell };
};

const nearestInGrid = (
	point: [number, number],
	g: ReturnType<typeof gridOf>,
): number => {
	const [gx, gy] = g.cell(point).split(",").map(Number);
	let best = Number.POSITIVE_INFINITY;
	for (const dx of [0, -1, 1]) {
		for (const dy of [0, -1, 1]) {
			const bucket = g.grid.get(`${gx + dx},${gy + dy}`);
			if (!bucket) continue;
			for (const v of bucket) {
				const d = distanceM(point, v);
				if (d < best) best = d;
			}
		}
	}
	return best;
};

/** The most isolated mid-segment vertex of one road class near `around`: farthest from any other-class road vertex. */
const isolatedRoadSample = (
	kind: "highway" | "street" | "lane",
	around: [number, number],
	maxKm: number,
): RoadSample | null => {
	const roads = fixtureRoads().filter((r) => {
		const any = r.lines.flat()[0];
		return any && distanceM(any, around) < maxKm * 1000 * 1.5;
	});
	const othersGrid = gridOf(
		roads
			.filter((r) => roadClassOf(r) !== kind)
			.flatMap((r) => r.lines.flat() as [number, number][]),
	);
	let best: RoadSample | null = null;
	for (const road of roads) {
		if (roadClassOf(road) !== kind) continue;
		for (const line of road.lines) {
			if (line.length < 2) continue;
			const mid = line[Math.floor(line.length / 2)] as [number, number];
			if (distanceM(mid, around) > maxKm * 1000) continue;
			const isolation = nearestInGrid(mid, othersGrid);
			if (!best || isolation > best.isolationM)
				best = {
					kind,
					lngLat: [mid[0], mid[1]],
					name: road.name ?? null,
					isolationM: isolation,
				};
		}
	}
	return best;
};

/**
 * Road-hierarchy sample points in the CBD fixture tiles — the street probe
 * of the overlay gate (within the zoom-15 view of the CBD anchor).
 */
export const cbdRoadSamples = () => ({
	highway: isolatedRoadSample("highway", [144.955, -37.81], 2.5),
	street: isolatedRoadSample("street", [144.9643, -37.81329], 0.7),
	lane: isolatedRoadSample("lane", [144.955, -37.81], 1.5),
});

/**
 * Road-hierarchy samples as a CLUSTER: the freeway/street/lane triple near
 * `around` whose bounding box is smallest. Three independent
 * most-isolated picks scatter across 1.5 km — farther than a zoom-15
 * screen's ±750 m of latitude — while a cluster sits well inside the view
 * wherever the fixture holds all three classes together.
 */
export const clusteredRoadSamples = (
	around: [number, number],
	maxKm: number,
) => {
	const candidates = (kind: "highway" | "street" | "lane") => {
		const out: RoadSample[] = [];
		const roads = fixtureRoads().filter((r) => {
			const any = r.lines.flat()[0];
			return any && distanceM(any, around) < maxKm * 1000 * 1.5;
		});
		const othersGrid = gridOf(
			roads
				.filter((r) => roadClassOf(r) !== kind)
				.flatMap((r) => r.lines.flat() as [number, number][]),
		);
		for (const road of roads) {
			if (roadClassOf(road) !== kind) continue;
			for (const line of road.lines) {
				if (line.length < 2) continue;
				const mid = line[Math.floor(line.length / 2)] as [number, number];
				if (distanceM(mid, around) > maxKm * 1000) continue;
				const isolation = nearestInGrid(mid, othersGrid);
				if (isolation < 8) continue;
				out.push({
					kind,
					lngLat: [mid[0], mid[1]],
					name: road.name ?? null,
					isolationM: isolation,
				});
			}
		}
		return out;
	};
	const byKind = {
		highway: candidates("highway"),
		street: candidates("street"),
		lane: candidates("lane"),
	};
	const span = (triple: RoadSample[]) => {
		const lats = triple.map((s) => s.lngLat[1]);
		const lngs = triple.map((s) => s.lngLat[0]);
		// latitude is the scarce axis (±0.0068° of a zoom-15 screen); weight it
		return (
			Math.max(...lats) -
			Math.min(...lats) +
			(Math.max(...lngs) - Math.min(...lngs)) / 2
		);
	};
	let best: {
		samples: { highway: RoadSample; street: RoadSample; lane: RoadSample };
		span: number;
	} | null = null;
	for (const highway of byKind.highway) {
		for (const street of byKind.street) {
			for (const lane of byKind.lane) {
				const triple = [highway, street, lane];
				const s = span(triple);
				if (!best || s < best.span)
					best = { samples: { highway, street, lane }, span: s };
			}
		}
	}
	expect(
		best,
		`the fixture holds freeway, street and lane samples together within ${maxKm} km of ${around
			.map((v) => v.toFixed(4))
			.join(",")}`,
	).not.toBeNull();
	return best.samples;
};

/**
 * Road-hierarchy sample points around Footscray — the one fixture place
 * whose zoom-15 view holds freeway, street AND lane together (the CBD
 * view has no freeway: the nearest motorway runs 1.5 km south of the
 * Hoddle Grid centre). All three classes sit within 1 km of the Footscray
 * centre, well inside the ±1.2 km × ±750 m zoom-15 view.
 */
export const footscrayRoadSamples = () => ({
	highway: isolatedRoadSample("highway", [144.90286, -37.80277], 1),
	street: isolatedRoadSample("street", [144.90286, -37.80277], 1),
	lane: isolatedRoadSample("lane", [144.90286, -37.80277], 1),
});

/** A station, tram stop, bus stop, taxi rank and landmark of the CBD fixture tiles. */
export const cbdPoiSamples = () => {
	const pois = fixturePois();
	/** Inside the zoom-15 view of the CBD anchor: ±0.0136° lng (±640 px) ×
	 * ±0.0068° lat (±400 px) — the box the samples must project into. */
	const inZ15View = (p: { point: number[] }) =>
		Math.abs(p.point[0] - 144.9643) < 0.0136 &&
		Math.abs(p.point[1] - -37.81329) < 0.0068;
	/** Inside the zoom-16 view of the CBD anchor: ±0.0069° lng (±640 px at
	 * 93,206 px/°) × ±0.0034° lat (±400 px at 118,000 px/°). */
	const inZ16View = (p: { point: number[] }) =>
		Math.abs(p.point[0] - 144.9643) < 0.0069 &&
		Math.abs(p.point[1] - -37.81329) < 0.0034;
	const landmarkKinds = [
		"museum",
		"library",
		"gallery",
		"theatre",
		"arts_centre",
		"stadium",
		"university",
		"college",
		"hospital",
		"townhall",
		"attraction",
		"memorial",
		"monument",
	];
	return {
		station: pois.find((p) => p.kind === "station" && inZ15View(p)) ?? null,
		stationLabelled:
			pois.find(
				(p) =>
					p.kind === "station" &&
					Math.abs(p.point[0] - 144.9643) < 0.02 &&
					(p.minZoom ?? 99) <= 13,
			) ?? null,
		tramStop: pois.find((p) => p.kind === "tram_stop" && inZ15View(p)) ?? null,
		busStop: pois.find((p) => p.kind === "bus_stop" && inZ16View(p)) ?? null,
		// the taxi rank is sampled at zoom 16 (its contract threshold is 15.6): pick one inside the zoom-16 view
		taxi: pois.find((p) => p.kind === "taxi" && inZ16View(p)) ?? null,
		landmark:
			pois.find(
				(p) => inZ15View(p) && p.name && landmarkKinds.includes(p.kind),
			) ?? null,
	};
};

/** A small park (landuse) of the CBD fixture tiles with an interior sample point. */
export const cbdParkSample = (): {
	lngLat: [number, number];
	kind: string;
	name: string | null;
} | null => {
	for (const area of fixtureAreas("landuse")) {
		const ring = area.rings.reduce((a, b) => (b.length > a.length ? b : a), []);
		if (ring.length < 4) continue;
		const centre = ring[Math.floor(ring.length / 2)];
		if (
			Math.abs(centre[0] - 144.9643) > 0.0136 ||
			Math.abs(centre[1] - -37.81329) > 0.0068
		)
			continue;
		if (pointInArea(centre, area))
			return {
				lngLat: [centre[0], centre[1]],
				kind: area.kind,
				name: area.name ?? null,
			};
	}
	return null;
};

/** Owner-named and class stores of the fixture shopping index (pins render from the shopping source at their real coordinates). */
export const shoppingPins = () => {
	const stores = fixtureShopping().stores;
	// Costco: the Ringwood branch — the one inside the Ringwood camera's
	// zoom-15 view (the index's first Costco is Ardeer, 40 km west)
	const ringwood = [145.22369, -37.81387] as const;
	const costco =
		stores
			.filter((s) => s.chain === "Costco")
			.sort(
				(a, b) =>
					distanceM([a.lng, a.lat], [ringwood[0], ringwood[1]]) -
					distanceM([b.lng, b.lat], [ringwood[0], ringwood[1]]),
			)[0] ?? null;
	// the greengrocer and the independent supermarket of the FOOTSCRAY
	// zoom-16 view — the CBD view holds no greengrocer (measured: the
	// nearest sits 1.2 km north of the Hoddle Grid centre)
	const inFootscrayZ16 = (s: { lng: number; lat: number }) =>
		Math.abs(s.lng - 144.90286) < 0.0069 &&
		Math.abs(s.lat - -37.80277) < 0.0034;
	// the nearest in-view store: a dot at the view's edge is a fragile
	// sample (its patch clips at the canvas edge) — pick the central one
	const nearestInView = (kind: string) => {
		const candidates = stores
			.filter((s) => s.kind === kind && s.chain === null && inFootscrayZ16(s))
			.sort(
				(a, b) =>
					distanceM([a.lng, a.lat], [144.90286, -37.80277]) -
					distanceM([b.lng, b.lat], [144.90286, -37.80277]),
			);
		return candidates[0] ?? null;
	};
	return {
		costco,
		pandaMart: stores.find((s) => /panda/i.test(s.chain ?? "")) ?? null,
		footscrayMarket: stores.find((s) => s.name === "Footscray Market") ?? null,
		greengrocer: nearestInView("greengrocer"),
		supermarket: nearestInView("supermarket"),
	};
};

/** The curated newcomer pins of the published index (Round 4 enrichment
 * layer): newcomer.json is small and committed, so the gate reads the real
 * public file — no fixture cut-out exists (the GeoJSON source renders the
 * pins wherever the camera goes; only the base tiles are fixtures). */
export const newcomerPins = () => {
	const places = JSON.parse(
		readFileSync(path.join(ROOT, "public", "data", "newcomer.json"), "utf8"),
	).places as {
		category: string;
		kind: string;
		name: string;
		lng: number;
		lat: number;
	}[];
	// the Iranian pin inside the Box Hill camera's reach (the index's
	// closest to the box-hill centre) and the government pin at the CBD
	// (Medicare Service Centre Melbourne, 219 m from the melbourne-central-city point)
	const nearest = (kind: string, to: [number, number]) =>
		places
			.filter((p) => p.kind === kind)
			.sort(
				(a, b) => distanceM([a.lng, a.lat], to) - distanceM([b.lng, b.lat], to),
			)[0] ?? null;
	return {
		iranian: nearest("iranian_grocer", [145.12406, -37.82129]),
		government: nearest("government_service", [144.9643, -37.81329]),
	};
};

/** The REQUEST-1 port's service dot for the pixel gate: the medical centre
 * nearest the CBD point (Collins St Medical Center, 324 m — inside the CBD
 * fixture camera's reach, like the government pin), from the real
 * services.json (the fixture maps only the tile set, shopping and the
 * sprite; the services index serves from the built tree). */
export const servicePlace = () => {
	const places = JSON.parse(
		readFileSync(path.join(ROOT, "public", "data", "services.json"), "utf8"),
	).places as {
		category: string;
		kind: string;
		name: string;
		lng: number;
		lat: number;
	}[];
	return (
		places
			.filter((p) => p.kind === "medical_centre")
			.sort(
				(a, b) =>
					distanceM([a.lng, a.lat], [144.9643, -37.81329]) -
					distanceM([b.lng, b.lat], [144.9643, -37.81329]),
			)[0] ?? null
	);
};

const lineVertices = (geometry: {
	type: string;
	coordinates: unknown;
}): [number, number][] => {
	const out: [number, number][] = [];
	const walk = (node: unknown): void => {
		if (!Array.isArray(node)) return;
		if (typeof node[0] === "number" && typeof node[1] === "number") {
			out.push([node[0], node[1]]);
			return;
		}
		for (const child of node) walk(child);
	};
	walk(geometry.coordinates);
	return out;
};

/** A train line vertex near the CBD for the zoom-12 network-view pixel gate. */
export const trainLineSample = (): {
	lngLat: [number, number];
	line: string;
	operator: string;
} | null => {
	for (const feature of fixtureTransit("train").features) {
		const vertices = lineVertices(
			feature.geometry as { type: string; coordinates: unknown },
		);
		const mid = vertices[Math.floor(vertices.length / 2)];
		if (mid && distanceM(mid, [144.96, -37.815]) < 1500)
			return {
				lngLat: mid,
				line: String(feature.properties?.name ?? ""),
				operator: String(feature.properties?.operator ?? ""),
			};
	}
	return null;
};

/** A bus route vertex near the CBD for the bus-switch pixel gate. */
export const busLineSample = (): {
	lngLat: [number, number];
	route: string;
} | null => {
	for (const feature of fixtureTransit("bus").features) {
		const vertices = lineVertices(
			feature.geometry as { type: string; coordinates: unknown },
		);
		const mid = vertices[Math.floor(vertices.length / 2)];
		if (mid && distanceM(mid, [144.958, -37.812]) < 600)
			return { lngLat: mid, route: String(feature.properties?.name ?? "") };
	}
	return null;
};
