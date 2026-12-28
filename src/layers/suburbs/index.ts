/**
 * Suburbs layer: faint outlines over near-white land, plus accent hover
 * and selection passes driven by `feature-state` (keys are `suburbId`,
 * promoted on the source). Selection styling follows docs/SPEC.md: blue
 * outline, pale blue fill. The passes are exported separately so style
 * assembly can slot water and parks between land and highlights.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { opacity, theme } from "../../map/theme";

export const suburbsSourceId = "suburbs" as const;
/** the only interactive layer: everything else is paint-only */
export const suburbsFillLayerId = "suburbs-fill" as const;

export const suburbsSource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	// promoteId lets feature-state key on suburbId instead of a numeric id
	promoteId: "suburbId",
	data,
});

const hoverOpacity = [
	"case",
	["boolean", ["feature-state", "hover"], false],
	opacity.hover,
	0,
] as unknown as number;

const selectedFillOpacity = [
	"case",
	["boolean", ["feature-state", "selected"], false],
	opacity.selectedFill,
	0,
] as unknown as number;

const selectedLineOpacity = [
	"case",
	["boolean", ["feature-state", "selected"], false],
	1,
	0,
] as unknown as number;

/** land tone and faint boundaries */
export const suburbsBaseLayers: LayerSpecification[] = [
	{
		id: suburbsFillLayerId,
		type: "fill",
		source: suburbsSourceId,
		paint: { "fill-color": theme.land },
	},
	{
		id: "suburbs-outline",
		type: "line",
		source: suburbsSourceId,
		paint: { "line-color": theme.outline, "line-width": 1 },
	},
];

/** hover and selected fills; drawn above parks so whole suburbs tint */
export const suburbsHighlightLayers: LayerSpecification[] = [
	{
		id: "suburbs-hover",
		type: "fill",
		source: suburbsSourceId,
		paint: { "fill-color": theme.hoverFill, "fill-opacity": hoverOpacity },
	},
	{
		id: "suburbs-selected",
		type: "fill",
		source: suburbsSourceId,
		paint: {
			"fill-color": theme.selectedFill,
			"fill-opacity": selectedFillOpacity,
		},
	},
];

/** the blue selection outline stays on top of street detail */
export const suburbsSelectedOutlineLayer: LayerSpecification = {
	id: "suburbs-selected-outline",
	type: "line",
	source: suburbsSourceId,
	paint: {
		"line-color": theme.accent,
		"line-width": 2,
		"line-opacity": selectedLineOpacity,
	},
};
