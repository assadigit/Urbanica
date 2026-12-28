/**
 * Central-city context (spec §7.7, §8.6A, CONTRACTS §4.1): a sourced
 * outline with an extremely light tint for the Hoddle Grid / central-city
 * core. Context only — it never feeds the perimeter, the LGAs or the
 * localities. The callout (name = the displayed feature's `name`, leader
 * line when the polygon is tiny) lives in Callout.tsx.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { CentralCityContextProps } from "../../core/contracts";
import { centroidOfRing, mainRing, type LngLat, type Ring } from "../../map/geometry";
import { toCentrePoints } from "../centres";
import { theme } from "../../map/theme";

export const centralCitySourceId = "central-city" as const;

export const centralCitySource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	data,
});

/** Tint first, outline above it (CONTRACTS §5.1 order 9). */
export const centralCityLayers: LayerSpecification[] = [
	{
		id: "central-city-fill",
		type: "fill",
		source: centralCitySourceId,
		paint: { "fill-color": theme.centralCityFill },
	},
	{
		id: "central-city-outline",
		type: "line",
		source: centralCitySourceId,
		layout: { "line-join": "round" },
		paint: {
			"line-color": theme.centralCity,
			"line-width": ["interpolate", ["linear"], ["zoom"], 7, 1.25, 12, 2.25],
		},
	},
];

export type CentralCityShape = {
	id: string;
	/** "polygon": a published outline; "point": the central-city centre anchor (no outline published) */
	kind: "point" | "polygon";
	/** the callout text — exactly the feature's `name` */
	name: string;
	geometryStatus: CentralCityContextProps["geometryStatus"];
	/** interior anchor of the largest part (the leader line ends here) */
	anchor: LngLat | null;
	/** geographic bbox [minLng, minLat, maxLng, maxLat] */
	box: [number, number, number, number] | null;
	/** file order — the primary (first) callout wins its slot first */
	order: number;
};

/** Flattens the polygons for the callout; skips anything unusable. */
export const toCentralCityShapes = (
	centralCity: FeatureCollection | null,
): CentralCityShape[] => {
	if (!centralCity) return [];
	return centralCity.features.flatMap((feature, index) => {
		const p = (feature.properties ?? {}) as Partial<CentralCityContextProps>;
		const ring: Ring | null = mainRing(feature.geometry);
		if (
			!ring ||
			typeof p.contextId !== "string" ||
			typeof p.name !== "string" ||
			(p.geometryStatus !== "official_source" &&
				p.geometryStatus !== "indicative_derived")
		)
			return [];
		let minLng = Number.POSITIVE_INFINITY;
		let minLat = Number.POSITIVE_INFINITY;
		let maxLng = Number.NEGATIVE_INFINITY;
		let maxLat = Number.NEGATIVE_INFINITY;
		for (const [lng, lat] of ring) {
			if (lng < minLng) minLng = lng;
			if (lat < minLat) minLat = lat;
			if (lng > maxLng) maxLng = lng;
			if (lat > maxLat) maxLat = lat;
		}
		return [
			{
				id: p.contextId,
				kind: "polygon",
				name: p.name,
				geometryStatus: p.geometryStatus,
				// the CBD core is compact; the exact centroid of its ring is
				// the leader's end and sits inside the grid
				anchor: centroidOfRing(ring),
				box: [minLng, minLat, maxLng, maxLat],
				order: index,
			},
		];
	});
};

/**
 * The fallback anchor when no central-city outline is published (the
 * central-city-context file is absent this round — see
 * docs/CONTEXT-SOURCES.md §4): the strategic-centres feature with
 * placeType "central_city", a sourced interior point of the gazetted
 * locality. Its own name is the callout text ("Melbourne central city"),
 * never "Hoddle Grid"; the status is the source's (official Vicmap Admin
 * locality point) and the kind says plainly that this is a point, not a
 * boundary.
 */
export const centralCityFromCentres = (
	centres: FeatureCollection | null,
): CentralCityShape[] => {
	if (!centres) return [];
	const centre = toCentrePoints(centres).find(
		(candidate) => candidate.placeType === "central_city",
	);
	if (!centre) return [];
	return [
		{
			id: centre.id,
			kind: "point",
			name: centre.name,
			geometryStatus: "official_source",
			anchor: [centre.lng, centre.lat],
			box: null,
			order: 0,
		},
	];
};
