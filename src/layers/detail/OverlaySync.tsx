/**
 * The overlay flags applied to the map (orchestrator/CONTRACTS-DETAIL.md
 * §9): Agent C's legend rows write the `overlays` store, this component
 * writes the same flags onto the group's MapLibre layers as `visibility`.
 *
 * Visibility is set on the live map (MapRef deliberately omits
 * setLayoutProperty — `getMap()` returns the full instance): neither the
 * style object this app hands react-map-gl nor its diff ever carries a
 * `visibility` property, so a diffed setStyle never undoes a toggle, and a
 * layer that arrives through one starts "visible" — which is why the pass
 * also re-runs on the map's own `styledata` (the diffed setStyle emits it
 * once its layers are in place). Every write is guarded by a read, so every
 * pass is idempotent and none loops.
 */
import { useEffect } from "react";
import { useMap } from "react-map-gl/maplibre";
import { OVERLAY_IDS, useOverlays, type OverlayId } from "../../core/store";
import { OVERLAY_GROUPS } from "./overlays";

export default function OverlaySync({
	layersEpoch,
}: {
	/** changes whenever the style gains or loses layers (the data object) */
	layersEpoch: unknown;
}) {
	const { current: map } = useMap();
	const overlays = useOverlays((s) => s.overlays);

	useEffect(() => {
		if (!map) return;
		// the epoch only re-runs the pass (a styledata listener does the
		// same for the diffed setStyle itself); it is not read directly
		void layersEpoch;
		const mapInstance = map.getMap();
		const apply = (): void => {
			for (const id of OVERLAY_IDS as readonly OverlayId[]) {
				const target = overlays[id] ? "visible" : "none";
				for (const layerId of OVERLAY_GROUPS[id]) {
					if (!mapInstance.getLayer(layerId)) continue;
					if (
						mapInstance.getLayoutProperty(layerId, "visibility") !==
						target
					)
						mapInstance.setLayoutProperty(layerId, "visibility", target);
				}
			}
		};
		apply();
		// a layer that arrives through a later diffed setStyle starts
		// "visible"; styledata is the moment to correct it
		mapInstance.on("styledata", apply);
		return () => {
			mapInstance.off("styledata", apply);
		};
	}, [map, overlays, layersEpoch]);

	return null;
}
