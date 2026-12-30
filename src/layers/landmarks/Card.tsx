/**
 * The landmark tap card: the illustration, the full name, the suburb
 * and postcode, and the paragraph with its source — in the spirit of
 * the search focus card (src/map/SearchFocus.tsx), but a real,
 * readable card: it is not aria-hidden, its close button is a 44 px
 * target, and Escape or a bare-map click closes it.
 *
 * The card anchors to the landmark's point (above it where there is
 * room, below where there is not) and is clamped inside the map,
 * below the header and above the phone bottom sheet, shifting left
 * of the bottom-right map key and zoom buttons where it can. It joins
 * no collision pass: it is the visitor's chosen focus, like the
 * search pin.
 *
 * It also resolves the search box's `urbanica:fly-to-landmark` event:
 * open the card and fly to street zoom (LANDMARK_FLY_ZOOM, reduced
 * motion honoured by moveCamera). Picking a suburb or a search place
 * instead closes the card, and picking a landmark clears the search
 * pin (SearchFocus listens for the same event) — one focus at a time.
 */

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useOverlays } from "../../core/store";
import { Icon } from "../../design/icons/Icon";
import { useLandmarks, type Landmark } from "../../features/landmarks";
import { t } from "../../i18n";
import { currentView, moveCamera } from "../../map/cameraMove";
import { FLY_TO_LANDMARK_EVENT, FLY_TO_PLACE_EVENT, landmarkCamera } from "../../map/flyTo";
import { isPhone } from "../../map/motion";
import { headerReservedTop, useOverlayUpdate } from "../../map/overlay";

/** Gap between the landmark point and the card. */
const GAP = 14;
/** Keep this much clear of the map edges. */
const EDGE = 8;
/** The phone bottom sheet's collapsed height, kept clear where possible. */
const PHONE_SHEET = 118;
/** The desktop map key + zoom buttons occupy roughly this bottom-right box. */
const KEY_BOX = { width: 330, height: 300 };

/** "30 December 2026" from the record's ISO source date. */
const formatDate = (isoDate: string): string =>
	new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
		new Date(`${isoDate}T00:00:00Z`),
	);

