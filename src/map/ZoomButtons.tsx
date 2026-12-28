/**
 * Zoom buttons (docs/SPEC.md "zoom buttons"): a calm vertical + / − pair
 * at the map's bottom-right, above the attribution. 44 px targets per
 * WCAG 2.2 AA, and motion respects `prefers-reduced-motion`.
 */
import { useCallback, useMemo } from "react";
import { useMap } from "react-map-gl/maplibre";

export const zoomButtonLabels = { in: "Zoom in", out: "Zoom out" } as const;

export function ZoomButtons() {
	const { current: map } = useMap();

	const reducedMotion = useMemo(
		() =>
			typeof window !== "undefined" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches,
		[],
	);

	const step = useCallback(
		(direction: 1 | -1) => {
			if (!map) return;
			const options = reducedMotion ? { duration: 0 } : { duration: 300 };
			if (direction === 1) map.zoomIn(options);
			else map.zoomOut(options);
		},
		[map, reducedMotion],
	);

	return (
		<div className="zoom-buttons">
			<button
				type="button"
				className="zoom-button"
				aria-label={zoomButtonLabels.in}
				title={zoomButtonLabels.in}
				onClick={() => step(1)}
			>
				<span aria-hidden="true">+</span>
			</button>
			<button
				type="button"
				className="zoom-button"
				aria-label={zoomButtonLabels.out}
				title={zoomButtonLabels.out}
				onClick={() => step(-1)}
			>
				<span aria-hidden="true">&minus;</span>
			</button>
		</div>
	);
}
