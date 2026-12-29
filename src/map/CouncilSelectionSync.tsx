/**
 * Mirrors the selected council (src/map/councilSelection.ts) into MapLibre
 * `feature-state` on the councils source, so the `lgas-selected-*` paint
 * layers (src/layers/lgas/index.ts) can wash and outline that one polygon
 * (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §4). The FeatureStateSync
 * pattern: the store is the only source of truth, the previous id is
 * written back to `false`, and the state is re-applied whenever style data
 * lands — the phased style rebuilds can reset feature-state.
 *
 * Nothing is interactive here: the councils layers stay out of
 * `interactiveLayerIds`, so hover and click keep targeting suburbs.
 *
 * Clearing rule (spec §4.1): a suburb that becomes selected clears the
 * council highlight (another geographic target was explicitly chosen);
 * centre picks and the metropolitan reset clear it where they happen.
 */
import { useEffect, useRef } from "react";
import { useMap, type MapRef } from "react-map-gl/maplibre";
import { useSelection } from "../core/store";
import { lgasSourceId } from "../layers/lgas";
import { useCouncilSelection } from "./councilSelection";

/** Writes `selected` on one council; a missing source is left for the next retry. */
const paint = (map: MapRef, id: string | null, value: boolean): void => {
	if (!id) return;
	if (!map.getSource(lgasSourceId)) return;
	try {
		map.setFeatureState({ source: lgasSourceId, id }, { selected: value });
	} catch {
		// style not loaded yet; the styledata re-apply retries
	}
};

export default function CouncilSelectionSync() {
	const { current: map } = useMap();
	const selectedLgaId = useCouncilSelection((s) => s.selectedLgaId);
	const clear = useCouncilSelection((s) => s.clear);
	const selectedSuburbId = useSelection((s) => s.selectedId);
	const previous = useRef<string | null>(null);

	useEffect(() => {
		if (!map) return;
		if (previous.current === selectedLgaId) return;
		paint(map, previous.current, false);
		paint(map, selectedLgaId, true);
		previous.current = selectedLgaId;
	}, [map, selectedLgaId]);

	// a suburb selection is another explicit geographic choice: clear the council
	useEffect(() => {
		if (selectedSuburbId) clear();
	}, [selectedSuburbId, clear]);

	// re-apply after a style rebuild (idempotent; a no-op while nothing is selected)
	useEffect(() => {
		if (!map) return;
		const reapply = () => paint(map, selectedLgaId, true);
		map.on("styledata", reapply);
		return () => {
			map.off("styledata", reapply);
		};
	}, [map, selectedLgaId]);

	return null;
}
