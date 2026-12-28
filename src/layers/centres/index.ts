/**
 * Strategic centres (spec §7.8, §8.6B, CONTRACTS §4.2): point markers for
 * the designated Metropolitan Activity Centres — strategic anchors, never
 * boundaries. Rendered as DOM overlays (Markers.tsx) so each has a 44 px
 * tap target and data attributes; names in Labels.tsx. Future centres are
 * styled distinctly from existing ones via `data-status`.
 */
import type { FeatureCollection } from "geojson";
import type { StrategicCentreProps } from "../../core/contracts";

export type CentrePoint = {
	id: string;
	name: string;
	status: StrategicCentreProps["status"];
	placeType: StrategicCentreProps["placeType"];
	lng: number;
	lat: number;
	/** file order — deterministic tie-break for label priority */
	order: number;
};

/** Flattens the centre points; skips anything without a valid position. */
export const toCentrePoints = (
	centres: FeatureCollection | null,
): CentrePoint[] => {
	if (!centres) return [];
	return centres.features.flatMap((feature, index) => {
		const p = (feature.properties ?? {}) as Partial<StrategicCentreProps>;
		if (feature.geometry?.type !== "Point") return [];
		const [lng, lat] = feature.geometry.coordinates;
		if (typeof lng !== "number" || typeof lat !== "number") return [];
		if (
			typeof p.centreId !== "string" ||
			typeof p.name !== "string" ||
			(p.status !== "existing" && p.status !== "future") ||
			(p.placeType !== "central_city" &&
				p.placeType !== "metropolitan_activity_centre")
		)
			return [];
		return [
			{
				id: p.centreId,
				name: p.name,
				status: p.status,
				placeType: p.placeType,
				lng,
				lat,
				order: index,
			},
		];
	});
};

/** Existing centres are placed before future ones (labels, markers order). */
export const centrePriority = (centre: CentrePoint): number =>
	(centre.status === "existing" ? 0 : 1) * 1000 + centre.order;

/**
 * Zoom the view settles at when flying to a centre. CONTRACTS §6 says
 * "zoom ≈ 13"; the orchestrator set it to 12 for this round because several
 * centre points are locality anchors with ±1.5–3 km uncertainty (Box Hill,
 * Broadmeadows, Dandenong, Cobblebank, Melbourne central city).
 */
export const CENTRE_FLY_ZOOM = 12;