export default function LandmarkCard() {
	const { current: map } = useMap();
	const overlayOn = useOverlays((s) => s.overlays.landmarks);
	const landmarks = useLandmarks((s) => s.landmarks);
	const openId = useLandmarks((s) => s.openId);
	const openLandmark = useLandmarks((s) => s.openLandmark);
	const closeLandmark = useLandmarks((s) => s.closeLandmark);
	const cardRef = useRef<HTMLDivElement | null>(null);

	const landmark: Landmark | null = landmarks.find((entry) => entry.id === openId) ?? null;

	/* Unticking Landmarks in the map key closes the card with the markers. */
	useEffect(() => {
		if (!overlayOn && openId !== null) closeLandmark();
	}, [overlayOn, openId, closeLandmark]);

	/* The search pick: open the card and fly to street zoom. */
	useEffect(() => {
		const onFlyToLandmark = (event: Event): void => {
			const detail = (event as CustomEvent<{ id?: unknown; lng?: unknown; lat?: unknown }>).detail;
			if (typeof detail !== "object" || detail === null) return;
			if (typeof detail.id !== "string" || typeof detail.lng !== "number" || typeof detail.lat !== "number")
				return;
			openLandmark(detail.id);
			if (map) moveCamera(map, landmarkCamera({ lng: detail.lng, lat: detail.lat }, currentView(map), isPhone()));
		};
		window.addEventListener(FLY_TO_LANDMARK_EVENT, onFlyToLandmark);
		return () => window.removeEventListener(FLY_TO_LANDMARK_EVENT, onFlyToLandmark);
	}, [map, openLandmark]);

	/* One focus at a time: a search-place pick replaces the card. */
	useEffect(() => {
		const onFlyToPlace = (): void => closeLandmark();
		window.addEventListener(FLY_TO_PLACE_EVENT, onFlyToPlace);
		return () => window.removeEventListener(FLY_TO_PLACE_EVENT, onFlyToPlace);
	}, [closeLandmark]);

	/* A bare-map click closes the card — the same click that picks or
	   clears a suburb. Marker and card clicks stop their own
	   propagation, so they never reach this. */
	useEffect(() => {
		if (!map) return;
		const onClick = (): void => closeLandmark();
		map.on("click", onClick);
		return () => {
			map.off("click", onClick);
		};
	}, [map, closeLandmark]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent): void => {
			if (event.key === "Escape") closeLandmark();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [closeLandmark]);

	const update = useCallback(() => {
		if (!map || landmark === null || cardRef.current === null) return;
		const point = map.project([landmark.lng, landmark.lat]);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const cardWidth = cardRef.current.offsetWidth;
		const cardHeight = cardRef.current.offsetHeight;
		const phone = isPhone();
		const bottomReserve = phone ? PHONE_SHEET : EDGE;
		/* Above the point where it fits under the header, below it where
		   it does not, then clamped inside the map either way. */
		let y = point.y - GAP - cardHeight;
		if (y < headerReservedTop + EDGE) y = point.y + GAP;
		y = Math.min(Math.max(y, headerReservedTop + EDGE), Math.max(headerReservedTop + EDGE, height - bottomReserve - cardHeight));
		let x = point.x - cardWidth / 2;
		x = Math.min(Math.max(x, EDGE), Math.max(EDGE, width - EDGE - cardWidth));
		/* Keep clear of the map key and zoom buttons (bottom-right) where
		   shifting left still leaves the card on the map. */
		if (!phone && x + cardWidth > width - KEY_BOX.width && y + cardHeight > height - KEY_BOX.height) {
			const shifted = width - KEY_BOX.width - cardWidth;
			if (shifted >= EDGE) x = shifted;
		}
		cardRef.current.style.transform = `translate(${x}px, ${y}px)`;
	}, [map, landmark]);

	useOverlayUpdate(map, update);
	/* Place the card the moment it opens, before any camera move. */
	useLayoutEffect(() => {
		update();
	}, [update]);

	if (!overlayOn || landmark === null) return null;
	return (
		<div className="landmark-card-overlay">
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: the card's click handler only stops propagation so a tap on the card does not close it through the map; keyboard users close with Escape or the close button. */}
			<div
				ref={cardRef}
				className="landmark-card"
				data-testid="landmark-card"
				data-landmark-id={landmark.id}
				role="dialog"
				aria-label={landmark.name}
				onClick={(event) => event.stopPropagation()}
				onPointerDown={(event) => event.stopPropagation()}
			>
				<button
					type="button"
					className="landmark-card-close"
					aria-label={t("landmark.close")}
					onClick={closeLandmark}
				>
					<Icon name="close" size="sm" />
				</button>
				<img className="landmark-card-img" src={landmark.image} alt="" draggable={false} onLoad={() => update()} />
				<h2 className="landmark-card-name">{landmark.name}</h2>
				<p className="landmark-card-place">
					{landmark.suburbName} VIC {landmark.postcode}
				</p>
				{landmark.paragraph !== null && <p className="landmark-card-text">{landmark.paragraph}</p>}
				<p className="landmark-card-source">
					{landmark.paragraphSource !== null && (
						<>
							{t("content.sourceLabel")}:{" "}
							<a href={landmark.paragraphSource} target="_blank" rel="noreferrer">
								{new URL(landmark.paragraphSource).hostname.replace(/^www\./, "")}
							</a>{" "}
							· {formatDate(landmark.sourceDate)}
						</>
					)}
					{landmark.status === "draft" && <span className="u-chip">{t("content.draftNote")}</span>}
				</p>
			</div>
		</div>
	);
}
