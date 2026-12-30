/**
 * Lazy loading of the transit line files (orchestrator/CONTRACTS-DETAIL.md
 * §9): nothing is fetched until the camera reaches the network's zoom —
 * train 11, tram 12.5, bus 14.5 (src/layers/transit TRANSIT_ZOOMS) — AND
 * the network's overlay group is on (train/tram: `transit`; bus: the `bus`
 * sub-toggle AND its `transit` parent — a sub-toggle draws only while both
 * flags are on, so a parent group that is off never fetches the 1 MB bus
 * file, REQUEST C-5). The opening view therefore downloads no line bytes at all
 * (spec §2), and a phone with bus routes off never fetches the 1 MB bus
 * file.
 *
 * The zoom check runs on every move (throttled to the frame by MapLibre's
 * own render loop) and once per flag change, so a group switched on at an
 * already-eligible zoom loads immediately. Each network loads at most once
 * per page: a failed file keeps its layers off (fail-closed, like every
 * dataset), a successful one is cached by the shared core loader.
 */
import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useOverlays } from "../core/store";
import { loadTransitBus, loadTransitTrain, loadTransitTram, type TransitData } from "./data";
import { TRANSIT_ZOOMS } from "../layers/transit";

export type TransitLoaderProps = {
	/** merges the networks that have arrived into the map's data */
	onLoad: (loaded: Partial<TransitData>) => void;
};

export default function TransitLoader({ onLoad }: TransitLoaderProps) {
	const { current: map } = useMap();
	const transitOn = useOverlays((s) => s.overlays.transit);
	const busOn = useOverlays((s) => s.overlays.bus);
	/** each network loads at most once per page, whatever the camera does */
	const started = useRef({ train: false, tram: false, bus: false });
	/** the latest onLoad, read through a ref so the map listener is stable */
	const latest = useRef(onLoad);
	latest.current = onLoad;

	useEffect(() => {
		if (!map) return;
		const check = (): void => {
			const zoom = map.getZoom();
			if (
				transitOn &&
				!started.current.train &&
				zoom >= TRANSIT_ZOOMS.train
			) {
				started.current.train = true;
				void loadTransitTrain().then((train) => latest.current({ train }));
			}
			if (transitOn && !started.current.tram && zoom >= TRANSIT_ZOOMS.tram) {
				started.current.tram = true;
				void loadTransitTram().then((tram) => latest.current({ tram }));
			}
			if (
				transitOn &&
				busOn &&
				!started.current.bus &&
				zoom >= TRANSIT_ZOOMS.bus
			) {
				started.current.bus = true;
				void loadTransitBus().then((bus) => latest.current({ bus }));
			}
		};
		map.on("move", check);
		check(); // a group switched on at an eligible zoom loads at once
		return () => {
			map.off("move", check);
		};
	}, [map, transitOn, busOn]);

	return null;
}
