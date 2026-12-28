/**
 * Shared helpers for the DOM overlays (labels, controls) that sit on top
 * of the MapLibre canvas. DOM overlays instead of MapLibre symbol layers
 * keep typography under the project font stack and avoid glyph servers.
 */
import { useEffect } from "react";
import type { MapRef } from "react-map-gl/maplibre";

/**
 * Runs `update` on every map move (already throttled to the frame by the
 * map's own render loop) plus once immediately. Overlays write DOM styles
 * directly here so pans stay smooth without React re-renders.
 */
export function useOverlayUpdate(
	map: MapRef | undefined,
	update: () => void,
): void {
	useEffect(() => {
		if (!map) return;
		map.on("move", update);
		update();
		return () => {
			map.off("move", update);
		};
	}, [map, update]);
}

/**
 * The transparent header (logo + search, Agent D's .u-header) floats over
 * the map's top edge: 12 px padding + a 44 px row + 12 px padding = 68 px,
 * rounded to 70 so a name's glow does not touch the chrome either. The
 * overlays keep their text below it — a name showing through the header
 * reads as a bug ("Sunshine North" under the logo at the opening view,
 * the coordinator's review, PLAN task 2). Highlighted names (hover,
 * selection) still show anywhere, as they already do at the viewport edge.
 */
export const headerReservedTop = 70;

