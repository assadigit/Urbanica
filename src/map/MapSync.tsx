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
 *  - MinZoomSync    keeps the zoom floor half a level below the metropolitan
 *                   fit (spec §3.1), recomputed on resize and when the
 *                   boundary replaces the opening fallback;
 *  - FlyToEvents    listens for `urbanica:fly-to-lga` / `urbanica:fly-to-centre`
 *                   (CONTRACTS §6) and fits the view; reduced motion honoured.
 */
import type { FeatureCollection } from "geojson";
import { useEffect } from "react";
import { useMap } from "react-map-gl/maplibre";
import { currentView, moveCamera } from "./cameraMove";
import { useCouncilSelection } from "./councilSelection";
import {
	metroMinZoom,
	metroOpeningCamera,
	sameCamera,
	type Camera,
} from "./bounds";
import { bindFlyToEvents } from "./flyTo";
import { isPhone } from "./motion";
import { zoomBand } from "./zoomBands";

/** Long/lat camera shape react-map-gl hands around. */
export type OpeningView = { longitude: number; latitude: number; zoom: number };

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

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

/**
 * The zoom floor follows the metropolitan fit (spec §3.1): half a level
 * below the camera the overview opens on, never under MIN_ZOOM. It is
 * recomputed when the canvas resizes (MapLibre's own ResizeObserver fires
 * `resize`) and when the boundary replaces the suburb fallback, so a
 * phone never loses the full extent and a desktop cannot shrink it to a
 * speck. Only `resize` and the props trigger a recalculation — never
 * `move`, because setMinZoom itself fires move events (a loop). If the
 * floor rises above the current zoom (a window that just got smaller),
 * MapLibre clamps the camera up by exactly that much and no more.
 */
export function MinZoomSync({
	metro,
	suburbs,
}: {
	/** the derived boundary (metro-boundary.geojson), or null until it loads */
	metro: FeatureCollection | null;
	/** the localities — the opening camera's fallback extent */
	suburbs: FeatureCollection | null;
}) {
	const { current: map } = useMap();
	useEffect(() => {
		if (!map || (!metro && !suburbs)) return;
		const apply = () => {
			const canvas = map.getCanvas();
			const camera = metroOpeningCamera(
				metro,
				suburbs ?? EMPTY,
				{ width: canvas.clientWidth, height: canvas.clientHeight },
				isPhone(),
			);
			if (!camera) return;
			const floor = metroMinZoom(camera.zoom);
			// setMinZoom is on the MapLibre instance, not the react-map-gl ref;
			// a repeated value would re-fire move events for nothing
			if (Math.abs(map.getMinZoom() - floor) > 1e-3) map.getMap().setMinZoom(floor);
		};
		apply();
		map.on("resize", apply);
		return () => {
			map.off("resize", apply);
		};
	}, [map, metro, suburbs]);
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
		const selection = useCouncilSelection.getState();
		return bindFlyToEvents({
			lgas,
			strategicCentres,
			view: () => currentView(map),
			phone: () => isPhone(),
			move: (camera) => moveCamera(map, camera),
			target: window,
			// a council pick highlights that council; a centre pick clears it
			// (spec §4.1: the highlight follows the latest explicit choice)
			onResolved: (target) => {
				if (target.type === "lga") selection.select(target.lgaId);
				else selection.clear();
			},
		});
	}, [map, lgas, strategicCentres]);
	return null;
}
