/**
 * The dynamic scale bar (§3.4): a two-segment alternating bar with end
 * ticks and the label to its right, recomputed on every map move.
 *
 * The metres-per-pixel is computed honestly from the projection —
 * haversine(unproject([0,0]), unproject([100,0])) / 100 — which absorbs
 * zoom and pitch without approximations. The scale is exact at the centre
 * line of the view; that is the universal convention and nothing is said
 * about it (§9).
 *
 * Updates go through useOverlayUpdate, whose handler runs once per frame
 * on moves (the map's own render loop already throttles "move") and
 * writes the DOM directly — the same one-write-per-frame gate the readout
 * uses, and no React re-render of anything.
 */
import { useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { haversine } from "../measure/geodesy";
import { formatDistance } from "../measure/format";
import { useOverlayUpdate } from "../map/overlay";
import { chooseScaleBar } from "./scale";

/** Metres per CSS pixel at the view's centre line (§3.4). */
export const metresPerPixel = (map: {
	unproject: (point: [number, number]) => { lng: number; lat: number };
}): number => {
	const a = map.unproject([0, 0]);
	const b = map.unproject([100, 0]);
	return haversine([a.lng, a.lat], [b.lng, b.lat]) / 100;
};

export function ScaleBar() {
	const { current: map } = useMap();
	const bar = useRef<HTMLDivElement>(null);
	const label = useRef<HTMLSpanElement>(null);

	useOverlayUpdate(map, () => {
		if (!map || !bar.current || !label.current) return;
		const { metres, px } = chooseScaleBar(metresPerPixel(map));
		bar.current.style.width = `${px}px`;
		label.current.textContent = formatDistance(metres);
	});

	return (
		<div className="toolkit-scale">
			<div className="toolkit-scale-bar" ref={bar}>
				<span className="toolkit-scale-segment is-dark" />
				<span className="toolkit-scale-segment is-light" />
			</div>
			<span className="toolkit-scale-label" ref={label} />
		</div>
	);
}
