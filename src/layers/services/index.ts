/**
 * Everyday-services layers (Round 4, the REQUEST-1 port — owner ruling,
 * 31 December 2026): the places of `public/data/services.json` as one
 * GeoJSON source, drawn as a named dot per kind. Services are looked up,
 * not browsed, so they draw later than the shops and never as pins:
 *
 *   medical centre   clinics and doctors              dot 15.0  label 15.6
 *   bank             banks                            dot 15.0  label 15.6
 *   community centre community and social centres     dot 15.0  label 15.6
 *   budget gym       Anytime, Jetts, Snap, F45, …     dot 15.0  label 15.6
 *   aquatic centre   swimming pools and leisure       dot 15.0  label 15.6
 *                     centres (sports_centre, swimming)
 *
 * The curated government service sites (Centrelink, Medicare, Services
 * Australia) are NOT here: they live in the newcomer layer
 * (public/data/newcomer.json), which keeps drawing them — the services index
 * is the pipeline-derived set only, so nothing draws twice. Like the shopping
 * index it loads lazily from the camera while its overlay group is on
 * (src/map/DetailLoader), so the opening view fetches nothing.
 *
 * The label says "medical centre", never "bulk billing": the tiles cannot
 * carry a bulk-billing status, and a wrong promise is worse than none
 * (round doc §5).
 */
import type { FeatureCollection } from "geojson";
import type {
	ExpressionSpecification,
	FilterSpecification,
	LayerSpecification,
	SourceSpecification,
} from "maplibre-gl";
import type { ServicesIndex } from "../../core/contracts";
import { DETAIL_FONT_STACK } from "../detail";
import { theme } from "../../map/theme";

/** Source id (the shopping source's convention). */
export const servicesSourceId = "services" as const;

/** One GeoJSON source; the data arrived already validated. */
export const servicesSource = (data: FeatureCollection): SourceSpecification => ({
	type: "geojson",
	data,
});

/** The service kinds, in draw-priority order (the index's kind field). */
export type ServiceClass =
	| "medicalCentre"
	| "bank"
	| "communityCentre"
	| "budgetGym"
	| "aquaticCentre";

/** The class of one service place (the index's kind field). */
export const serviceClass = (place: { kind: string }): ServiceClass =>
	place.kind === "bank"
		? "bank"
		: place.kind === "community_centre"
			? "communityCentre"
			: place.kind === "budget_gym"
				? "budgetGym"
				: place.kind === "aquatic_centre"
					? "aquaticCentre"
					: "medicalCentre";

/** Dot and label zoom per class — the fruit-veg pattern (contract §2/§5). */
export const SERVICES_ZOOMS: Record<ServiceClass, { dot: number; label: number }> = {
	medicalCentre: { dot: 15, label: 15.6 },
	bank: { dot: 15, label: 15.6 },
	communityCentre: { dot: 15, label: 15.6 },
	budgetGym: { dot: 15, label: 15.6 },
	aquaticCentre: { dot: 15, label: 15.6 },
};

/** The first zoom any service dot draws at (the loader's threshold). */
export const SERVICES_LOAD_ZOOM = Math.min(
	...Object.values(SERVICES_ZOOMS).map((zooms) => zooms.dot),
);

/** The GeoJSON the source carries: one point per place, its class on board. */
export const toServicesCollection = (index: ServicesIndex): FeatureCollection => ({
	type: "FeatureCollection",
	features: index.places.map((place) => ({
		type: "Feature",
		properties: {
			name: place.name,
			kind: place.kind,
			class: serviceClass(place),
		},
		geometry: { type: "Point", coordinates: [place.lng, place.lat] },
	})),
});

/* ------------------------------------------------------------------ *
 * The two layers (bottom-up): the kind dot under every place, then    *
 * the name.                                                            *
 * ------------------------------------------------------------------ */

/** Services draw from zoom 15 — every class at the same threshold. */
export const servicesDotFilter = [
	">=",
	["zoom"],
	SERVICES_ZOOMS.medicalCentre.dot,
] as unknown as FilterSpecification;

/** One tone per kind (round doc §7.1 colours). */
const dotColour = [
	"match",
	["get", "class"],
	"medicalCentre",
	theme.detailServiceMedical,
	"bank",
	theme.detailServiceBank,
	"communityCentre",
	theme.detailServiceCommunity,
	"budgetGym",
	theme.detailServiceGym,
	theme.detailServiceAquatic,
] as unknown as ExpressionSpecification;

export const servicesDotLayer: LayerSpecification = {
	id: "detail-services-dot",
	type: "circle",
	source: servicesSourceId,
	filter: servicesDotFilter,
	minzoom: SERVICES_ZOOMS.medicalCentre.dot,
	paint: {
		"circle-color": dotColour,
		"circle-radius": 2,
		"circle-stroke-color": "#ffffff",
		"circle-stroke-width": 0.75,
	},
};

export const servicesLabelLayer: LayerSpecification = {
	id: "detail-services-label",
	type: "symbol",
	source: servicesSourceId,
	filter: [
		">=",
		["zoom"],
		SERVICES_ZOOMS.medicalCentre.label,
	] as unknown as FilterSpecification,
	minzoom: SERVICES_ZOOMS.medicalCentre.label,
	layout: {
		"text-field": ["get", "name"],
		"text-font": [...DETAIL_FONT_STACK],
		"text-size": 10.5,
		"text-anchor": "top",
		"text-offset": [0, 0.9],
	},
	paint: {
		"text-color": theme.detailServiceLabel,
		"text-halo-color": "#ffffff",
		"text-halo-width": 1.5,
	},
};

/** Both layers, bottom-up. */
export const servicesLayers: LayerSpecification[] = [
	servicesDotLayer,
	servicesLabelLayer,
];
