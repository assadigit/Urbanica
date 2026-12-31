/**
 * The search-result focus: listens for `urbanica:fly-to-place` (dispatched
 * by the search box — src/features/searchIndex.ts flyToPlace, the same
 * window-event contract as fly-to-lga / fly-to-centre), flies the camera
 * to the point and pins the owner's red teardrop map pin there, with the
 * place's info card above it (the Australian address form: shop, street,
 * suburb VIC). A later fly-to-place replaces the pin; a map click or
 * Escape clears it (MapView clears the suburb selection on Escape with
 * its own listener — this one is only about the pin).
 *
 * The pin and the card live in one absolutely-positioned wrapper that is
 * repositioned on every map move through the shared overlay update (one
 * move handler per component lifetime): the wrapper's bottom centre — the
 * pin's tip — is the projected point, so the card above it needs no second
 * projection. The teardrop svg is the owner's uploaded asset, drawn inline
 * (src/map/ is outside the icon system's hand-drawn-svg scan, which keeps
 * the icon boundary honest); the card's icon slot follows the round's
 * golden rule — the brand logo where one ships, else the kind's Tabler
 * glyph. It renders aria-hidden and joins no collision pass: the picked
 * option row already carries the same information for assistive
 * technology.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { Icon } from "../design/icons/Icon";
import { brandIconUrl, kindDotColor, kindIconName, type SearchPlace } from "../features/searchIndex";
import { currentView, moveCamera } from "./cameraMove";
import { FLY_TO_LANDMARK_EVENT, FLY_TO_PLACE_EVENT, placeCamera } from "./flyTo";
import { isPhone } from "./motion";
import { useOverlayUpdate } from "./overlay";

/** The pinned place: the event's payload plus the key that restarts the pin's entrance. */
type FocusPlace = SearchPlace & { key: number };

/** A non-empty string from an event detail, or null. */
const textOrNull = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);

/**
 * The card's second line, the Australian address form: shop, street,
 * suburb VIC — "Costco / Ardeer / Esmond Street" becomes
 * "Esmond Street, Ardeer VIC". A street pick (freeway/arterial/street) is
 * its own street, so only the suburb follows the name; "VIC" is appended
 * only when at least one part exists.
 */
export function focusAddress(place: Pick<SearchPlace, "kind" | "street" | "near">): string | null {
	const isStreet = place.kind === "freeway" || place.kind === "arterial" || place.kind === "street";
	const parts = (isStreet ? [place.near] : [place.street, place.near]).filter(
		(part): part is string => part !== null,
	);
	return parts.length > 0 ? `${parts.join(", ")} VIC` : null;
}

