/**
 * Lazy loading of the detail set's data files (spec §7.4, feasibility
 * study §2: "the opening view loads no tiles and no line files"): the
 * tile-set metadata (detail.json) fetches from zoom 13 — one zoom before
 * the first tile is needed, so the `detail` source exists when MapLibre
 * first asks for zoom-14 tiles — and the shopping index (shopping.json,
 * with its sprite) from zoom 14.6 while the `shopping` overlay group is
 * on. The transit line files have their own watcher
 * (src/map/TransitLoader.tsx).
 *
 * The pattern is TransitLoader's: the zoom check runs on every move and
 * once per flag change, each file loads at most once per page, and a
 * failed file keeps its layers off (fail-closed, like every dataset).
 */
import type { FeatureCollection } from "geojson";
import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useOverlays } from "../core/store";
import { loadDetailTiles, loadNewcomer, loadServices, loadShopping, type DetailTiles } from "./data";
import { DETAIL_ZOOMS } from "../layers/detail";
import { NEWCOMER_LOAD_ZOOM } from "../layers/newcomer";
import { SERVICES_LOAD_ZOOM } from "../layers/services";
import { SHOPPING_LOAD_ZOOM } from "../layers/shopping";

export type DetailLoaderProps = {
	/** the tile-set metadata, once detail.json validates (null keeps every detail layer off) */
	onDetailTiles: (tiles: DetailTiles | null) => void;
	/** the shopping collection, once shopping.json validates (null keeps the shopping layers off) */
	onShopping: (shopping: FeatureCollection | null) => void;
	/** the newcomer collection, once newcomer.json validates (null keeps the newcomer layers off) */
	onNewcomer: (newcomer: FeatureCollection | null) => void;
	/** the services collection, once services.json validates (null keeps the services layers off) */
	onServices: (services: FeatureCollection | null) => void;
};

export default function DetailLoader({
	onDetailTiles,
	onShopping,
	onNewcomer,
	onServices,
}: DetailLoaderProps) {
	const { current: map } = useMap();
	const shoppingOn = useOverlays((s) => s.overlays.shopping);
	const servicesOn = useOverlays((s) => s.overlays.services);
	/** each file loads at most once per page, whatever the camera does */
	const started = useRef({ detailTiles: false, shopping: false, newcomer: false, services: false });
	/** the latest callbacks, read through refs so the map listener is stable */
	const latestTiles = useRef(onDetailTiles);
	const latestShopping = useRef(onShopping);
	const latestNewcomer = useRef(onNewcomer);
	const latestServices = useRef(onServices);
	latestTiles.current = onDetailTiles;
	latestShopping.current = onShopping;
	latestNewcomer.current = onNewcomer;
	latestServices.current = onServices;

	useEffect(() => {
		if (!map) return;
		const check = (): void => {
			const zoom = map.getZoom();
			if (!started.current.detailTiles && zoom >= DETAIL_ZOOMS.meta) {
				started.current.detailTiles = true;
				void loadDetailTiles().then((tiles) => latestTiles.current(tiles));
			}
			if (
				shoppingOn &&
				!started.current.shopping &&
				zoom >= SHOPPING_LOAD_ZOOM
			) {
				started.current.shopping = true;
				void loadShopping().then((shopping) =>
					latestShopping.current(shopping),
				);
			}
			// the newcomer layer is always on (46 curated pins, no overlay
			// switch): it loads from the camera like the shopping index, so
			// the opening view still fetches nothing
			if (!started.current.newcomer && zoom >= NEWCOMER_LOAD_ZOOM) {
				started.current.newcomer = true;
				void loadNewcomer().then((newcomer) =>
					latestNewcomer.current(newcomer),
				);
			}
			// the everyday services (Round 4, the REQUEST-1 port) load from
			// the camera while their overlay group is on, like the shopping
			// index — the opening view still fetches nothing
			if (
				servicesOn &&
				!started.current.services &&
				zoom >= SERVICES_LOAD_ZOOM
			) {
				started.current.services = true;
				void loadServices().then((services) =>
					latestServices.current(services),
				);
			}
		};
		map.on("move", check);
		check(); // a group switched on at an eligible zoom loads at once
		return () => {
			map.off("move", check);
		};
	}, [map, shoppingOn, servicesOn]);

	return null;
}
