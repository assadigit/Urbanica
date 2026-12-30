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
import { theme } from "../../map/theme";

export const lgasSourceId = "lgas" as const;

export const lgasSource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	promoteId: "lgaId",
	data,
});
export const lgasSelectedFillLayerId = "lgas-selected-fill" as const;
export const lgasSelectedCasingLayerId = "lgas-selected-casing" as const;
export const lgasSelectedOutlineLayerId = "lgas-selected-outline" as const;
const selectedOpacity=(on:number)=>["case",["boolean",["feature-state","selected"],false],on,0] as unknown as number;
/* ---- the picked council (the council index / finder, spec round 5) ----
   The whole council is highlighted in BLUE the moment it is chosen: a
   soft blue tint over its exact polygon and a confident blue outline
   with a light casing, driven by feature-state on the lgas source
   (promoteId above). Multipart polygons and holes render natively — the
   real geometry is highlighted, never an approximation. */
/** The picked council's fill: a translucent blue tint over the whole polygon. */
export const lgasSelectedFillLayer: LayerSpecification={id:lgasSelectedFillLayerId,type:"fill",source:lgasSourceId,paint:{"fill-color":theme.accent,"fill-opacity":selectedOpacity(0.14)}};
/** The blue outline's light casing (1 px each side): keeps the selection edge legible where the boundary crosses water, parks or busy detail. */
export const lgasSelectedCasingLayer=(phone:boolean):LayerSpecification=>({id:lgasSelectedCasingLayerId,type:"line",source:lgasSourceId,layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":theme.selectionCasing,"line-width":phone?4.5:5.5,"line-opacity":selectedOpacity(0.9)}});
/** The picked council's boundary: the strongest geographic outline on the map. */
export const lgasSelectedOutlineLayer=(phone:boolean):LayerSpecification=>({id:lgasSelectedOutlineLayerId,type:"line",source:lgasSourceId,layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":theme.accent,"line-width":phone?2.75:3.5,"line-opacity":selectedOpacity(1)}});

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