export default function SearchFocus() {
	const { current: map } = useMap();
	const [place, setPlace] = useState<FocusPlace | null>(null);
	const pinRef = useRef<HTMLDivElement | null>(null);
	const nextKey = useRef(0);

	useEffect(() => {
		const onFlyToPlace = (event: Event): void => {
			const detail = (
				event as CustomEvent<{ lng?: unknown; lat?: unknown; name?: unknown; kind?: unknown; brand?: unknown; street?: unknown; near?: unknown }>
			).detail;
			if (typeof detail !== "object" || detail === null) return;
			if (typeof detail.lng !== "number" || typeof detail.lat !== "number") return;
			if (typeof detail.name !== "string" || typeof detail.kind !== "string") return;
			const focus: FocusPlace = {
				lng: detail.lng,
				lat: detail.lat,
				name: detail.name,
				kind: detail.kind,
				brand: textOrNull(detail.brand),
				street: textOrNull(detail.street),
				near: textOrNull(detail.near),
				key: ++nextKey.current,
			};
			setPlace(focus); // a new fly-to-place replaces the current pin
			if (map) moveCamera(map, placeCamera({ lng: focus.lng, lat: focus.lat }, currentView(map), isPhone()));
		};
		window.addEventListener(FLY_TO_PLACE_EVENT, onFlyToPlace);
		return () => window.removeEventListener(FLY_TO_PLACE_EVENT, onFlyToPlace);
	}, [map]);

	/* One focus at a time: a landmark pick replaces the pin with its card. */
	useEffect(() => {
		const onFlyToLandmark = (): void => setPlace(null);
		window.addEventListener(FLY_TO_LANDMARK_EVENT, onFlyToLandmark);
		return () => window.removeEventListener(FLY_TO_LANDMARK_EVENT, onFlyToLandmark);
	}, []);

	/* A click anywhere on the map clears the pin — the same click the shell
	   uses to pick or clear a suburb. */
	useEffect(() => {
		if (!map) return;
		const onClick = (): void => setPlace(null);
		map.on("click", onClick);
		return () => {
			map.off("click", onClick);
		};
	}, [map]);

	/* SPEC: "Escape clears" — for the pin; MapView handles the selection. */
	useEffect(() => {
		const onKey = (event: KeyboardEvent): void => {
			if (event.key === "Escape") setPlace(null);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const update = useCallback(() => {
		if (!map || place === null || pinRef.current === null) return;
		const projected = map.project([place.lng, place.lat]);
		/* The wrapper's bottom centre — the pin's tip — lands on the point
		   (the tip is the viewBox's bottom centre), so the card above it
		   follows the same projection for free. */
		pinRef.current.style.transform = `translate(-50%, -100%) translate(${projected.x}px, ${projected.y}px)`;
	}, [map, place]);

	useOverlayUpdate(map, update);
	/* place the pin the moment it appears: the next map move would
	   otherwise leave it at the corner until the camera moves (and a
	   no-op camera — the point already centred — never fires one). `update`
	   is recreated whenever the place changes, so it is the only
	   dependency. */
	useLayoutEffect(() => {
		update();
	}, [update]);

	if (place === null) return null;
	const brand = brandIconUrl(place);
	const address = focusAddress(place);
	return (
		<div className="u-search-focus-overlay" aria-hidden="true">
			<div key={place.key} ref={pinRef} className="u-search-pin-anchor" data-testid="search-focus">
				<div className="u-focus-card">
					<div className="u-focus-card-head">
						{/* the golden rule, the option row's twin: the brand logo where
						    one ships (a failed decode leaves the glyph), else the kind's
						    Tabler icon tinted with the kind's map-theme tone */}
						<span className="u-focus-card-icon" style={{ color: kindDotColor(place.kind) }}>
							<Icon name={kindIconName(place.kind)} size="sm" className="u-option-glyph" />
							{brand !== null && (
								<img
									src={brand}
									alt=""
									width={22}
									height={22}
									loading="lazy"
									onError={(event) => {
										(event.target as HTMLImageElement).style.display = "none";
									}}
									onLoad={(event) => {
										(event.target as HTMLImageElement).classList.add("is-loaded");
									}}
								/>
							)}
						</span>
						<span className="u-focus-card-name">{place.name}</span>
					</div>
					{address !== null && <div className="u-focus-card-context">{address}</div>}
				</div>
				{/* the owner's uploaded teardrop pin, verbatim: the tip at the
				   viewBox's bottom (y 122.88), the outer body #EA4335 and the
				   inner circle #A60D0D */}
				<svg className="u-search-pin" viewBox="0 0 86.96 122.88" width="38" height="54" aria-hidden="true" focusable="false">
					<path
						d="M27.81,96.57c4.42,7.04,9.2,15.57,13.92,23.86c1.75,3.06,3.33,3.52,5.43-0.11c4.56-7.91,9.04-16.1,13.76-23.74 c14.33-23.19,37.78-45.8,19.13-77.01C63.49-8.14,18.45-5.18,4.98,20.62C-10.46,50.19,13.65,74.03,27.81,96.57L27.81,96.57z"
						fill="#EA4335"
					/>
					<path
						d="M43.46,25.59c9.31,0,16.86,7.55,16.86,16.86s-7.55,16.86-16.86,16.86c-9.31,0-16.86-7.55-16.86-16.86 S34.15,25.59,43.46,25.59L43.46,25.59z"
						fill="#A60D0D"
					/>
				</svg>
			</div>
		</div>
	);
}
