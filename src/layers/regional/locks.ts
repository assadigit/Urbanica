/**
 * "Outside metropolitan Melbourne" lock markers (spec §9.2, §10; UI-UX-LAWS §2):
 * up to three restrained markers on the regional councils next to the
 * metropolitan perimeter, where the regional context is still faintly
 * visible before it dissolves to white. Pure placement maths — no DOM, no
 * map — so the rule is unit-tested (locks.test.ts); Markers.tsx draws them.
 *
 * The rule, from the shipped geometry only (never a hand-picked coordinate):
 *  1. a regional council is a candidate when one of its boundary vertices
 *     lies within ADJACENT_DEG (≈ 1 km) of the perimeter — i.e. it shares
 *     a border with active coverage;
 *  2. its anchor is an interior point of the regional polygon about
 *     TARGET_DEG (≈ 5 km) outside the perimeter, as close as possible to
 *     the middle of that shared border, and never closer than MIN_DEG — so
 *     a marker never sits on, nor inside, active coverage;
 *  3. candidates are ranked by the brief's preference (PREFERRED_LOCK_LGAS,
 *     in order) and then by shared-border length, and the first MAX_LOCKS
 *     are kept. Deterministic: file order breaks every tie.
 *
 * Distances are planar, in latitude degrees (longitude scaled by cos lat,
 * ≈ 111 km per degree) — fine at the kilometre scale this rule works at.
 */
import type { FeatureCollection } from "geojson";
import type { LgaProps } from "../../core/contracts";
import {
	outerRings,
	pointInRing,
	type LngLat,
	type Ring,
} from "../../map/geometry";

export const MAX_LOCKS = 3;

/** Regional councils the round-2 brief names as examples, matched on `LgaProps.name`. */
export const PREFERRED_LOCK_LGAS = [
	"Mitchell",
	"Macedon Ranges",
	"Greater Geelong",
] as const;

/** A boundary vertex this close to the perimeter (degrees, ≈ 1 km) means a shared border. */
export const ADJACENT_DEG = 0.01;
/** The anchor's distance band outside the perimeter, degrees (≈ 3–6.5 km). */
export const LOCK_MIN_DEG = 0.03;
export const LOCK_TARGET_DEG = 0.045;
const LOCK_MAX_DEG = 0.06;
/** Interior-point search step, degrees (≈ 1.5 km). */
const GRID_STEP = 0.015;
/** Cell size of the perimeter vertex index, degrees. */
const CELL = 0.02;

const COS_LAT = Math.cos((-37.8 * Math.PI) / 180);
const DEG_TO_KM = 111;

/** Planar distance in "latitude-degree" units (longitude scaled by cos lat). */
const planarDistance = (a: LngLat, b: LngLat): number =>
	Math.hypot((a[0] - b[0]) * COS_LAT, a[1] - b[1]);

export type LockMarker = {
	lgaId: string;
	/** the regional council's display name (LgaProps.name) */
	name: string;
	/** interior anchor of the regional polygon, outside active coverage */
	anchor: LngLat;
	/** approximate kilometres from the anchor to the perimeter */
	distanceKm: number;
};

type Feature = FeatureCollection["features"][number];

/** A regional council that shares a border with active coverage: `border` holds its vertices on the perimeter. */
type Candidate = { feature: Feature; properties: LgaProps; border: LngLat[] };

const ringsOf = (feature: Feature): Ring[] =>
	outerRings(feature.geometry as { type: string; coordinates?: unknown });

/** Inside any outer ring of the feature, ignoring holes (good enough for a placement guard). */
const insideFeature = (point: LngLat, feature: Feature): boolean =>
	ringsOf(feature).some((ring) => pointInRing(point, ring));

/**
 * A bucket index over the perimeter (its vertices and points along every
 * edge): `nearest(point, limit)` is the distance to the closest perimeter
 * point, or Infinity beyond `limit` — the only question the placement asks. Rings of cells are searched outward
 * until a ring cannot beat the best distance found.
 */
class VertexIndex {
	private readonly cells = new Map<string, LngLat[]>();

