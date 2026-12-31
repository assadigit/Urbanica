/**
 * The curated landmark illustrations as DOM buttons: the picture with
 * its one-line name underneath (the owner's style A, bigger), on by
 * default under the existing Landmarks overlay flag — unticking
 * Landmarks in the map key hides these and the detail landmark dots
 * together, one row, one flag.
 *
 * Zoom tiers come from the data (`minZoom`): NO landmark shows at
 * the metropolitan overview or transition band (owner correction,
 * 2026-12-31). Eleven appear at zoom 12.5 — roughly a place plus its
 * surrounding suburbs on screen — and all eighteen from 13.5. The
 * illustration grows with zoom (about 32 px at first appearance to
 * about 41 px at street zoom, features/landmarks.ts — halved at the
 * owner's request after seeing them live). Illustrations
 * load only once their tier arrives, so the opening view pays for
 * none of them.
 *
 * Collision: this pass mounts right after the centre markers in
 * MapCanvas, before the CBD callout and the council, centre and suburb
 * name passes, and publishes its rectangles — so those names yield to
 * an illustration (move or hide) rather than covering it, and a label
 * never overlaps a suburb name because the suburb pass blocks on these
 * rectangles. Landmarks yield to the centre marker dots and to
 * higher-priority landmarks; a landmark that loses is hidden for that
 * pass. A visible landmark is NEVER displaced from its geographic
 * point (owner drag-glitch report, 2026-12-31): the earlier displaced
 * collision slots (up to ~100 px aside) re-picked a different slot
 * whenever the blocked set changed mid-pan — a rectangle entering or
 * leaving the viewport band — so illustrations visibly relocated
 * instead of tracking the map. The only slot is the true point;
 * collision may hide or show a marker, never move it. The landmark whose tap card is open is forced past collisions
 * (never past its zoom floor), so the highlight does not vanish under
 * its own card while zoomed in. Visible rectangles are published
 * to the registry, so water, park and precinct names yield to the
 * illustrations. Hidden markers use `visibility: hidden` rather than
 * `display: none`: they stay measurable for the next pass, and
 * visibility removes them from the tab order and the accessibility
 * tree just the same.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useOverlays } from "../../core/store";
import {
	iconHeightForZoom,
	useLandmarks,
	useLandmarksData,
	visibleAtZoom,
	type Landmark,
} from "../../features/landmarks";
import { t } from "../../i18n";
import { placeGreedy, rectAround, rectInsideViewport, type Candidate } from "../../map/labelPlacement";
import { clearOwnLabels, LANDMARKS_OWNER, labelsOf, placeLabel, PlacementFreeze, useOverlayUpdate } from "../../map/overlay";
import { MARKERS_OWNER } from "../lgas/Labels";
import { suburbNameRects } from "../suburbs/Labels";

/** Breathing room around the illustration + label in the collision rectangle. */
const RECT_PAD = 4;
/** How far off-canvas a marker centre may sit before it is skipped outright. */
const MARGIN = 90;

/** The zoom tier whose illustrations may load: 0, 12.5 or 13.5 (the data's tiers). */
const tierForZoom = (zoom: number): number => (zoom >= 13.5 ? 13.5 : zoom >= 12.5 ? 12.5 : 0);

