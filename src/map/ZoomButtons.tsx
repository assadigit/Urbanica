/**
 * Zoom controls (docs/SPEC.md "zoom buttons", UI-UX-LAWS §6): a calm
 * vertical + / − pair and the "Metropolitan view" reset at the map's
 * bottom-right, above the attribution — round white buttons with a soft
 * shadow. 44 px targets per WCAG 2.2 AA; the accessible names come from
 * src/i18n (map.zoomIn / map.zoomOut / map.resetView). Camera moves
 * honour `prefers-reduced-motion` (a jump instead of a flight).
 *
 * The reset fits the derived metropolitan boundary into the padded
 * viewport again — the same camera the map opens on (CONTRACTS §5.4) — and
 * never touches the selection store (Escape clears a selection). It does
 * clear the selected council (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §4.1:
 * the reset is an explicit choice of the whole metropolitan area).
 *
 * − is inert at the zoom floor and + at the ceiling (spec §3.1), so the
 * buttons say plainly when the map cannot go further; wheel, touch and
 * keyboard stop at the same limits because MapLibre enforces them. The
 * limit is expressed with `aria-disabled`, not `disabled`: a disabled
 * button cannot hold focus, so a keyboard user holding Enter on + would be
 * dropped to the top of the tab order the moment the ceiling is reached.
 */
import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { t } from "../i18n";
import { metroOpeningCamera } from "./bounds";
import { moveCamera } from "./cameraMove";
import { useCouncilSelection } from "./councilSelection";
import { metropolitanViewLabel } from "./mapStrings";
import { isPhone, prefersReducedMotion } from "./motion";

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

/** A frame-with-corners icon for the reset: the boundary fitted into the view. */
function FitIcon() {
	return (
		<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
			<title>{metropolitanViewLabel()}</title>
			<g
				fill="none"
				stroke="currentColor"
				strokeWidth="1.75"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M3 7V4.5A1.5 1.5 0 0 1 4.5 3H7" />
				<path d="M13 3h2.5A1.5 1.5 0 0 1 17 4.5V7" />
				<path d="M17 13v2.5a1.5 1.5 0 0 1-1.5 1.5H13" />
				<path d="M7 17H4.5A1.5 1.5 0 0 1 3 15.5V13" />
				<rect x="7" y="7" width="6" height="6" rx="1" />
			</g>
		</svg>
	);
}

export function ZoomButtons({
	metro,
	suburbs,
}: {
	/** the derived boundary (metro-boundary.geojson), or null until it loads */
	metro: FeatureCollection | null;
	/** the localities — the opening camera's fallback extent */
	suburbs: FeatureCollection | null;
}) {
	const { current: map } = useMap();
	/** whether the camera sits at the zoom floor / the ceiling */
	const [atLimit, setAtLimit] = useState({ floor: false, ceiling: false });

	useEffect(() => {
		if (!map) return;
		const apply = () => {
			const zoom = map.getZoom();
			const floor = zoom <= map.getMinZoom() + 1e-3;
			const ceiling = zoom >= map.getMaxZoom() - 1e-3;
			setAtLimit((current) =>
				current.floor === floor && current.ceiling === ceiling
					? current
					: { floor, ceiling },
			);
		};
		map.on("zoom", apply);
		// the floor itself moves on resize (MinZoomSync)
		map.on("resize", apply);
		apply();
		return () => {
			map.off("zoom", apply);
			map.off("resize", apply);
		};
	}, [map]);

	const step = useCallback(
		(direction: 1 | -1) => {
			if (!map) return;
			// the live limits, not the rendered state: a press that raced the
			// last zoom event must still stop at the floor / ceiling
			const zoom = map.getZoom();
			if (direction === 1 && zoom >= map.getMaxZoom() - 1e-3) return;
			if (direction === -1 && zoom <= map.getMinZoom() + 1e-3) return;
			const options = { duration: prefersReducedMotion() ? 0 : 300 };
			if (direction === 1) map.zoomIn(options);
			else map.zoomOut(options);
		},
		[map],
	);

	const reset = useCallback(() => {
		if (!map || (!metro && !suburbs)) return;
		const canvas = map.getCanvas();
		const camera = metroOpeningCamera(
			metro,
			suburbs ?? EMPTY,
			{ width: canvas.clientWidth, height: canvas.clientHeight },
			isPhone(),
		);
		if (camera) moveCamera(map, camera);
		// the metropolitan view leaves no council highlighted
		useCouncilSelection.getState().clear();
	}, [map, metro, suburbs]);

	const resetLabel = useMemo(() => metropolitanViewLabel(), []);

	return (
		<div className="zoom-buttons">
			<button
				type="button"
				className="zoom-button"
				aria-label={t("map.zoomIn")}
				title={t("map.zoomIn")}
				aria-disabled={atLimit.ceiling || undefined}
				onClick={() => step(1)}
			>
				<span aria-hidden="true">+</span>
			</button>
			<button
				type="button"
				className="zoom-button"
				aria-label={t("map.zoomOut")}
				title={t("map.zoomOut")}
				aria-disabled={atLimit.floor || undefined}
				data-at-floor={atLimit.floor || undefined}
				onClick={() => step(-1)}
			>
				<span aria-hidden="true">&minus;</span>
			</button>
			<button
				type="button"
				className="zoom-button is-reset"
				data-testid="metropolitan-view"
				aria-label={resetLabel}
				title={resetLabel}
				onClick={reset}
			>
				<FitIcon />
			</button>
		</div>
	);
}
