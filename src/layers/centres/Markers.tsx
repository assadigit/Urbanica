/**
 * Strategic-centre markers as DOM buttons (spec §8.6B): one consistent
 * point symbol for existing centres, a visibly different hollow dashed ring
 * for future ones (`data-status`), never a catchment polygon. A DOM element
 * rather than a GL circle gives each marker a 44 px tap target on phones and
 * the `data-centre-id` / `data-status` hooks; tapping flies to the centre
 * (zoom ≈ 13, reduced motion honoured) — the same move the key-centres list
 * asks for through `urbanica:fly-to-centre`. Nothing here changes the
 * selection store.
 *
 * This is the FIRST pass in the collision registry (owner "markers"): the
 * dots' small rectangles are published before any label pass, so no name —
 * not even a council name — is ever placed over a point symbol. The CBD
 * anchor's rectangle is published here too (the callout component positions
 * its own dot), so the two kinds of point symbol are avoided together.
 */

import type { FeatureCollection } from "geojson";
import { useCallback, useMemo, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
	currentView,
	moveCamera,
} from "../../map/cameraMove";
import { flyToCentreCamera } from "../../map/flyTo";
import { isPhone } from "../../map/motion";
import { useCouncilSelection } from "../../map/councilSelection";
import { rectAround } from "../../map/labelPlacement";
import { clearOwnLabels, placeLabel, useOverlayUpdate } from "../../map/overlay";
import { MARKERS_OWNER } from "../lgas/Labels";
import { t } from "../../i18n";
import { toCentralCityShapes } from "../central-city";
import { toCentrePoints } from "./index";

/** Visible dot diameter; the collision rectangle is this plus its halo. */
export const CENTRE_DOT_PX = 10;
const MARKER_RECT_PX = 14;
const MARGIN = 30;

export default function CentreMarkers({
	centres,
	centralCity,
}: {
	centres: FeatureCollection | null;
	centralCity: FeatureCollection | null;
}) {
	const { current: map } = useMap();
	const points = useMemo(() => toCentrePoints(centres), [centres]);
	const shapes = useMemo(() => toCentralCityShapes(centralCity), [centralCity]);
	const elements = useRef(new Map<string, HTMLButtonElement>());

	const flyTo = useCallback(
		(id: string) => {
			if (!map) return;
			const camera = flyToCentreCamera(
				centres,
				id,
				currentView(map),
				isPhone(),
			);
			if (camera) moveCamera(map, camera);
			// a centre chosen on the map clears the selected council, like
			// the same choice in the Key Centres list (spec §4.1)
			useCouncilSelection.getState().clear();
		},
		[map, centres],
	);

	const update = useCallback(() => {
		if (!map) return;
		clearOwnLabels(MARKERS_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const onScreen = (p: { x: number; y: number }) =>
			p.x > -MARGIN && p.y > -MARGIN && p.x < width + MARGIN && p.y < height + MARGIN;
		for (const point of points) {
			const element = elements.current.get(point.id);
			if (!element) continue;
			const projected = map.project([point.lng, point.lat]);
			const visible = onScreen(projected);
			const display = visible ? "" : "none";
			if (element.style.display !== display) element.style.display = display;
			if (!visible) continue;
			element.style.transform = `translate(-50%, -50%) translate(${projected.x}px, ${projected.y}px)`;
			placeLabel(
				MARKERS_OWNER,
				rectAround(projected.x, projected.y, MARKER_RECT_PX, MARKER_RECT_PX),
			);
		}
		// the primary central-city anchor: a point symbol like the dots
		const anchor = shapes[0]?.anchor;
		if (anchor) {
			const projected = map.project(anchor);
			if (onScreen(projected))
				placeLabel(
					MARKERS_OWNER,
					rectAround(projected.x, projected.y, MARKER_RECT_PX, MARKER_RECT_PX),
				);
		}
	}, [map, points, shapes]);

	useOverlayUpdate(map, update);

	return (
		<div className="centre-markers">
			{points.map((point) => (
				<button
					key={point.id}
					type="button"
					ref={(element) => {
						if (element) elements.current.set(point.id, element);
						else elements.current.delete(point.id);
					}}
					className="centre-marker"
					data-centre-id={point.id}
					data-status={point.status}
					data-place-type={point.placeType}
					aria-label={
						point.status === "future"
							? `${t("map.centreFuture")} — ${point.name}`
							: t("map.centreFlyTo", { name: point.name })
					}
					title={point.name}
					style={{ display: "none" }}
					onClick={() => flyTo(point.id)}
				>
					<span className="centre-marker-dot" aria-hidden="true" />
				</button>
			))}
		</div>
	);
}
