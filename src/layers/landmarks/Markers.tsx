/**
 * The curated landmark illustrations as DOM buttons: the picture with
 * its one-line name underneath (the owner's style A, bigger), on by
 * default under the existing Landmarks overlay flag — unticking
 * Landmarks in the map key hides these and the detail landmark dots
 * together, one row, one flag.
 *
 * Zoom tiers come from the data (`minZoom`): three landmarks at the
 * metropolitan overview, eleven from the locality band, all eighteen
 * at street zoom. The illustration grows with zoom (about 44 px at the
 * overview to about 80 px at street zoom, features/landmarks.ts).
 * Illustrations load only once their tier arrives, so the opening
 * view pays for three pictures, not eighteen.
 *
 * Collision: this pass mounts right after the centre markers in
 * MapCanvas, before the CBD callout and the council, centre and suburb
 * name passes, and publishes its rectangles — so those names yield to
 * an illustration (move or hide) rather than covering it, and a label
 * never overlaps a suburb name because the suburb pass blocks on these
 * rectangles. Landmarks yield to the centre marker dots and to
 * higher-priority landmarks; a landmark that loses is hidden for that
 * pass. The one exception is
 * the landmark whose tap card is open: it is forced, so the highlight
 * never vanishes under its own card. Visible rectangles are published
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
import { clearOwnLabels, LANDMARKS_OWNER, labelsOf, placeLabel, useOverlayUpdate } from "../../map/overlay";
import { MARKERS_OWNER } from "../lgas/Labels";
import { suburbNameRects } from "../suburbs/Labels";

/** Breathing room around the illustration + label in the collision rectangle. */
const RECT_PAD = 4;
/** How far off-canvas a marker centre may sit before it is skipped outright. */
const MARGIN = 90;

/** The zoom tier whose illustrations may load: 0, 10.5 or 13 (the data's tiers). */
const tierForZoom = (zoom: number): number => (zoom >= 13 ? 13 : zoom >= 10.5 ? 10.5 : 0);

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

	const update = useCallback(() => {
		if (!map) return;
		clearOwnLabels(LANDMARKS_OWNER);
		const zoom = map.getZoom();
		const nextTier = tierForZoom(zoom);
		if (nextTier !== tierRef.current) {
			tierRef.current = nextTier;
			setTier(nextTier);
		}
		/* On a phone the overview cluster has far less room, so the
		   pictures step down a size until the city band. */
		const phoneOverview = map.getCanvas().clientWidth <= 768 && zoom < 9.5;
		const iconH = phoneOverview ? 36 : iconHeightForZoom(zoom);
		if (container.current)
			container.current.style.setProperty("--u-landmark-icon-h", `${iconH}px`);
		const hide = (element: HTMLButtonElement) => {
			if (element.style.visibility !== "hidden") element.style.visibility = "hidden";
			if (element.dataset.visible !== "false") element.dataset.visible = "false";
		};
		if (!overlayOn) {
			for (const element of elements.current.values()) hide(element);
			return;
		}
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		/* Yield only to the centre marker dots (the one pass before this
		   one). Every name pass after this one blocks on the rectangles
		   published below, so names move or hide for an illustration
		   instead of an illustration vanishing under a name. */
		/* At the overview the centre dots sit exactly on the tier-0
		   cluster and would hide it (on a phone, all of it); a picture
		   covering a 10 px dot there is the lesser evil, and the CBD
		   pill still names the centre. From the transition band up,
		   suburb names are the map's primary labels and landmarks
		   yield to them (the suburb pass runs after this one, so these
		   are last frame's rectangles — one frame of lag while panning,
		   settled at rest; the suburb pass blocks on the fresh
		   landmark rectangles in return, so the yielding is mutual —
		   the picture steps aside, the name keeps a slot). Council
		   and centre names yield to landmarks
		   at every zoom. */
		const blocked =
			zoom < 9.5
				? []
				: [
						...labelsOf(MARKERS_OWNER),
						...(suburbs ? suburbNameRects(map, suburbs) : []),
					];
		const candidates: { landmark: Landmark; element: HTMLButtonElement; candidate: Candidate<string> }[] = [];
		for (const landmark of landmarks) {
			const element = elements.current.get(landmark.id);
			if (!element) continue;
			const forced = landmark.id === openId;
			if (!forced && !visibleAtZoom(landmark, zoom)) {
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
			   the collision rectangle, padded a little. The true point is
			   the first slot; displaced slots follow because at the
			   metropolitan overview Flinders Street Station, the MCG and
			   Luna Park project within about 30 px of each other — three
			   big illustrations cannot all sit on their true points, so
			   (like Google Maps) the lower-priority ones step aside
			   instead of vanishing. At city and street zoom the true
			   point almost always wins. */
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
			/* Displacement is capped in pixels: at the overview a whole
			   icon-width step would move a landmark tens of kilometres
			   into the wrong council area. */
			const dx = Math.min(w * 0.8, 64);
			const dy = Math.min(h * 0.75, 52);
			/* At the overview the three tier-0 landmarks form one tight
			   cluster around the CBD point, each stepped in a fixed
			   direction so the cluster reads as "the city's landmarks"
			   rather than three pictures scattered over council areas. */
			const phone = width <= 768;
			const overviewStep: Record<string, [number, number]> = phone
				? {
						"flinders-street-station": [-48, -30],
						"melbourne-cricket-ground": [48, -30],
						"luna-park": [0, 46],
					}
				: {
						"flinders-street-station": [-62, -36],
						"melbourne-cricket-ground": [62, -36],
						"luna-park": [0, 54],
					};
			const step = zoom < 9.5 ? overviewStep[landmark.id] : undefined;
			const offsets: [number, number][] = [
				...(step ? [step] : []),
				[0, 0],
				[-dx, -dy],
				[dx, -dy],
				[-dx, dy],
				[dx, dy],
				[0, -dy * 1.5],
				[0, dy * 1.5],
				[-dx * 1.6, 0],
				[dx * 1.6, 0],
				[-dx * 1.6, -dy],
				[dx * 1.6, dy],
				[0, dy * 2.2],
			];
			const slots = offsets
				.map(([dx, dy], rank) => {
					const slotPoint = { x: point.x + dx, y: point.y + dy };
					return { point: slotPoint, rect: rectAround(slotPoint.x, slotPoint.y, w, h), rank };
				})
				.filter((slot) => forced || rectInsideViewport(slot.rect, width, height));
			if (slots.length === 0) {
				hide(element);
				continue;
			}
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
		for (const entry of candidates) {
			const slot = placed.get(entry.landmark.id);
			if (!slot) {
				hide(entry.element);
				continue;
			}
			entry.element.style.visibility = "visible";
			entry.element.dataset.visible = "true";
			entry.element.style.transform = `translate(-50%, -50%) translate(${slot.point.x}px, ${slot.point.y}px)`;
			placeLabel(LANDMARKS_OWNER, slot.rect);
		}
	}, [map, landmarks, overlayOn, openId, suburbs]);

	useOverlayUpdate(map, update);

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
