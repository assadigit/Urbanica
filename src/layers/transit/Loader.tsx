/**
 * Lazy transit loading (CONTRACTS-DETAIL §10): watches the camera and the
 * legend switch, and fetches each mode's line file the first time the zoom
 * reaches `TRANSIT_MIN_ZOOM` (buses only while the switch is on). Each mode
 * is requested once per page; a missing file is not retried on every move.
 */
import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import type { FeatureCollection } from "geojson";
import type { TransitMode } from "../../core/contracts";
import { useTransit } from "../../core/store";
import { loadTransitLines, transitDue } from "../../map/data";

export default function TransitLoader({ onLoaded }: { onLoaded: (mode: TransitMode, lines: FeatureCollection | null) => void }) {
	const { current: map } = useMap();
	const busRoutes = useTransit((s) => s.busRoutes);
	const requested = useRef(new Set<TransitMode>());
	useEffect(() => {
		if (!map) return;
		const check = () => {
			for (const mode of transitDue(map.getZoom(), busRoutes, requested.current)) {
				requested.current.add(mode);
				loadTransitLines(mode).then((lines) => onLoaded(mode, lines));
			}
		};
		map.on("move", check);
		map.on("moveend", check);
		check();
		return () => { map.off("move", check); map.off("moveend", check); };
	}, [map, busRoutes, onLoaded]);
	return null;
}
