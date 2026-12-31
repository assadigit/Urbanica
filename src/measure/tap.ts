/**
 * Tap detection for the pointer tools (measure + GIS toolkit).
 *
 * Why not MapLibre's `click`? MapLibre only fires `click` when the
 * pointer moved less than its clickTolerance — 3 px by default, captured
 * by its handlers at construction, so it cannot be widened while a tool
 * is active. A real finger tap or trackpad click routinely drifts
 * 5–10 px, so those taps were silently treated as the start of a pan
 * and no point was added (the elevation-profile bug report: "tap the
 * map, no points added, 'No points yet' persists"). Reproduced locally:
 * a click drifting ≥5 px added nothing; a clean click worked.
 *
 * So the tools listen to the canvas's own pointer events instead: a
 * single pointer that goes down and up within TAP_MAX_DRIFT_PX is a
 * tap, however long it was held — a held press released in place is
 * still a tap intent while a tool is active, and a duration cutoff
 * only adds a way for a slow device to drop the tap. A longer drift
 * is a pan and a second pointer is a pinch; neither adds a point.
 *
 * The listeners sit on the canvas's parent (MapLibre's canvas
 * container), not the canvas itself, so a press MapLibre captures to
 * that container while dragging still reaches them. A press only counts
 * when it starts on the canvas itself, so taps on the toolbars, cards,
 * legend or sidebar (DOM above the canvas) never start one, while the
 * name overlays and the centre/landmark markers are pointer-events:none
 * while a tool is active (measure.css `.is-measuring`), so taps on them
 * land on the canvas as before.
 */
import type { LngLat } from "../map/geometry";
import type { ScreenPoint } from "./layout";

/** Furthest a pointer may drift and still count as a tap (px). */
export const TAP_MAX_DRIFT_PX = 12;
export type TapMap = {
	getCanvas: () => HTMLElement;
	unproject: (point: [number, number]) => { lng: number; lat: number };
};

/**
 * Call `onTap(point, lngLat)` for every tap on the map canvas.
 * Returns the detach function.
 */
export function attachMapTap(
	map: TapMap,
	onTap: (point: ScreenPoint, lngLat: LngLat) => void,
): () => void {
	const canvas = map.getCanvas();
	// MapLibre captures a drifting press to this container (see above)
	const host = canvas.parentElement ?? canvas;
	/** pointers currently down on the canvas */
	const down = new Set<number>();
	/** the single-pointer press being tracked, if any */
	let start: { id: number; x: number; y: number } | null = null;
	/** a second pointer joined: this gesture is a pinch, never a tap */
	let tainted = false;

	const reset = (): void => {
		start = null;
		tainted = false;
	};

	const onDown = (event: PointerEvent): void => {
		// only a press that starts on the canvas itself can become a tap
		if (event.target !== canvas) return;
		// only the primary button taps; right/middle clicks are the map's
		if (event.pointerType === "mouse" && event.button !== 0) return;
		down.add(event.pointerId);
		if (down.size > 1) {
			tainted = true;
			start = null;
			return;
		}
		start = { id: event.pointerId, x: event.clientX, y: event.clientY };
	};

	const onUp = (event: PointerEvent): void => {
		const wasDown = down.delete(event.pointerId);
		if (!wasDown) return;
		if (down.size > 0) return; // other pointers still down: not a tap
		const press = start;
		const wasTainted = tainted;
		reset();
		if (!press || wasTainted || press.id !== event.pointerId) return;
		const drift = Math.hypot(
			event.clientX - press.x,
			event.clientY - press.y,
		);
		if (drift > TAP_MAX_DRIFT_PX) return; // a pan, not a tap
		const rect = canvas.getBoundingClientRect();
		const point = {
			x: event.clientX - rect.left,
			y: event.clientY - rect.top,
		};
		const { lng, lat } = map.unproject([point.x, point.y]);
		onTap(point, [lng, lat]);
	};

	const onCancel = (event: PointerEvent): void => {
		down.delete(event.pointerId);
		if (down.size === 0) reset();
	};

	host.addEventListener("pointerdown", onDown);
	host.addEventListener("pointerup", onUp);
	host.addEventListener("pointercancel", onCancel);
	return () => {
		host.removeEventListener("pointerdown", onDown);
		host.removeEventListener("pointerup", onUp);
		host.removeEventListener("pointercancel", onCancel);
	};
}
