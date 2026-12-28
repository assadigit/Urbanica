/**
 * Suburb names as a DOM overlay. MapLibre symbol layers would need a
 * glyph server (no third-party calls allowed by the spec), so names are
 * plain divs positioned over the canvas. Labels hide when their polygon
 * gets too small on screen, and light up on hover/selection via the
 * Zustand store.
 */

import type { FeatureCollection } from "geojson";
import { useCallback, useMemo, useRef } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { useMap } from "react-map-gl/maplibre";
import type { SuburbProps } from "../../core/contracts";
import { useSelection } from "../../core/store";
import { labelAnchor } from "../../map/geometry";
import { useOverlayUpdate } from "../../map/overlay";

type Label = {
	id: string;
	name: string;
	anchor: [number, number] | null;
	/** geographic bbox [minLng, minLat, maxLng, maxLat] of the label polygon */
	box: [number, number, number, number] | null;
};

/**
 * A label fits when its polygon covers roughly this many pixels on
 * screen. Small at the opening zoom, so most names show; zooming out
 * thins crowded names naturally.
 */
export const labelMinPixels = { width: 26, height: 12 } as const;

const toLabels = (suburbs: FeatureCollection): Label[] =>
	suburbs.features.map((feature) => {
		const properties = (feature.properties ?? {}) as SuburbProps;
		const ring =
			feature.geometry?.type === "Polygon"
				? (feature.geometry.coordinates as number[][][])
				: feature.geometry?.type === "MultiPolygon"
					? (feature.geometry.coordinates as number[][][][]).flat()
					: [];
		const ring0 = ring[0] ?? [];
		let minLng = Number.POSITIVE_INFINITY;
		let minLat = Number.POSITIVE_INFINITY;
		let maxLng = Number.NEGATIVE_INFINITY;
		let maxLat = Number.NEGATIVE_INFINITY;
		for (const [lng, lat] of ring0) {
			if (lng < minLng) minLng = lng;
			if (lat < minLat) minLat = lat;
			if (lng > maxLng) maxLng = lng;
			if (lat > maxLat) maxLat = lat;
		}
		const box = ring0.length
			? ([minLng, minLat, maxLng, maxLat] as [number, number, number, number])
			: null;
		return {
			id: properties.suburbId,
			name: properties.name,
			anchor: labelAnchor(
				feature as {
					type: string;
					geometry: { type: string; coordinates?: unknown };
				},
			),
			box,
		};
	});

const px = (map: MapRef, box: [number, number, number, number]) => {
	const a = map.project([box[0], box[1]]);
	const b = map.project([box[2], box[3]]);
	return { width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
};

export default function SuburbLabels({
	suburbs,
}: {
	suburbs: FeatureCollection;
}) {
	const { current: map } = useMap();
	const hoveredId = useSelection((s) => s.hoveredId);
	const selectedId = useSelection((s) => s.selectedId);
	const labels = useMemo(() => toLabels(suburbs), [suburbs]);
	const elements = useRef(new Map<string, HTMLDivElement>());

	const update = useCallback(() => {
		if (!map) return;
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const margin = 60;
		for (const label of labels) {
			const element = elements.current.get(label.id);
			if (!element || !label.anchor) continue;
			const point = map.project(label.anchor);
			if (
				point.x < -margin ||
				point.y < -margin ||
				point.x > width + margin ||
				point.y > height + margin
			) {
				element.style.display = "none";
				continue;
			}
			const size = label.box ? px(map, label.box) : { width: 0, height: 0 };
			const fits =
				size.width >= labelMinPixels.width &&
				size.height >= labelMinPixels.height;
			const highlighted = label.id === hoveredId || label.id === selectedId;
			element.style.display = fits || highlighted ? "" : "none";
			element.style.transform = `translate(-50%, -50%) translate(${point.x}px, ${point.y}px)`;
		}
	}, [map, labels, hoveredId, selectedId]);

	useOverlayUpdate(map, update);

	return (
		<div className="suburb-labels" aria-hidden="true">
			{labels.map((label) => (
				<div
					key={label.id}
					ref={(element) => {
						if (element) elements.current.set(label.id, element);
						else elements.current.delete(label.id);
					}}
					className={[
						"suburb-label",
						label.id === hoveredId ? "is-hover" : "",
						label.id === selectedId ? "is-selected" : "",
					]
						.filter(Boolean)
						.join(" ")}
				>
					{label.name}
				</div>
			))}
		</div>
	);
}