	constructor(rings: Ring[]) {
		// every vertex, plus points along each edge every half cell, so the
		// distance to the nearest indexed point is the distance to the
		// perimeter itself — not just to its (possibly sparse) vertices
		for (const ring of rings)
			for (let i = 0; i < ring.length - 1; i++) {
				const a = ring[i] as LngLat;
				const b = ring[i + 1] as LngLat;
				const steps = Math.max(1, Math.ceil(planarDistance(a, b) / (CELL / 2)));
				for (let step = 0; step < steps; step++) {
					const t = step / steps;
					this.add([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
				}
			}
	}

	private key(cx: number, cy: number): string {
		return `${cx},${cy}`;
	}

	private add(point: LngLat): void {
		const key = this.key(
			Math.floor(point[0] / CELL),
			Math.floor(point[1] / CELL),
		);
		const bucket = this.cells.get(key);
		if (bucket) bucket.push(point);
		else this.cells.set(key, [point]);
	}

	nearest(point: LngLat, limit: number): number {
		const cx = Math.floor(point[0] / CELL);
		const cy = Math.floor(point[1] / CELL);
		let best = Number.POSITIVE_INFINITY;
		for (let radius = 0; radius * CELL <= limit + CELL; radius++) {
			// the closest any vertex in this ring of cells can be
			const ringReach = (radius - 1) * CELL;
			if (best <= ringReach) break;
			for (let dx = -radius; dx <= radius; dx++)
				for (let dy = -radius; dy <= radius; dy++) {
					if (radius > 0 && Math.abs(dx) !== radius && Math.abs(dy) !== radius)
						continue;
					for (const vertex of this.cells.get(this.key(cx + dx, cy + dy)) ??
						[]) {
						const d = planarDistance(point, vertex);
						if (d < best) best = d;
					}
				}
		}
		return best <= limit ? best : Number.POSITIVE_INFINITY;
	}
}

export const toLockMarkers = (
	metro: FeatureCollection | null,
	regional: FeatureCollection | null,
): LockMarker[] => {
	if (!metro || !regional) return [];
	const metroRings: Ring[] = metro.features.flatMap((feature) =>
		ringsOf(feature),
	);
	if (metroRings.length === 0) return [];
	const perimeter = new VertexIndex(metroRings);

	const candidates: Candidate[] = [];
	for (const feature of regional.features) {
		const properties = (feature.properties ?? {}) as Partial<LgaProps>;
		if (
			typeof properties.lgaId !== "string" ||
			typeof properties.name !== "string"
		)
			continue;
		const rings = ringsOf(feature);
		if (rings.length === 0) continue;
		// the shared border: this council's vertices that sit on the perimeter
		const border: LngLat[] = [];
		for (const ring of rings)
			for (const vertex of ring) {
				const point = vertex as LngLat;
				if (perimeter.nearest(point, ADJACENT_DEG) <= ADJACENT_DEG)
					border.push(point);
			}
		if (border.length === 0) continue; // not adjacent to active coverage
		candidates.push({ feature, properties: properties as LgaProps, border });
	}

	const rank = (candidate: Candidate): [number, number] => {
		const preferred = (PREFERRED_LOCK_LGAS as readonly string[]).indexOf(
			candidate.properties.name,
		);
		return [
			preferred === -1 ? PREFERRED_LOCK_LGAS.length : preferred,
			-candidate.border.length,
		];
	};
	// Array.prototype.sort is stable: file order breaks every remaining tie
	candidates.sort((a, b) => {
		const [pa, la] = rank(a);
		const [pb, lb] = rank(b);
		return pa - pb || la - lb;
	});

	const markers: LockMarker[] = [];
	for (const candidate of candidates.slice(0, MAX_LOCKS)) {
		const anchor = anchorFor(candidate, perimeter);
		if (anchor) markers.push(anchor);
	}
	return markers;
};

/**
 * The interior point of the candidate about LOCK_TARGET_DEG outside the
 * perimeter, nearest to the middle of the shared border; null when the
 * grid finds none (a sliver of a council) — such a council gets no marker.
 */
const anchorFor = (
	candidate: Candidate,
	perimeter: VertexIndex,
): LockMarker | null => {
	const rings = ringsOf(candidate.feature);
	let west = Number.POSITIVE_INFINITY;
	let south = Number.POSITIVE_INFINITY;
	let east = Number.NEGATIVE_INFINITY;
	let north = Number.NEGATIVE_INFINITY;
	for (const ring of rings)
		for (const [lng, lat] of ring) {
			if (lng < west) west = lng;
			if (lat < south) south = lat;
			if (lng > east) east = lng;
			if (lat > north) north = lat;
		}
	// the middle of the shared border (vertex mean) is where the marker belongs
	let borderX = 0;
	let borderY = 0;
	for (const [lng, lat] of candidate.border) {
		borderX += lng;
		borderY += lat;
	}
	const borderMid: LngLat = [
		borderX / candidate.border.length,
		borderY / candidate.border.length,
	];

	let best: { point: LngLat; score: number; distance: number } | null = null;
	for (let lng = west; lng <= east; lng += GRID_STEP) {
		for (let lat = south; lat <= north; lat += GRID_STEP) {
			const point: LngLat = [lng, lat];
			if (!insideFeature(point, candidate.feature)) continue;
			const distance = perimeter.nearest(point, LOCK_MAX_DEG);
			if (!(distance >= LOCK_MIN_DEG) || distance > LOCK_MAX_DEG) continue;
			const score =
				planarDistance(point, borderMid) +
				2 * Math.abs(distance - LOCK_TARGET_DEG);
			if (!best || score < best.score) best = { point, score, distance };
		}
	}
	if (!best) return null;
	return {
		lgaId: candidate.properties.lgaId,
		name: candidate.properties.name,
		anchor: [
			Number(best.point[0].toFixed(5)),
			Number(best.point[1].toFixed(5)),
		],
		distanceKm: Number((best.distance * DEG_TO_KM).toFixed(1)),
	};
};
