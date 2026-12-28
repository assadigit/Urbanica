/**
 * Water names overlay: quiet italic captions for the bay and the river,
 * following the treatment of the concept art (docs/assets/concepts/03).
 */
import { useCallback, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { useOverlayUpdate } from "../../map/overlay";
import { waterLabels } from "./index";

export default function WaterLabels() {
	const { current: map } = useMap();
	const elements = useRef(new Map<string, HTMLDivElement>());

	const update = useCallback(() => {
		if (!map) return;
		const width = map.getCanvas().clientWidth;
		const height = map.getCanvas().clientHeight;
		const margin = 80;
		for (const label of waterLabels) {
			const element = elements.current.get(label.id);
			if (!element) continue;
			const point = map.project([label.lng, label.lat]);
			const onScreen =
				point.x > -margin &&
				point.y > -margin &&
				point.x < width + margin &&
				point.y < height + margin;
			element.style.display = onScreen ? "" : "none";
			element.style.transform = `translate(-50%, -50%) translate(${point.x}px, ${point.y}px)`;
		}
	}, [map]);

	useOverlayUpdate(map, update);

	return (
		<div className="water-labels" aria-hidden="true">
			{waterLabels.map((label) => (
				<div
					key={label.id}
					ref={(element) => {
						if (element) elements.current.set(label.id, element);
						else elements.current.delete(label.id);
					}}
					className="water-label"
				>
					{label.name}
				</div>
			))}
		</div>
	);
}
