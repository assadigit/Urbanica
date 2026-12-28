/**
 * Regional context layer (spec §7.1, CONTRACTS §5.1): the adjoining
 * non-metro councils, drawn subdued beneath everything active. Non-interactive
 * — a regional polygon can never be hovered or selected as a locality. The
 * white fade that dissolves this layer toward the canvas edges is a sibling
 * here (`regional-fade`, src/map/fadeImage.ts) so the two stay in step.
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { fadeImageMemo, type FadeImage } from "../../map/fadeImage";
import { theme } from "../../map/theme";

export const regionalSourceId = "regional-context" as const;
export const regionalFadeSourceId = "regional-fade" as const;
export const regionalFadeLayerId = "regional-fade" as const;

export const regionalSource = (
	data: FeatureCollection,
): SourceSpecification => ({
	type: "geojson",
	data,
});

/** Subdued land and a faint edge; both are whitened by the fade above. */
export const regionalLayers: LayerSpecification[] = [
	{
		id: "regional-context-fill",
		type: "fill",
		source: regionalSourceId,
		paint: { "fill-color": theme.regionalLand },
	},
	{
		id: "regional-context-outline",
		type: "line",
		source: regionalSourceId,
		paint: {
			"line-color": theme.regionalOutline,
			"line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.75, 11, 1.25],
		},
	},
];

/**
 * The fade as a georeferenced image source generated from the metro
 * geometry (CONTRACTS §5.5's suggested technique). Null without a canvas
 * (tests) — the regional layer then simply shows unfaded.
 */
export const regionalFadeSource = (
	metro: FeatureCollection,
	regional: FeatureCollection | null,
): (SourceSpecification & { type: "image" }) | null => {
	const image: FadeImage | null = fadeImageMemo(metro, regional);
	if (!image) return null;
	return {
		type: "image",
		url: image.url,
		coordinates: image.coordinates,
	};
};

/** Draws the fade directly above the regional context and below lgas-fill. */
export const regionalFadeLayer: LayerSpecification = {
	id: regionalFadeLayerId,
	type: "raster",
	source: regionalFadeSourceId,
	paint: {
		// a regenerated image (regional context arriving) swaps at once
		"raster-fade-duration": 0,
		"raster-resampling": "linear",
	},
};
