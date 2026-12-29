/**
 * The search-result focus: listens for `urbanica:fly-to-place` (dispatched
 * by the search box — src/features/searchIndex.ts flyToPlace, the same
 * window-event contract as fly-to-lga / fly-to-centre), flies the camera
 * to the point and pins a highlight dot there. A later fly-to-place
 * replaces the dot; a map click or Escape clears it (MapView clears the
 * suburb selection on Escape with its own listener — this one is only
 * about the dot).
 *
 * The dot is a plain div, no svg (the icon system keeps hand-drawn svg to
 * the brand allowlist), repositioned on every map move through the shared
 * overlay update (one move handler per component lifetime). It renders no
 * label and joins no collision pass.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { currentView, moveCamera } from "./cameraMove";
import { FLY_TO_PLACE_EVENT, placeCamera } from "./flyTo";
import { isPhone } from "./motion";
import { useOverlayUpdate } from "./overlay";

type FocusPoint = { lng: number; lat: number; key: number };

export default function SearchFocus() {
	const { current: map } = useMap();
	const [point, setPoint] = useState<FocusPoint | null>(null);
	const dotRef = useRef<HTMLDivElement | null>(null);
	const nextKey = useRef(0);

	useEffect(() => {
		const onFlyToPlace = (event: Event): void => {
			const detail = (event as CustomEvent<{ lng?: unknown; lat?: unknown }>).detail;
			if (typeof detail !== "object" || detail === null) return;
			if (typeof detail.lng !== "number" || typeof detail.lat !== "number") return;
			const focus = { lng: detail.lng, lat: detail.lat, key: ++nextKey.current };
			setPoint(focus); // a new fly-to-place replaces the current dot
			if (map) moveCamera(map, placeCamera({ lng: focus.lng, lat: focus.lat }, currentView(map), isPhone()));
		};
		window.addEventListener(FLY_TO_PLACE_EVENT, onFlyToPlace);
		return () => window.removeEventListener(FLY_TO_PLACE_EVENT, onFlyToPlace);
	}, [map]);

	/* A click anywhere on the map clears the dot — the same click the shell
	   uses to pick or clear a suburb. */
	useEffect(() => {
		if (!map) return;
		const onClick = (): void => setPoint(null);
		map.on("click", onClick);
		return () => {
			map.off("click", onClick);
		};
	}, [map]);

	/* SPEC: "Escape clears" — for the dot; MapView handles the selection. */
	useEffect(() => {
		const onKey = (event: KeyboardEvent): void => {
			if (event.key === "Escape") setPoint(null);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const update = useCallback(() => {
		if (!map || point === null || dotRef.current === null) return;
		const projected = map.project([point.lng, point.lat]);
		dotRef.current.style.transform = `translate(-50%, -100%) translate(${projected.x}px, ${projected.y}px)`;
	}, [map, point]);

	useOverlayUpdate(map, update);
	/* place the dot the moment it appears: the next map move would
	   otherwise leave it at the corner until the camera moves (and a
	   no-op camera — the point already centred — never fires one). `update`
	   is recreated whenever the point changes, so it is the only
	   dependency. */
	useLayoutEffect(() => {
		update();
	}, [update]);

	if (point === null) return null;
	return (
		<div className="u-search-focus-overlay" aria-hidden="true">
			<div key={point.key} ref={dotRef} className="u-search-focus" data-testid="search-focus" />
		</div>
	);
}
