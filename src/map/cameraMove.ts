/**
 * Camera moves for the map's own overlays and events, honouring
 * prefers-reduced-motion (a jump instead of a flight).
 */
import type { Camera } from "./bounds";
import { prefersReducedMotion } from "./motion";
import type { CameraView } from "./selection";

/** The subset of MapLibre's camera the map overlays use. */
export type CameraMover = {
	jumpTo: (camera: Camera) => unknown;
	flyTo: (camera: Camera & { duration?: number }) => unknown;
};

/** Moves to a camera: at once under reduced motion, otherwise a flight. */
export function moveCamera(
	map: CameraMover,
	camera: Camera,
	flight: { duration?: number } = {},
): void {
	if (prefersReducedMotion()) map.jumpTo(camera);
	else map.flyTo({ ...camera, ...flight });
}

/** The live camera and canvas size, for the pure camera functions. */
export function currentView(map: {
	getCenter: () => { lng: number; lat: number };
	getZoom: () => number;
	getCanvas: () => { clientWidth: number; clientHeight: number };
}): CameraView {
	const center = map.getCenter();
	const canvas = map.getCanvas();
	return {
		center: [center.lng, center.lat],
		zoom: map.getZoom(),
		width: canvas.clientWidth,
		height: canvas.clientHeight,
	};
}
