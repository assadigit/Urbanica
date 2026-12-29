/**
 * Active councils layer (spec §7.2): the 31 LGA polygons as the active
 * land tone plus internal boundaries that are quieter than the perimeter.
 * Non-interactive — locality selection stays on `suburbs-fill`. The council
 * name overlay lives in Labels.tsx (independent of SuburbLabels, spec §8.1).
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { LgaProps } from "../../core/contracts";
import { labelAnchor, type LngLat } from "../../map/geometry";
import { opacity, theme } from "../../map/theme";

export const lgasSourceId = "lgas" as const;

/**
 * `promoteId` makes `lgaId` the feature id, so feature-state can address a
 * council by the contract's own identity (CONTRACTS §3.2) — the same
 * mechanism the suburbs source uses for `suburbId`.
 */
export const lgasSource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	data,
	promoteId: "lgaId",
});

/**
 * Active land, painted over the fade so nothing inside the perimeter is
 * ever whitened; internal edges sit between the locality outlines and the
 * perimeter in weight.
 */
export const lgasLayers: LayerSpecification[] = [
	{
		id: "lgas-fill",
		type: "fill",
		source: lgasSourceId,
		paint: { "fill-color": theme.land },
	},
	{
		id: "lgas-outline",
		type: "line",
		source: lgasSourceId,
		paint: {
			"line-color": theme.lgaOutline,
			"line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.9, 11, 1.4],
		},
	},
];

/**
 * The selected council (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §4): a
 * translucent accent wash over the polygon and a strong accent outline,
 * both driven by feature-state `selected` (CouncilSelectionSync) and
 * invisible on every other council. The wash sits above the scenery so it
 * tints parks and water too; the outline sits just under the metropolitan
 * perimeter, above the streets. Neither layer is interactive.
 */
const selected = ["boolean", ["feature-state", "selected"], false] as const;

export const lgasSelectedFillLayer: LayerSpecification = {
	id: "lgas-selected-fill",
	type: "fill",
	source: lgasSourceId,
	paint: {
		"fill-color": theme.accent,
		"fill-opacity": ["case", [...selected], opacity.councilSelected, 0],
	},
};

export const lgasSelectedOutlineLayer: LayerSpecification = {
	id: "lgas-selected-outline",
	type: "line",
	source: lgasSourceId,
	layout: { "line-join": "round", "line-cap": "round" },
	paint: {
		"line-color": theme.accent,
		"line-width": [
			"interpolate",
			["linear"],
			["zoom"],
			9,
			3,
			12.5,
			4,
			14,
			2,
		],
		"line-opacity": ["case", [...selected], 1, 0],
	},
};

export type LgaLabel = {
	id: string;
	name: string;
	/** interior anchor (pole of inaccessibility of the largest part) */
	anchor: LngLat | null;
	/** geographic bbox of every part [minLng, minLat, maxLng, maxLat] */
	box: [number, number, number, number] | null;
	/** file order — the deterministic tie-break for equal screen areas */
	order: number;
};

/**
 * Flattens the LGA features into overlay-ready labels. The display name is
 * `LgaProps.name` exactly as the data builder set it (CONTRACTS §3.2) —
 * nothing is derived from locality names. The anchor is the interior point
 * farthest from the boundary (labelAnchor), never a raw centroid that could
 * fall outside a concave or multipart council.
 */
export const toLgaLabels = (
	lgas: FeatureCollection | null,
): LgaLabel[] => {
	if (!lgas) return [];
	return lgas.features.flatMap((feature, index) => {
		const properties = (feature.properties ?? {}) as Partial<LgaProps>;
		if (typeof properties.lgaId !== "string" || typeof properties.name !== "string")
			return [];
		let minLng = Number.POSITIVE_INFINITY;
		let minLat = Number.POSITIVE_INFINITY;
		let maxLng = Number.NEGATIVE_INFINITY;
		let maxLat = Number.NEGATIVE_INFINITY;
		const geometry = feature.geometry as
			| { type: string; coordinates?: unknown }
			| undefined;
		const polygons = (
			geometry?.type === "Polygon"
				? [geometry.coordinates]
				: geometry?.type === "MultiPolygon"
					? geometry.coordinates
					: []
		) as number[][][][];
		for (const polygon of polygons) {
			for (const [lng, lat] of polygon[0] ?? []) {
				if (lng < minLng) minLng = lng;
				if (lat < minLat) minLat = lat;
				if (lng > maxLng) maxLng = lng;
				if (lat > maxLat) maxLat = lat;
			}
		}
		const box: [number, number, number, number] | null =
			polygons.length > 0 && polygons[0][0]?.length
				? [minLng, minLat, maxLng, maxLat]
				: null;
		return [
			{
				id: properties.lgaId,
				name: properties.name,
				anchor: labelAnchor({ type: "Feature", geometry: geometry ?? { type: "Point" } }),
				box,
				order: index,
			},
		];
	});
};
