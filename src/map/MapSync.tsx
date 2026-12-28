/**
 * Three small children of the map that need a live MapLibre instance once
 * it exists (the FeatureStateSync pattern: react-map-gl creates the Map
 * asynchronously, so MapCanvas's own effects run while the ref is null).
 *
 *  - ZoomBandSync   keeps `.map-shell[data-zoom-band]` current (CONTRACTS
 *                   §5.2) on every move and on resize;
 *  - RefineOpening  applies the precise metropolitan fit once the derived
 *                   boundary arrives, as an instant correction, and only if
 *                   the user has not touched the camera (no visible jump);
 *  - FlyToEvents    listens for `urbanica:fly-to-lga` / `urbanica:fly-to-centre`
 *                   (CONTRACTS §6) and fits the view; reduced motion honoured.
 */
import type { FeatureCollection } from "geojson";
import { useEffect } from "react";
import { useMap } from "react-map-gl/maplibre";
import { currentView, moveCamera } from "./cameraMove";
import { sameCamera, type Camera } from "./bounds";
import { bindFlyToEvents } from "./flyTo";
import { isPhone } from "./motion";
import { zoomBand } from "./zoomBands";

/** Long/lat camera shape react-map-gl hands around. */
export type OpeningView = { longitude: number; latitude: number; zoom: number };

export function ZoomBandSync() {
	const { current: map } = useMap();
	useEffect(() => {
		if (!map) return;
		const apply = () => {
			const shell = map.getContainer().closest(".map-shell");
			shell?.setAttribute("data-zoom-band", zoomBand(map.getZoom()));
		};
		map.on("move", apply);
		map.on("resize", apply);
		apply();
		return () => {
			map.off("move", apply);
			map.off("resize", apply);
		};
	}, [map]);
	return null;
}

export function RefineOpening({
	initial,
	target,
}: {
	initial: OpeningView;
	/** the precise fit once the metro boundary has arrived; null keeps the opening */
	target: Camera | null;
}) {
	const { current: map } = useMap();
	useEffect(() => {
		if (!map || !target) return;
		const center = map.getCenter();
		const current: Camera = {
			center: [center.lng, center.lat],
			zoom: map.getZoom(),
		};
		const untouched = sameCamera(current, {
			center: [initial.longitude, initial.latitude],
			zoom: initial.zoom,
		});
		// never override a camera the user (or a selection) has already moved
		if (!untouched || sameCamera(current, target)) return;
		map.jumpTo(target);
	}, [map, initial, target]);
	return null;
}

export function FlyToEvents({
	lgas,
	strategicCentres,
}: {
	lgas: FeatureCollection | null;
	strategicCentres: FeatureCollection | null;
}) {
	const { current: map } = useMap();
	useEffect(() => {
		if (!map) return;
		return bindFlyToEvents({
			lgas,
			strategicCentres,
			view: () => currentView(map),
			phone: () => isPhone(),
			move: (camera) => moveCamera(map, camera),
			target: window,
		});
	}, [map, lgas, strategicCentres]);
	return null;
}
