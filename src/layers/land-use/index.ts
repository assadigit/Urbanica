/**
 * Land-use character choropleth: each suburb shaded by its dominant
 * planning-zone category (sand residential, amber commercial, green,
 * grey-purple industrial, pale olive rural, muted mixed), stronger
 * as the dominant share grows. Off by default; mutually exclusive
 * with the socio-economic profile layer (src/features/choropleth.ts).
 * Drawn above the land/parks but below hover/selection tints, roads
 * and labels, like the socio-economic layer.
 */
import type { LayerSpecification } from "maplibre-gl";
import { landUseColor, type LandUseData } from "../../features/landUse";
import { suburbsSourceId } from "../suburbs";

export const landUseLayerId = "land-use-character-fill" as const;

export function landUseLayer(data: LandUseData): LayerSpecification {
	const match: unknown[] = ["match", ["get", "suburbId"]];
	for (const [suburbId, entry] of Object.entries(data.suburbs)) {
		match.push(suburbId, landUseColor(entry));
	}
	match.push("#e8e8e8");
	return {
		id: landUseLayerId,
		type: "fill",
		source: suburbsSourceId,
		paint: {
			"fill-color": match as unknown as string,
			"fill-opacity": 0.72,
		},
	};
}
