/**
 * Pure label data for the detail overlays (./Labels.tsx): which features get
 * a name, in what order, and where a street name sits. CONTRACTS-DETAIL §6:
 * street, station, landmark and shopping names from zoom 15.5; lanes and
 * footpaths are unnamed; supermarkets are never named.
 */

export const LABEL_MIN_ZOOM = 15.5;

/** Ranked in this order: freeway, arterial, street (lower first). */
export const STREET_KINDS = ["freeway", "arterial", "street"] as const;
export const streetKindRank = (kind: unknown): number => {
	const index = (STREET_KINDS as readonly string[]).indexOf(kind as string);
	return index === -1 ? STREET_KINDS.length : index;
};
/** A feature is named only when its kind is one of STREET_KINDS and it has a name. */
export const isLabelledStreet = (properties: { name?: unknown; kind?: unknown } | undefined): boolean =>
	typeof properties?.name === "string" && properties.name !== "" &&
	typeof properties.kind === "string" && (STREET_KINDS as readonly string[]).includes(properties.kind);

/** Landmark classes by importance to a visitor (lower first). */
export const LANDMARK_CLASS_RANK = ["museum", "stadium", "gallery", "arts_centre", "zoo", "attraction", "monument", "university", "hospital", "library"] as const;
export const landmarkRank = (cls: unknown): number => {
	const index = (LANDMARK_CLASS_RANK as readonly string[]).indexOf(cls as string);
	return index === -1 ? LANDMARK_CLASS_RANK.length : index;
};

/**
 * Shopping kinds that are named, by priority; `supermarket` is absent on
 * purpose. Round 4: the Iranian and Middle-Eastern grocers lead right after
 * markets (the owner's priority — a curated, high-value handful), cheap eats
 * sit after the chemists and before the fruit shops, and the rest of the
 * newcomer retail kinds follow (CONTRACTS-DETAIL §6).
 */
export const NAMED_SHOPPING = [
	"market",
	"iranian_grocer",
	"middle_east_grocer",
	"discount_chain",
	"op_shop",
	"chemist",
	"cheap_eats",
	"fruit_veg",
	"budget_supermarket",
	"discount_chemist",
	"printing",
	"bicycle_shop",
] as const;
export const shoppingRank = (kind: unknown): number => (NAMED_SHOPPING as readonly string[]).indexOf(kind as string);

export type StreetCandidate = {
	name: string;
	anchor: [number, number];
	angle: number;
	lengthPx: number;
	rank: number;
};

/** One candidate per street name: its longest projected segment's midpoint, text along the segment, never upside-down. */
export const toStreetCandidates = (
	features: { properties?: { name?: unknown; kind?: unknown }; geometry?: { type: string; coordinates?: unknown } }[],
	project: (lngLat: [number, number]) => { x: number; y: number },
): StreetCandidate[] => {
	const best = new Map<string, { candidate: StreetCandidate; lengthPx: number }>();
	for (const feature of features) {
		if (!isLabelledStreet(feature.properties)) continue;
		if (feature.geometry?.type !== "LineString") continue;
		const coords = feature.geometry.coordinates as [number, number][];
		if (!Array.isArray(coords) || coords.length < 2) continue;
		const name = feature.properties?.name as string;
		const rank = streetKindRank(feature.properties?.kind);
		for (let i = 0; i < coords.length - 1; i++) {
			const a = project(coords[i]);
			const b = project(coords[i + 1]);
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const length = Math.hypot(dx, dy);
			if (length < 24) continue;
			const previous = best.get(name);
			if (previous && previous.lengthPx >= length) continue;
			let angle = Math.atan2(dy, dx);
			if (angle > Math.PI / 2) angle -= Math.PI;
			if (angle < -Math.PI / 2) angle += Math.PI;
			best.set(name, {
				candidate: { name, anchor: [(coords[i][0] + coords[i + 1][0]) / 2, (coords[i][1] + coords[i + 1][1]) / 2], angle, lengthPx: length, rank },
				lengthPx: length,
			});
		}
	}
	return [...best.values()].map((entry) => entry.candidate);
};

/** The exact axis-aligned extent of a rotated text rectangle. */
export const textAABB = (center: { x: number; y: number }, width: number, height: number, angle: number) => {
	const cos = Math.abs(Math.cos(angle));
	const sin = Math.abs(Math.sin(angle));
	const w = (width * cos + height * sin) / 2;
	const h = (width * sin + height * cos) / 2;
	return { x1: center.x - w, y1: center.y - h, x2: center.x + w, y2: center.y + h };
};

/** A named point feature read back from a rendered layer. */
export type NamePoint = { key: string; name: string; lng: number; lat: number; priority: number };

/** Great-circle distance in metres at Melbourne's scale (equirectangular; exact enough at 60 m). */
export const metresBetween = (a: [number, number], b: [number, number]): number => {
	const cos = Math.cos((a[1] * Math.PI) / 180);
	const dx = (b[0] - a[0]) * 111320 * cos;
	const dy = (b[1] - a[1]) * 110540;
	return Math.hypot(dx, dy);
};

/**
 * Stations are duplicated across tile edges (about 23 metropolitan-wide):
 * a point within `minSeparationM` of one already kept is dropped, so a name
 * that tiles carry twice gets one label. The first point kept wins (features
 * come in priority order from the caller's sort).
 */
export const dropNearDuplicates = <T extends { lng: number; lat: number }>(points: T[], minSeparationM: number): T[] => {
	if (minSeparationM <= 0) return points;
	const kept: T[] = [];
	for (const point of points) {
		if (kept.some((k) => metresBetween([k.lng, k.lat], [point.lng, point.lat]) < minSeparationM)) continue;
		kept.push(point);
	}
	return kept;
};

/** Service kinds by importance to a newcomer (lower first): health and money before community and fitness. */
export const SERVICE_KIND_RANK = ["medical_centre", "bank", "government_service", "aquatic_centre", "community_centre", "budget_gym"] as const;
export const serviceRank = (kind: unknown): number => {
	const index = (SERVICE_KIND_RANK as readonly string[]).indexOf(kind as string);
	return index === -1 ? SERVICE_KIND_RANK.length : index;
};

export const toNamePoints = (
	features: { geometry?: { type: string; coordinates?: unknown }; properties?: Record<string, unknown> }[],
	rank: (properties: Record<string, unknown>) => number,
	minSeparationM = 0,
): NamePoint[] =>
	dropNearDuplicates(features.flatMap((feature) => {
		const name = feature.properties?.name;
		if (typeof name !== "string" || name === "" || feature.geometry?.type !== "Point") return [];
		const [lng, lat] = feature.geometry.coordinates as number[];
		if (typeof lng !== "number" || typeof lat !== "number") return [];
		// The key must be STABLE across recomputes (a place keeps its element,
		// its measured size and its slot): queryRenderedFeatures returns
		// features in tile-load order, so an index in the key remakes every
		// element on every late tile — each new element measures 0 px while
		// hidden, places at its home slot as a zero-size rectangle that
		// collides with nothing, and the CBD floods with overlapping names.
		// Kind + quantised coordinates + name identify a place exactly.
		return [{ key: `${feature.properties?.kind ?? feature.properties?.class ?? "p"}-${lng.toFixed(4)}-${lat.toFixed(4)}-${name}`, name, lng, lat, priority: rank(feature.properties ?? {}) }];
	}), minSeparationM);
