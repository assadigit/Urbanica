/**
 * The live coordinate readout (§3.3): the position under the cursor on
 * desktop, the map centre on phones and whenever the pointer leaves the
 * map. Two formats behind a two-button segmented control — decimal degrees
 * and MGA94 (src/toolkit/mg94.ts).
 *
 * The label updates through a requestAnimationFrame gate: at most one DOM
 * write per frame and no React re-render on pointer moves (§3.3 — the
 * label passes must not re-run). React renders only when the format
 * changes, which is rare.
 */
import { useCallback, useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import type { LngLat } from "../map/geometry";
import { formatMga94, toMga94 } from "./mg94";
import { useToolkit } from "./store";
import { tk } from "./strings";

/** `37.8183°S 144.9671°E` — 4 decimals (≈11 m), §3.3. */
export function formatDd(lng: number, lat: number): string {
	const latDir = lat < 0 ? "S" : "N";
	const lngDir = lng < 0 ? "W" : "E";
	return `${Math.abs(lat).toFixed(4)}°${latDir} ${Math.abs(lng).toFixed(4)}°${lngDir}`;
}

/** The readout line for a position in the given format. */
export function formatPosition(lngLat: LngLat, format: "dd" | "mga"): string {
	return format === "mga"
		? formatMga94(toMga94(lngLat[0], lngLat[1]))
		: formatDd(lngLat[0], lngLat[1]);
}

const coarsePointer = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(pointer: coarse)").matches;

export function CoordinateReadout() {
	const { current: map } = useMap();
	const format = useToolkit((s) => s.coordinateFormat);
	const setFormat = useToolkit((s) => s.setFormat);
	const label = useRef<HTMLSpanElement>(null);
	/** the position under the cursor, or null when it is off the map */
	const latest = useRef<LngLat | null>(null);
	/** the pending rAF handle, 0 when none */
	const frame = useRef(0);

	/** One DOM write: the label's text for the current position and format. */
	const write = useCallback(() => {
		frame.current = 0;
		const span = label.current;
		if (!span) return;
		let lngLat: LngLat | null = latest.current;
		if (!lngLat && map) {
			const centre = map.getCenter();
			lngLat = [centre.lng, centre.lat];
		}
		span.textContent = lngLat ? formatPosition(lngLat, format) : "";
	}, [format, map]);

	/** Coalesce every event into one write on the next frame (§3.3's gate). */
	const schedule = useCallback(() => {
		if (frame.current) return;
		frame.current = window.requestAnimationFrame(write);
	}, [write]);

	// a format change is rare: rewrite immediately, not on the next frame
	useEffect(() => {
		write();
	}, [write]);

	useEffect(() => {
		if (!map) return;
		// evaluated once per effect so add and remove always match
		const coarse = coarsePointer();
		const onMouseMove = (event: {
			lngLat?: { lng: number; lat: number };
		}): void => {
			const ll = event.lngLat;
			if (!ll) return;
			latest.current = [ll.lng, ll.lat];
			schedule();
		};
		const onOut = (): void => {
			// the pointer left the map: the readout falls back to the centre
			latest.current = null;
			schedule();
		};
		const onMove = (): void => {
			// the camera moved: the centre (phones) and the position under a
			// resting cursor both change
			schedule();
		};
		// phones (coarse pointer) always read the centre — a tap must not
		// pin the readout to the tap point (§3.3)
		if (!coarse) {
			map.on("mousemove", onMouseMove);
			map.on("mouseout", onOut);
		}
		map.on("move", onMove);
		schedule();
		return () => {
			if (!coarse) {
				map.off("mousemove", onMouseMove);
				map.off("mouseout", onOut);
			}
			map.off("move", onMove);
			if (frame.current) {
				window.cancelAnimationFrame(frame.current);
				frame.current = 0;
			}
		};
	}, [map, schedule]);

	return (
		<div className="toolkit-readout-block">
			<span className="toolkit-readout" ref={label} />
			<div className="toolkit-format">
				<button
					type="button"
					className="toolkit-format-button"
					aria-pressed={format === "dd"}
					title={tk("tk.formatDd")}
					onClick={() => setFormat("dd")}
				>
					DD
				</button>
				<button
					type="button"
					className="toolkit-format-button"
					aria-pressed={format === "mga"}
					title={tk("tk.mgaTitle")}
					onClick={() => setFormat("mga")}
				>
					MGA94
				</button>
			</div>
		</div>
	);
}
