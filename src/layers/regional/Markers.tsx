/**
 * "Outside metropolitan Melbourne" lock markers as a DOM overlay (spec §9.2, §10):
 * a small padlock and a short caption on a white pill, one per regional
 * council chosen by the placement rule in locks.ts — at most three, next
 * to the perimeter where the regional context is still faintly visible,
 * never inside active coverage. Each marker exposes the accessible name
 * the spec asks for (`aria-label="Outside metropolitan Melbourne"`) and the
 * council's own id as its data hook; the overlay is not aria-hidden, so
 * the name reaches assistive technology, and a marker that is not shown
 * is `display: none` and therefore absent from the accessibility tree.
 *
 * This is the LAST pass in the collision registry (src/map/overlay.ts): a
 * marker yields to every name and shows only where nothing else sits, so
 * the sparse markers never crowd the overview. Hidden when off screen, in
 * the header zone, under the desktop panel or — on a phone — under the
 * bottom sheet.
 */
import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useMap } from "react-map-gl/maplibre";
import { measureLabel, rectAround } from "../../map/labelPlacement";
import { lockCaption, tRequested } from "../../map/mapStrings";
import { isPhone } from "../../map/motion";
import {
	clearOwnLabels,
	headerReservedTop,
	labelFrame,
	placeLabel,
	PlacementFreeze,
	rectsOverlap,
	useOverlayUpdate,
} from "../../map/overlay";
import { toLockMarkers, type LockMarker } from "./locks";

/** Registry owner of this pass (last; see src/map/overlay.ts). */
export const LOCK_MARKERS_OWNER = "lock-markers";

/** The phone bottom sheet's height, kept clear like the header (bounds.ts openingPadding). */
const PHONE_BOTTOM_RESERVED = 120;
/** The desktop panel's width (bounds.ts openingPadding), kept clear on the left. */
const DESKTOP_PANEL_WIDTH = 380;
const MARGIN = 40;

/** A 11 px padlock outline in the text colour. */
function LockIcon() {
	return (
		<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
			<rect
				x="2"
				y="5.25"
				width="8"
				height="5.5"
				rx="1.25"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.1"
			/>
			<path
				d="M4 5.25V3.75a2 2 0 0 1 4 0v1.5"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.1"
				strokeLinecap="round"
			/>
		</svg>
	);
}

const hide = (element: HTMLDivElement): void => {
	if (element.style.display !== "none") element.style.display = "none";
};

export default function RegionalLocks({
	metro,
	regional,
}: {
	/** the derived perimeter — without it no marker is placed (fail-closed) */
	metro: FeatureCollection | null;
	/** the regional context councils */
	regional: FeatureCollection;
}) {
	const { current: map } = useMap();
	/**
	 * The placement search costs ~130 ms of main-thread time on the real
	 * geometry, and the regional context arrives right as the opening view
	 * is still placing its names — so it runs when the browser is idle
	 * instead of in the render that mounts this overlay (the budget gate on
	 * a throttled phone measures that first second). No markers until then.
	 */
	const [markers, setMarkers] = useState<LockMarker[]>([]);
	useEffect(() => {
		if (!metro || !regional) {
			setMarkers([]);
			return;
		}
		let alive = true;
		const compute = () => {
			if (alive) setMarkers(toLockMarkers(metro, regional));
		};
		const idle = typeof window !== "undefined" && "requestIdleCallback" in window;
		if (idle) {
			const handle = window.requestIdleCallback(compute, { timeout: 1000 });
			return () => {
				alive = false;
				window.cancelIdleCallback(handle);
			};
		}
		const timer = window.setTimeout(compute, 250);
		return () => {
			alive = false;
			window.clearTimeout(timer);
		};
	}, [metro, regional]);
	const elements = useRef(new Map<string, HTMLDivElement>());
	const freeze = useRef(new PlacementFreeze());
	const sizes = useRef(new Map<string, { w: number; h: number }>());
	const caption = useMemo(() => lockCaption(), []);
	const ariaLabel = useMemo(() => tRequested("map.lockAriaLabel"), []);

	const update = useCallback(() => {
		if (!map) return;
		if (freeze.current.apply(map, LOCK_MARKERS_OWNER)) return;
		clearOwnLabels(LOCK_MARKERS_OWNER);
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		// the interface's zones stay clear: the header, the phone's bottom
		// sheet and, on desktop, the panel on the left (bounds.ts openingPadding)
		const phone = isPhone();
		const bottom = phone ? height - PHONE_BOTTOM_RESERVED : height;
		const left = phone ? 0 : DESKTOP_PANEL_WIDTH;
		const blocked = labelFrame(LOCK_MARKERS_OWNER);
		const shownEntries: Parameters<PlacementFreeze["record"]>[0] = [];
		for (const marker of markers) {
			const element = elements.current.get(marker.lgaId);
			if (!element) continue;
			const point = map.project(marker.anchor);
			const onScreen =
				point.x >= -MARGIN &&
				point.y >= -MARGIN &&
				point.x <= width + MARGIN &&
				point.y <= height + MARGIN;
			if (!onScreen) {
				hide(element);
				continue;
			}
			const size = measureLabel(marker.lgaId, element, sizes.current);
			const rect = rectAround(point.x, point.y, size.w, size.h);
			const insideViewport =
				rect.x1 >= left &&
				rect.y1 >= headerReservedTop &&
				rect.x2 <= width &&
				rect.y2 <= bottom;
			if (
				!insideViewport ||
				blocked.some((other) => rectsOverlap(rect, other))
			) {
				hide(element);
				continue;
			}
			element.style.display = "";
			element.style.transform = `translate(-50%, -50%) translate3d(${point.x}px, ${point.y}px, 0)`;
			shownEntries.push({
				element,
				anchor: marker.anchor,
				dx: 0,
				dy: 0,
				w: element.offsetWidth,
				h: element.offsetHeight,
			});
			// measured now that it is visible: the published rectangle is exact
			placeLabel(
				LOCK_MARKERS_OWNER,
				rectAround(point.x, point.y, element.offsetWidth, element.offsetHeight),
			);
		}
		freeze.current.record(shownEntries);
	}, [map, markers]);

	// seed the pill sizes before the first pass hides them (offsetWidth is 0
	// while display:none), then nothing shows before the first placement
	useLayoutEffect(() => {
		for (const marker of markers) {
			const element = elements.current.get(marker.lgaId);
			if (element) measureLabel(marker.lgaId, element, sizes.current);
		}
		for (const element of elements.current.values())
			element.style.display = "none";
	}, [markers]);

	useOverlayUpdate(map, update);

	// the markers arrive after mount (idle-time placement), and no map move
	// announces them: place them the moment they are computed
	useEffect(() => {
		update();
	}, [update]);

	return (
		<div className="lock-markers">
			{markers.map((marker) => (
				<div
					key={marker.lgaId}
					ref={(element) => {
						if (element) elements.current.set(marker.lgaId, element);
						else elements.current.delete(marker.lgaId);
					}}
					className="lock-marker"
					data-lga-id={marker.lgaId}
					role="img"
					aria-label={ariaLabel}
				>
					<LockIcon />
					<span>{caption}</span>
				</div>
			))}
		</div>
	);
}
