/**
 * Zoom controls (docs/SPEC.md "zoom buttons", UI-UX-LAWS §6): a calm
 * vertical + / − pair and the "Metropolitan view" reset at the map's
 * bottom-right, above the attribution — round white buttons with a soft
 * shadow. 44 px targets per WCAG 2.2 AA; the accessible names come from
 * src/i18n (map.zoomIn / map.zoomOut; the reset's key is requested from
 * Agent C and falls back to its literal, see mapStrings.ts). Camera moves
 * honour `prefers-reduced-motion` (a jump instead of a flight).
 *
 * The reset fits the derived metropolitan boundary into the padded
 * viewport again — the same camera the map opens on (CONTRACTS §5.4) — and
 * never touches the selection store (Escape clears a selection).
 */
import type { FeatureCollection } from "geojson";
import { useCallback, useMemo } from "react";
import { useMap } from "react-map-gl/maplibre";
import { t } from "../i18n";
import { metroOpeningCamera } from "./bounds";
import { moveCamera } from "./cameraMove";
import { tRequested } from "./mapStrings";
import { isPhone, prefersReducedMotion } from "./motion";

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

/** A frame-with-corners icon for the reset: the boundary fitted into the view. */
function FitIcon() {
	return (
		<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
			<title>{tRequested("map.metropolitanView")}</title>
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

	const step = useCallback(
		(direction: 1 | -1) => {
			if (!map) return;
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
	}, [map, metro, suburbs]);

	const resetLabel = useMemo(() => tRequested("map.metropolitanView"), []);

	return (
		<div className="zoom-buttons">
			<button
				type="button"
				className="zoom-button"
				aria-label={t("map.zoomIn")}
				title={t("map.zoomIn")}
				onClick={() => step(1)}
			>
				<span aria-hidden="true">+</span>
			</button>
			<button
				type="button"
				className="zoom-button"
				aria-label={t("map.zoomOut")}
				title={t("map.zoomOut")}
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
