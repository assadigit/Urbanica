/**
 * Newcomer layers (docs/ROUND-4-NEWCOMER-PLACES.md — the Round 4 enrichment
 * over the established release tree): the curated places of
 * `public/data/newcomer.json` as one GeoJSON source, drawn as a pin with the
 * place's name. Two kinds only, every entry hand-verified with its source in
 * `config/city.json` → newcomer:
 *
 *   iranian grocer        27 verified groceries, bakeries, butchers and
 *                         sweets shops of the Persian community — the
 *                         owner's explicit priority. Saffron dot, the
 *                         owner-named shopping treatment (dot 14.6, label 15.0).
 *   government service    19 Centrelink / Medicare / Services Australia
 *                         centres from OpenStreetMap's own office data.
 *                         Deep-navy dot, the same thresholds.
 *
 * The layer ADDS to the established set without touching it: no tile kinds,
 * no shopping-index categories, no search entries change (REQUESTs in
 * docs/progress/ROUND-4-NEWCOMER-LAYER.md carry the orchestrator's options
 * for folding these kinds into the tile build and the search index). Like
 * the shopping index it loads lazily from the camera (src/map/DetailLoader),
 * so the opening view fetches nothing.
 */
import type { FeatureCollection } from "geojson";
import type {
	ExpressionSpecification,
	FilterSpecification,
	LayerSpecification,
	SourceSpecification,
} from "maplibre-gl";
import type { NewcomerIndex } from "../../core/contracts";
import { DETAIL_FONT_STACK } from "../detail";
import { theme } from "../../map/theme";

/** Source id (the shopping source's convention). */
export const newcomerSourceId = "newcomer" as const;

/** One GeoJSON source; the data arrived already validated. */
export const newcomerSource = (data: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data,
});

/** The layer's two kinds, in draw-priority order. */
export type NewcomerClass = "iranian" | "government";

/** The kind of one curated place (the index's kind field). */
export const newcomerClass = (place: { kind: string }): NewcomerClass =>
	place.kind === "iranian_grocer" ? "iranian" : "government";

/** Pin and label zoom per class — the owner-named shopping treatment (§2). */
export const NEWCOMER_ZOOMS: Record<NewcomerClass, { dot: number; label: number }> = {
	iranian: { dot: 14.6, label: 15 },
	government: { dot: 14.6, label: 15 },
};

/** The first zoom any newcomer pin draws at (the loader's threshold). */
export const NEWCOMER_LOAD_ZOOM = Math.min(
	...Object.values(NEWCOMER_ZOOMS).map((zooms) => zooms.dot),
);

/** The GeoJSON the source carries: one point per place, its class on board. */
export const toNewcomerCollection = (index: NewcomerIndex): FeatureCollection => ({
	type: "FeatureCollection",
	features: index.places.map((place) => ({
		type: "Feature",
		properties: {
			name: place.name,
			kind: place.kind,
			class: newcomerClass(place),
		},
		geometry: { type: "Point", coordinates: [place.lng, place.lat] },
	})),
});

/* ------------------------------------------------------------------ *
 * The two layers, bottom-up (the shopping pair's own order): the pin   *
 * under every place, then the name.                                   *
 * ------------------------------------------------------------------ */

/** The curated kinds, both from zoom 14.6 (few and important — never filtered by class). */
export const newcomerDotFilter = [
	">=",
	["zoom"],
	NEWCOMER_ZOOMS.iranian.dot,
] as unknown as FilterSpecification;

/** Iranian saffron, government navy. */
const pinColour = [
	"match",
	["get", "class"],
	"iranian",
	theme.detailNewcomerIranian,
	theme.detailNewcomerGovernment,
] as unknown as ExpressionSpecification;

/** The 4 px pin with the white ring — the owner-named shopping treatment. */
export const newcomerDotLayer: LayerSpecification = {
	id: "detail-newcomer-dot",
	type: "circle",
	source: newcomerSourceId,
	filter: newcomerDotFilter,
	minzoom: NEWCOMER_ZOOMS.iranian.dot,
	paint: {
		"circle-color": pinColour,
		"circle-radius": 2,
		"circle-stroke-color": "#ffffff",
		"circle-stroke-width": 1,
	},
};

export const newcomerLabelLayer: LayerSpecification = {
	id: "detail-newcomer-label",
	type: "symbol",
	source: newcomerSourceId,
	filter: [
		">=",
		["zoom"],
		NEWCOMER_ZOOMS.iranian.label,
	] as unknown as FilterSpecification,
	minzoom: NEWCOMER_ZOOMS.iranian.label,
	layout: {
		"text-field": ["get", "name"],
		"text-font": [...DETAIL_FONT_STACK],
		"text-size": 11,
		"text-anchor": "top",
		"text-offset": [0, 1.1],
	},
	paint: {
		"text-color": theme.detailNewcomerLabel,
		"text-halo-color": "#ffffff",
		"text-halo-width": 1.5,
	},
};

/** Both layers, bottom-up. */
export const newcomerLayers: LayerSpecification[] = [newcomerDotLayer, newcomerLabelLayer];
