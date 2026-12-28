/**
 * Optional central-city precincts (spec §7.9, §8.6C, CONTRACTS §4.3):
 * sourced local-area / urban-renewal outlines shown only where the data
 * exists, revealed with the detail band. Context only — never part of the
 * coverage model.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { CentralPrecinctProps } from "../../core/contracts";
import { labelAnchor, type LngLat } from "../../map/geometry";
import { theme } from "../../map/theme";

export const precinctsSourceId = "central-precincts" as const;
/** precinct outlines and names arrive with the detail band */
export const precinctsMinZoom = 13;

export const precinctsSource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	data,
});

/** Points carry no fill; the filter keeps the fill to polygons. */
export const precinctsLayers: LayerSpecification[] = [
	{
		id: "central-precincts-fill",
		type: "fill",
		source: precinctsSourceId,
		filter: ["==", ["geometry-type"], "Polygon"],
		minzoom: precinctsMinZoom,
		paint: { "fill-color": theme.precinctFill },
	},
	{
		id: "central-precincts-outline",
		type: "line",
		source: precinctsSourceId,
		filter: ["==", ["geometry-type"], "Polygon"],
		minzoom: precinctsMinZoom,
		layout: { "line-join": "round" },
		paint: {
			"line-color": theme.precinctOutline,
			"line-width": ["interpolate", ["linear"], ["zoom"], 13, 1, 15, 1.75],
		},
	},
];

export type PrecinctLabel = {
	id: string;
	name: string;
	kind: "polygon" | "point";
	anchor: LngLat | null;
	/** file order — deterministic tie-break */
	order: number;
};

/** Flattens polygons (interior anchor) and points (the point itself). */
export const toPrecinctLabels = (
	precincts: FeatureCollection | null,
): PrecinctLabel[] => {
	if (!precincts) return [];
	return precincts.features.flatMap((feature, index): PrecinctLabel[] => {
		const p = (feature.properties ?? {}) as Partial<CentralPrecinctProps>;
		if (typeof p.precinctId !== "string" || typeof p.name !== "string")
			return [];
		const geometry = feature.geometry as
			| { type: string; coordinates?: unknown }
			| undefined;
		if (geometry?.type === "Point") {
			const [lng, lat] = geometry.coordinates as number[];
			if (typeof lng !== "number" || typeof lat !== "number") return [];
			return [
				{
					id: p.precinctId,
					name: p.name,
					kind: "point" as const,
					anchor: [lng, lat] as LngLat,
					order: index,
				},
			];
		}
		return [
			{
				id: p.precinctId,
				name: p.name,
				kind: "polygon" as const,
				anchor: labelAnchor({ type: "Feature", geometry: geometry ?? { type: "Point" } }),
				order: index,
			},
		];
	});
};
