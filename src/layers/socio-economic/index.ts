/**
 * Socio-economic profile choropleth: ABS SEIFA 2021 IRSAD deciles as
 * five teal bands over the suburb polygons. Off by default; the legend
 * switch turns it on and the data file loads only then. Drawn above the
 * land/parks but below hover/selection tints, roads and labels, so the
 * selected suburb and street detail stay legible. Suburbs with no ABS
 * score get the neutral missing fill (legend-noted).
 */
import type { LayerSpecification } from "maplibre-gl";
import { SEIFA_BANDS, SEIFA_MISSING_COLOR, type SeifaData } from "../../features/seifa";
import { suburbsSourceId } from "../suburbs";

export const seifaLayerId = "socio-economic-profile-fill" as const;

export function seifaLayer(data: SeifaData): LayerSpecification {
	const match: unknown[] = ["match", ["get", "suburbId"]];
	for (const [suburbId, entry] of Object.entries(data.suburbs)) {
		const band = SEIFA_BANDS.find(
			(candidate) => entry.decile >= candidate.minDecile && entry.decile <= candidate.maxDecile,
		);
		match.push(suburbId, band?.color ?? SEIFA_MISSING_COLOR);
	}
	match.push(SEIFA_MISSING_COLOR);
	return {
		id: seifaLayerId,
		type: "fill",
		source: suburbsSourceId,
		paint: {
			"fill-color": match as unknown as string,
			"fill-opacity": 0.72,
		},
	};
}
