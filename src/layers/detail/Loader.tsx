/**
 * Lazy loading of the map-detail round's network sources
 * (orchestrator/CONTRACTS-DETAIL.md §9): watches the camera and the overlay
 * flags, and fetches each source the first time the camera is within the
 * tolerance of the zoom that draws it —
 *
 *  - the train lines from zoom 11, the tram lines from 12.5, the bus lines
 *    from 14.5, and only while their overlay groups are on;
 *  - the shopping index from zoom 14.6 (the first shopping dot), probing the
 *    sprite first so the index's features resolve their logo keys against
 *    the icons that exist, and so the style only declares a sprite that is
 *    really there (a sprite-less 404 would log an error event).
 *
 * Each source is requested once per page; a missing file is not retried on
 * every move. The loaded data flows up to MapView, which rebuilds the style
 * — the layers appear through react-map-gl's diffed setStyle.
 */
import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import type { FeatureCollection } from "geojson";
import { useOverlays } from "../../core/store";
import {
	loadShopping,
	loadShoppingSprite,
	loadTransitMode,
	shoppingDue,
	transitDue,
	type ShoppingData,
	type TransitMode,
} from "../../map/data";

export type DetailSourcesProps = {
	/** one mode's line file has landed (or failed — null) */
	onTransit: (mode: TransitMode, lines: FeatureCollection | null) => void;
	/** the shopping source has landed (or failed — null) */
	onShopping: (shopping: ShoppingData | null) => void;
};

export default function DetailSourcesLoader({
	onTransit,
	onShopping,
}: DetailSourcesProps) {
	const { current: map } = useMap();
	const overlays = useOverlays((s) => s.overlays);
	const transitRequested = useRef(new Set<TransitMode>());
	const shoppingRequested = useRef(false);

	useEffect(() => {
		if (!map) return;
		const check = (): void => {
			const zoom = map.getZoom();
			for (const mode of transitDue(zoom, overlays, transitRequested.current)) {
				transitRequested.current.add(mode);
				loadTransitMode(mode).then((lines) => onTransit(mode, lines));
			}
			if (shoppingDue(zoom, overlays, shoppingRequested.current)) {
				shoppingRequested.current = true;
				loadShoppingSprite()
					.then((sprite) => loadShopping(sprite))
					.then(onShopping);
			}
		};
		map.on("move", check);
		map.on("moveend", check);
		check();
		return () => {
			map.off("move", check);
			map.off("moveend", check);
		};
	}, [map, overlays, onTransit, onShopping]);

	return null;
}