export default function LandmarkMarkers({
	suburbs,
}: {
	/** for suburb-name rectangles the pictures step aside for */
	suburbs?: Parameters<typeof suburbNameRects>[1] | null;
}) {
	const { current: map } = useMap();
	const overlayOn = useOverlays((s) => s.overlays.landmarks);
	const landmarks = useLandmarksData(overlayOn);
	const openId = useLandmarks((s) => s.openId);
	const openLandmark = useLandmarks((s) => s.openLandmark);
	const closeLandmark = useLandmarks((s) => s.closeLandmark);
	const elements = useRef(new Map<string, HTMLButtonElement>());
	/* Measured button sizes cached per icon height: reading offsetWidth
	   for every marker on every camera move forces layout each frame;
	   while panning at a fixed zoom the sizes cannot change. */
	const sizes = useRef(new Map<string, { iconH: number; w: number; h: number }>());
	const container = useRef<HTMLDivElement | null>(null);
	/* Illustrations load tier by tier; the state changes only when the
	   camera crosses a tier edge, never per frame. */
	const [tier, setTier] = useState(0);
	const tierRef = useRef(0);
	/* Entrance animation arming (owner request, 2026-12-31): a fade +
	   gentle bounce plays only when landmarks newly appear because a
	   zoom tier arrived, the overlay was toggled on, or a search/card
	   fly-in landed — never on ordinary pans and never re-played for
	   a marker that stayed visible. Arming opens a short window;
	   markers becoming visible inside it animate once, staggered. */
	const enterArmedUntil = useRef(0);
	const wasVisible = useRef(new Set<string>());
	const freeze = useRef(new PlacementFreeze());
	const armEntrance = useCallback((ms: number) => {
		enterArmedUntil.current = Math.max(enterArmedUntil.current, performance.now() + ms);
	}, []);

	const update = useCallback(() => {
		if (!map) return;
		// panning at constant zoom: shown illustrations (and their name
		// labels) translate with their points; the visible set does not
		// churn mid-drag (see PlacementFreeze in src/map/overlay.ts)
		if (
			overlayOn &&
			freeze.current.apply(map, LANDMARKS_OWNER, (element, x, y) => {
				const button = element as HTMLButtonElement;
				button.style.visibility = "visible";
				button.dataset.visible = "true";
				button.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0)`;
			})
		)
			return;
		clearOwnLabels(LANDMARKS_OWNER);
		const zoom = map.getZoom();
		const nextTier = tierForZoom(zoom);
		if (nextTier !== tierRef.current) {
			if (nextTier > tierRef.current) armEntrance(1500);
			tierRef.current = nextTier;
			setTier(nextTier);
		}
		const iconH = iconHeightForZoom(zoom);
		if (container.current)
			container.current.style.setProperty("--u-landmark-icon-h", `${iconH}px`);
		const hide = (element: HTMLButtonElement) => {
			if (element.style.visibility !== "hidden") element.style.visibility = "hidden";
			if (element.dataset.visible !== "false") element.dataset.visible = "false";
			if (element.dataset.landmarkId) wasVisible.current.delete(element.dataset.landmarkId);
			element.classList.remove("is-entering");
		};
		if (!overlayOn) {
			for (const element of elements.current.values()) hide(element);
			freeze.current.record([]);
			return;
		}
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		/* Landmarks yield to the centre marker dots and to suburb
		   names (the suburb pass runs after this one, so these are
		   last frame's rectangles — one frame of lag while panning,
		   settled at rest; the suburb pass blocks on the fresh
		   landmark rectangles in return, so the yielding is mutual —
		   the picture hides, the name keeps its slot). Council
		   and centre names yield to landmarks. */
		const blocked = [
			...labelsOf(MARKERS_OWNER),
			...(suburbs ? suburbNameRects(map, suburbs) : []),
		];
		const candidates: { landmark: Landmark; element: HTMLButtonElement; candidate: Candidate<string> }[] = [];
		for (const landmark of landmarks) {
			const element = elements.current.get(landmark.id);
			if (!element) continue;
			const forced = landmark.id === openId;
			/* The zoom floor is absolute (owner correction): even the
			   landmark whose card is open hides below its tier, so
			   zooming back out to the overview clears every picture. */
			if (!visibleAtZoom(landmark, zoom)) {
				hide(element);
				continue;
			}
			const point = map.project([landmark.lng, landmark.lat]);
			if (point.x < -MARGIN || point.y < -MARGIN || point.x > width + MARGIN || point.y > height + MARGIN) {
				hide(element);
				continue;
			}
			/* The button is the illustration over its one-line label; its
			   measured box (visibility-hidden elements still measure) is
			   the collision rectangle, padded a little. The one and only
			   slot is the true point (see the header): neighbouring
			   landmarks (Fed Square/ACMI, NGV/Arts Centre) sit too close
			   for two illustrations at first-appearance zoom, so the
			   lower-priority one hides until the zoom separates them —
			   it never steps aside, because a stepped-aside marker
			   re-picks its slot as blocked rectangles come and go during
			   a pan and reads as a glitch. */
			let size = sizes.current.get(landmark.id);
			if (!size || size.iconH !== iconH) {
				size = {
					iconH,
					w: element.offsetWidth + RECT_PAD * 2,
					h: element.offsetHeight + RECT_PAD * 2,
				};
				sizes.current.set(landmark.id, size);
			}
			/* The collision box is a little smaller than the button: the
			   cut-outs have transparent corners, and a full-size box at
			   city zoom suppresses suburb names the picture never
			   actually covers. */
			const w = size.w * 0.82;
			const h = size.h * 0.88;
			const rect = rectAround(point.x, point.y, w, h);
			if (!forced && !rectInsideViewport(rect, width, height)) {
				hide(element);
				continue;
			}
			const slots = [{ point, rect, rank: 0 }];
			candidates.push({
				landmark,
				element,
				candidate: {
					key: landmark.id,
					priority: landmark.priority,
					force: forced,
					slots,
				},
			});
		}
		const placed = placeGreedy(
			candidates.map((entry) => entry.candidate),
			blocked,
		);
		let stagger = 0;
		for (const entry of candidates) {
			const slot = placed.get(entry.landmark.id);
			if (!slot) {
				hide(entry.element);
				continue;
			}
			const newlyVisible = !wasVisible.current.has(entry.landmark.id);
			wasVisible.current.add(entry.landmark.id);
			entry.element.style.visibility = "visible";
			entry.element.dataset.visible = "true";
			entry.element.style.transform = `translate(-50%, -50%) translate3d(${slot.point.x}px, ${slot.point.y}px, 0)`;
			if (newlyVisible && performance.now() < enterArmedUntil.current) {
				entry.element.style.setProperty("--u-landmark-enter-delay", `${Math.min(stagger * 45, 315)}ms`);
				stagger += 1;
				entry.element.classList.remove("is-entering");
				/* restart the keyframes even if the class lingered */
				void entry.element.offsetWidth;
				entry.element.classList.add("is-entering");
			}
			placeLabel(LANDMARKS_OWNER, slot.rect);
		}
		freeze.current.record(
			candidates.flatMap((entry) => {
				const slot = placed.get(entry.landmark.id);
				return slot
					? [{
							element: entry.element,
							anchor: [entry.landmark.lng, entry.landmark.lat] as [number, number],
							dx: 0,
							dy: 0,
							w: slot.rect.x2 - slot.rect.x1,
							h: slot.rect.y2 - slot.rect.y1,
						}]
					: [];
			}),
		);
	}, [map, landmarks, overlayOn, openId, suburbs, armEntrance]);

	useOverlayUpdate(map, update);

	/* Mounting means the overlay was just toggled on (or first load
	   already zoomed in): newly shown landmarks bounce in. */
	useEffect(() => {
		armEntrance(1500);
	}, [armEntrance]);

	/* Opening a card is usually a search fly-in: arm a longer window
	   so landmarks bounce as the camera lands past their tier. */
	useEffect(() => {
		if (openId) armEntrance(3000);
	}, [openId, armEntrance]);

	/* Toggling the overlay or opening a card can land without a camera
	   move; re-run the pass then too (the blocked rectangles are the
	   last frame's, and the next move settles them). */
	useEffect(() => {
		update();
	}, [update]);

	/* Landmark data arrives after the first frame, when the name passes
	   have already placed their labels without landmark rectangles to
	   yield to. One synthetic move re-runs every pass in registry order
	   so council/suburb names settle around the illustrations. Fired
	   only when the loaded set changes, never per frame. */
	const announced = useRef(0);
	useEffect(() => {
		if (!map || landmarks.length === announced.current) return;
		announced.current = landmarks.length;
		map.getMap().fire("move");
	}, [map, landmarks.length]);

	/* Once a tier's illustrations replace their placeholders the measured
	   box changes with the real picture's width, so the pass re-runs. */
	useEffect(() => {
		void tier; // the tier change itself is the trigger (see above)
		update();
	}, [tier, update]);

	/* Label widths settle once the webfont arrives; one more pass so a
	   wider label re-checks its collisions. */
	useEffect(() => {
		let alive = true;
		document.fonts?.ready.then(() => {
			if (!alive) return;
			sizes.current.clear();
			update();
		});
		return () => {
			alive = false;
		};
	}, [update]);

	if (!overlayOn) return null;
	return (
		<div className="landmark-markers" ref={container}>
			{landmarks.map((landmark) => {
				const selected = landmark.id === openId;
				/* The picture loads only once its zoom tier arrives (or its
				   card is open); until then a same-height placeholder keeps
				   the button's measured size honest. */
				const showImage = landmark.minZoom <= tier || selected;
				return (
					<button
						key={landmark.id}
						type="button"
						ref={(element) => {
							if (element) elements.current.set(landmark.id, element);
							else elements.current.delete(landmark.id);
						}}
						className={`landmark-marker${selected ? " is-selected" : ""}`}
						data-landmark-id={landmark.id}
						data-status={landmark.status}
						data-visible="false"
						aria-label={t("landmark.show", { name: landmark.name })}
						aria-expanded={selected}
						title={landmark.name}
						style={{ visibility: "hidden" }}
						onClick={(event) => {
							/* The tap belongs to the landmark: it must not also
							   select the suburb underneath or close the card
							   through the map-click listener. */
							event.stopPropagation();
							if (selected) closeLandmark();
							else openLandmark(landmark.id);
						}}
					>
						{showImage ? (
							<img
								className="landmark-marker-img"
								src={landmark.image}
								alt=""
								draggable={false}
								decoding="async"
								onLoad={() => update()}
							/>
						) : (
							<span className="landmark-marker-img is-placeholder" aria-hidden="true" />
						)}
						<span className="landmark-marker-label">{landmark.shortLabel}</span>
					</button>
				);
			})}
		</div>
	);
}
