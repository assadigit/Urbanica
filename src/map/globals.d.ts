/**
 * The browser gates' test hook (orchestrator/CONTRACTS-DETAIL.md §6.1): the
 * MapLibre instance once the map has loaded. Nothing in the app reads it.
 */
import type { Map as MapLibreMap } from "maplibre-gl";
declare global {
	interface Window {
		__urbanicaMap?: MapLibreMap;
	}
}
