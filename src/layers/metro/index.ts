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
export const metroPerimeterShadowLayerId = "metro-perimeter-shadow" as const;

export const metroSource = (data: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data,
});

/**
 * A very soft neutral shadow under the teal line (the round-2 palette
 * amendment allows one; it is a shadow, not a glow — grey-navy at 10 %,
 * blurred, never the perimeter colour). It sits directly below the
 * perimeter and above the streets, so the line itself stays crisp.
 */
export const metroPerimeterShadowLayer: LayerSpecification = {
	id: metroPerimeterShadowLayerId,
	type: "line",
	source: metroSourceId,
	layout: { "line-join": "round", "line-cap": "round" },
	paint: {
		"line-color": theme.perimeterShadow,
		"line-width": ["interpolate", ["linear"], ["zoom"], 7, 4, 10, 6, 13, 8],
		"line-blur": ["interpolate", ["linear"], ["zoom"], 7, 2, 10, 3, 13, 4],
	},
};

/** Continuous teal line, slightly heavier as the view tightens. */
export const metroPerimeterLayer: LayerSpecification = {
	id: metroPerimeterLayerId,
	type: "line",
	source: metroSourceId,
	layout: { "line-join": "round", "line-cap": "round" },
	paint: {
		"line-color": theme.perimeter,
		"line-width": ["interpolate", ["linear"], ["zoom"], 7, 1.4, 10, 2, 13, 2.6],
	},
};
