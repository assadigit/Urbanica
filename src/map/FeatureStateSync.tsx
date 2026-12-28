/**
 * Mirrors the Zustand store (src/core/store.ts) into MapLibre
 * `feature-state` on the suburbs source, so paint expressions can tint
 * the hovered and selected suburbs. One-way: the store is the only source
 * of truth; mouse handlers in MapView write to the store, never to
 * feature-state directly.
 */
import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useSelection } from "../core/store";
import { suburbsSourceId } from "../layers/suburbs";

const paint = (
	map: NonNullable<ReturnType<typeof useMap>["map"]>,
	id: string | null,
	key: "hover" | "selected",
	value: boolean,
) => {
	if (!id) return;
	try {
		map.setFeatureState({ source: suburbsSourceId, id }, { [key]: value });
	} catch {
		// style not loaded yet or feature id unknown; next store change retries
	}
};

export default function FeatureStateSync() {
	const { current: map } = useMap();
	const hoveredId = useSelection((s) => s.hoveredId);
	const selectedId = useSelection((s) => s.selectedId);
	const previous = useRef<{ hover: string | null; selected: string | null }>({
		hover: null,
		selected: null,
	});

	useEffect(() => {
		if (!map) return;
		if (previous.current.hover !== hoveredId) {
			paint(map, previous.current.hover, "hover", false);
			paint(map, hoveredId, "hover", true);
			previous.current.hover = hoveredId;
		}
	}, [map, hoveredId]);

	useEffect(() => {
		if (!map) return;
		if (previous.current.selected !== selectedId) {
			paint(map, previous.current.selected, "selected", false);
			paint(map, selectedId, "selected", true);
			previous.current.selected = selectedId;
		}
	}, [map, selectedId]);

	/**
	 * The suburbs-first load (REQUEST C-2) swaps in the full style once
	 * water/parks/streets arrive. If that rebuilds the sources, MapLibre
	 * resets feature-state while the store still says a suburb is hovered
	 * or selected — re-apply the current state whenever style data lands
	 * (idempotent, and a no-op while nothing is highlighted).
	 */
	useEffect(() => {
		if (!map) return;
		const reapply = () => {
			paint(map, hoveredId, "hover", true);
			paint(map, selectedId, "selected", true);
		};
		map.on("styledata", reapply);
		return () => {
			map.off("styledata", reapply);
		};
	}, [map, hoveredId, selectedId]);

	return null;
}
