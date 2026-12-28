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
