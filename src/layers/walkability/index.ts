/**
 * Walkability choropleth: the Urbanica Walkability 2026 index as five
 * purple bands over the suburb polygons (80+ darkest). Off by
 * default; mutually exclusive with the socio-economic profile and
 * land-use character layers (src/features/choropleth.ts). Drawn above
 * the land/parks but below hover/selection tints, roads and labels,
 * like the other area-character layers. Suburbs with too few
 * residents to rate get the neutral missing fill (legend-noted).
 */
import type { LayerSpecification } from "maplibre-gl";
import {
	bandForScore,
	WALKABILITY_NOT_RATED_COLOR,
	type WalkabilityData,
} from "../../features/walkability";
import { suburbsSourceId } from "../suburbs";

export const walkabilityLayerId = "walkability-fill" as const;

export function walkabilityLayer(data: WalkabilityData): LayerSpecification {
	const match: unknown[] = ["match", ["get", "suburbId"]];
	for (const [suburbId, entry] of Object.entries(data.suburbs)) {
		match.push(
			suburbId,
			"notRated" in entry
				? WALKABILITY_NOT_RATED_COLOR
				: bandForScore(Math.round(entry.score)).color,
		);
	}
	match.push(WALKABILITY_NOT_RATED_COLOR);
	return {
		id: walkabilityLayerId,
		type: "fill",
		source: suburbsSourceId,
		paint: {
			"fill-color": match as unknown as string,
			"fill-opacity": 0.72,
		},
	};
}
