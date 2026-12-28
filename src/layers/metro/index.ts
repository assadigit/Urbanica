/**
 * Metropolitan perimeter (spec §7.4, CONTRACTS §3.3): the derived outer
 * edge of the 31 LGAs, drawn as the strongest geographic outline and
 * always above the regional fade and context so it stays crisp wherever
 * the surroundings dissolve to white. A derived product — never styled or
 * described as a gazetted boundary.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { theme } from "../../map/theme";

export const metroSourceId = "metro-boundary" as const;
export const metroPerimeterLayerId = "metro-perimeter" as const;

export const metroSource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	data,
});

/** Continuous teal line, slightly heavier as the view tightens. */
export const metroPerimeterLayer: LayerSpecification = {
	id: metroPerimeterLayerId,
	type: "line",
	source: metroSourceId,
	layout: { "line-join": "round", "line-cap": "round" },
	paint: {
		"line-color": theme.perimeter,
		"line-width": [
			"interpolate",
			["linear"],
			["zoom"],
			7,
			1.4,
			10,
			2,
			13,
			2.6,
		],
	},
};
