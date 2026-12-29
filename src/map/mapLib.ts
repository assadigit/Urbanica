/**
 * Compatibility shim: react-map-gl 8.1.1's camera tracking reads the
 * internal `map.transform` property, which MapLibre GL v6 removed
 * ("Map now composes a Camera rather than extending it" — see the
 * official v5→v6 migration guide). Without this, every pan or zoom
 * throws `TypeError: Cannot read properties of undefined (reading
 * 'center')` from react-map-gl's `transformToViewState`.
 *
 * The subclass below restores a minimal read-only view assembled from
 * MapLibre's public API, which is all react-map-gl needs while the map
 * runs uncontrolled (initialViewState, no controlled viewState prop).
 * If the lead bumps react-map-gl to a v6-native release this file can
 * be deleted together with the mapLib prop in MapView.
 */
import * as maplibre from "maplibre-gl";
import { Map as MapLibreMap } from "maplibre-gl";
import { registerTileProtocol } from "./tileProtocol";

// before any Map instance exists: the urbanica-tiles protocol must sit in
// maplibre-gl's main-thread table when the detail source first asks for a
// tile (CONTRACTS-DETAIL §4; see tileProtocol.ts for why the main thread).
registerTileProtocol();

type CameraView = {
	center: { lng: number; lat: number };
	zoom: number;
	pitch: number;
	bearing: number;
	padding: maplibre.PaddingOptions;
	width: number;
	height: number;
};

class CompatMap extends MapLibreMap {
	/** react-map-gl reads this; MapLibre v6 expects only its public API. */
	get transform(): CameraView {
		const self = this;
		return {
			get center() {
				return self.getCenter();
			},
			get zoom() {
				return self.getZoom();
			},
			get pitch() {
				return self.getPitch();
			},
			get bearing() {
				return self.getBearing();
			},
			get padding() {
				return self.getPadding();
			},
			get width() {
				return self.getCanvas().clientWidth;
			},
			get height() {
				return self.getCanvas().clientHeight;
			},
		};
	}
}

/**
 * The module object react-map-gl consumes (`'Map' in module ? module :
 * module.default`): everything from maplibre-gl, with the Map class
 * swapped for the compatible subclass.
 */
export const mapLib = { ...maplibre, Map: CompatMap } as typeof maplibre;
