/**
 * Parks layer: the "main parks everywhere" pass from docs/SPEC.md. Soft
 * green fills drawn above suburb land; names arrive as a DOM overlay at
 * high zoom (Labels.tsx, the Round 2 stretch item).
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { centroidOfRing, mainRing, outerRings } from "../../map/geometry";
import { theme } from "../../map/theme";

export const parksSourceId = "parks" as const;

export const parksSource = (data: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data,
});

export const parksLayers: LayerSpecification[] = [
	{
		id: "parks-fill",
		type: "fill",
		source: parksSourceId,
		paint: { "fill-color": theme.park },
	},
];

export type ParkLabel = {
	id: string;
	name: string;
	/** centroid of the largest polygon, [lng, lat] */
	anchor: [number, number];
	/** geographic bbox [minLng, minLat, maxLng, maxLat] */
	box: [number, number, number, number];
	/** the zoom from which the park is big enough on screen for its
	 *  name; parks that never reach the bar by maxZoom are dropped */
	minZoom: number;
};

/**
 * A park name shows when the park covers roughly this many pixels on
 * screen — constant at every zoom, like the suburb threshold: zooming in
 * admits small gardens, zooming out thins names naturally. Generous by
 * design (the Round 2 plan calls it "park names at high zoom"): the text
 * may overhang a little on the longest names, but a park smaller than
 * this reads as a block of green, not a named place.
 */
export const parkLabelMinSize = { width: 120, height: 80 } as const;

/** Equatorial metres per pixel at zoom 0, the Web Mercator constant. */
const METRES_PER_PIXEL_Z0 = 156543.03392;
/**
 * The latest zoom at which a park label may appear. Deliberately below the
 * camera ceiling (19, src/map/bounds.ts): parks that would only be large
 * enough to label at z17–19 stay unlabelled, so close inspection shows the
 * street names without a crowd of tiny-garden labels (the calm-labels law,
 * docs/UI-UX-LAWS.md §3).
 */
export const PARK_LABEL_MAX_ZOOM = 16;
/** Equatorial metres per degree of longitude (WGS84). */
const METRES_PER_DEGREE_LNG = 111319.49;
/** Metres per degree of latitude, close enough at Melbourne's latitude. */
const METRES_PER_DEGREE_LAT = 110574;

/**
 * Flattens B's parks (Vicmap FOI reserves, uppercase names) into
 * overlay-ready labels. The anchor is the exact centroid of the largest
 * polygon — cheap (one pass over the ring), unlike the suburbs' grid
 * search, which 2000+ parks could not afford; park shapes are compact
 * enough that the centroid sits inside. The bbox covers every polygon of
 * the feature: linear reserves along creeks are long, and the size test
 * should see their full extent.
 */
export const toParkLabels = (parks: FeatureCollection | null): ParkLabel[] => {
	if (!parks) return [];
	return parks.features.flatMap((feature, index) => {
		const name = feature.properties?.name;
		if (typeof name !== "string" || name === "") return [];
		const ring = mainRing(feature.geometry);
		if (!ring) return [];

		let minLng = Number.POSITIVE_INFINITY;
		let minLat = Number.POSITIVE_INFINITY;
		let maxLng = Number.NEGATIVE_INFINITY;
		let maxLat = Number.NEGATIVE_INFINITY;
		for (const outer of outerRings(feature.geometry)) {
			for (const [lng, lat] of outer) {
				if (lng < minLng) minLng = lng;
				if (lat < minLat) minLat = lat;
				if (lng > maxLng) maxLng = lng;
				if (lat > maxLat) maxLat = lat;
			}
		}
		const box: [number, number, number, number] = [
			minLng,
			minLat,
			maxLng,
			maxLat,
		];

		// metres on the ground; Mercator's local scale is isotropic
		// (conformal), so one metres-per-pixel covers both dimensions
		const cosLat = Math.cos((minLat * Math.PI) / 180);
		const widthM = (maxLng - minLng) * METRES_PER_DEGREE_LNG * cosLat;
		const heightM = (maxLat - minLat) * METRES_PER_DEGREE_LAT;
		const zoomFor = (metres: number, minPixels: number): number =>
			Math.log2((METRES_PER_PIXEL_Z0 * cosLat * minPixels) / metres);
		// guard degenerate slivers before the logarithm sees zero
		const minZoom =
			widthM <= 0 || heightM <= 0
				? Number.POSITIVE_INFINITY
				: Math.max(
						zoomFor(widthM, parkLabelMinSize.width),
						zoomFor(heightM, parkLabelMinSize.height),
					);
		if (!(minZoom <= PARK_LABEL_MAX_ZOOM)) return [];

		return [
			{
				id: `park-${index}`,
				name,
				anchor: centroidOfRing(ring),
				box,
				minZoom,
			},
		];
	});
};
