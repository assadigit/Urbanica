/**
 * Council-selection focus (the council index / finder): when the store's
 * selectedLgaId changes to a council, the map flies to frame that
 * council's complete outline in the interface-free area — the panel and
 * header are kept clear, a small context margin keeps the neighbouring
 * councils readable, and the whole boundary is always in view (never a
 * crop for a closer zoom). When the selection clears (Escape — the
 * interface's clear action), the map returns to the metropolitan
 * overview.
 *
 * The move runs ONLY on selection changes: a manual pan or zoom never
 * re-triggers it, and a second flight supersedes an in-flight one (the
 * same MapLibre camera every move here uses). A council chosen before
 * the lgas source has streamed in is framed the moment the data lands.
 */
import type { FeatureCollection } from "geojson";
import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useCouncilSelection } from "../core/store";
import { fitBoundsCamera, metroOpeningCamera, type Corners } from "./bounds";
import { currentView, moveCamera } from "./cameraMove";
import { lgaCorners, LGA_FLY_MAX_ZOOM } from "./flyTo";
import { isPhone } from "./motion";
import { councilSelectionPadding } from "./selection";

/** The council-selection flight: restrained, ~600 ms, no overshoot. */
const FLIGHT_MS = 600;

const viewportOf = (map: NonNullable<ReturnType<typeof useMap>["map"]>) => ({
	width: map.getCanvas().clientWidth,
	height: map.getCanvas().clientHeight,
});

export default function CouncilSelection({
	lgas,
	metro,
	suburbs,
}: {
	lgas: FeatureCollection | null;
	metro: FeatureCollection | null;
	suburbs: FeatureCollection;
}) {
	const { current: map } = useMap();
	const selectedLgaId = useCouncilSelection((s) => s.selectedLgaId);
	/** the selection whose focus has been applied (null once cleared) */
	const framed = useRef<string | null>(null);

	useEffect(() => {
		if (!map) return;
		if (selectedLgaId) {
			const corners: Corners | null = lgaCorners(lgas, selectedLgaId);
			if (!corners) return; // data not in yet; its arrival re-runs this
			const camera = fitBoundsCamera(
				corners,
				currentView(map),
				councilSelectionPadding(isPhone()),
				LGA_FLY_MAX_ZOOM,
			);
			moveCamera(map, camera, { duration: FLIGHT_MS });
			framed.current = selectedLgaId;
			return;
		}
		// cleared (Escape): restore the metropolitan overview once, never
		// re-running for a store that is already empty
		if (framed.current) {
			framed.current = null;
			const camera = metroOpeningCamera(
				metro,
				suburbs,
				viewportOf(map),
				isPhone(),
			);
			if (camera) moveCamera(map, camera, { duration: FLIGHT_MS });
		}
	}, [map, selectedLgaId, lgas, metro, suburbs]);

	return null;
}
