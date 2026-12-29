/**
 * Lazy loading of the shopping source (orchestrator/CONTRACTS-DETAIL.md §2,
 * §9): nothing is fetched until the camera is within half a zoom of the
 * first shopping dot (14.6) AND the shopping overlay is on. The sprite is
 * probed first (loadShoppingSprite) so the index's features resolve their
 * logo keys against the icons that exist, and so the style only declares a
 * sprite that is really there (a sprite-less 404 would log an error event).
 *
 * Mounted inside the Map (like TransitLoader) so it receives the map through
 * useMap — a stable listener from the first moment the map exists. The load
 * happens at most once per page; a missing file keeps the group's layers off
 * (fail-closed, like every dataset).
 */
import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useOverlays } from "../core/store";
import { loadShopping, loadShoppingSprite } from "./data";

/** The zoom of the first shopping dot (CONTRACTS-DETAIL §2's owner row). */
export const SHOPPING_ZOOM = 14.6;
/** How far below it the load may start, so the pins are in place when they draw. */
const LOAD_TOLERANCE = 0.5;

export type ShoppingLoaderProps = {
	/** the loaded source flows up: MapView rebuilds the style with it */
	onLoad: (shopping: Awaited<ReturnType<typeof loadShopping>>) => void;
};

export default function ShoppingLoader({ onLoad }: ShoppingLoaderProps) {
	const { current: map } = useMap();
	const shoppingOn = useOverlays((s) => s.overlays.shopping);
	/** the latest onLoad, read through a ref so the map listener is stable */
	const latest = useRef(onLoad);
	latest.current = onLoad;

	useEffect(() => {
		if (!map) return;
		const check = (): void => {
			if (map.getZoom() < SHOPPING_ZOOM - LOAD_TOLERANCE) return;
			void loadShoppingSprite()
				.then((sprite) => loadShopping(sprite))
				.then((loaded) => latest.current(loaded));
		};
		if (shoppingOn) check();
		map.on("move", check);
		return () => {
			map.off("move", check);
		};
	}, [map, shoppingOn]);

	return null;
}
