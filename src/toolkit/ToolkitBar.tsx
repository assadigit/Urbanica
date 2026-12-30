/**
 * The GIS toolkit bar (docs/features/toolkit/SPEC.md §3): a floating bar
 * at the bottom centre of the map shell — the coordinate readout, the
 * scale bar and (in later phases) the corridor, elevation and export
 * buttons, with their cards above the bar.
 *
 * The wrapper takes no pointer events; the bar itself takes them. z-index
 * 3 keeps it above the measure overlay's drawings and reachable at all
 * times — coordinates and scale are useful *while* measuring.
 *
 * Rendered by MapCanvas inside <MapCanvasGL> after MeasureTools (§5).
 */
import { useEffect } from "react";
import { useMeasure } from "../measure/store";
import { useToolkit } from "./store";
import { tk } from "./strings";
import { CoordinateReadout } from "./readout";
import { ScaleBar } from "./ScaleBar";
import "./toolkit.css";

export type MapToolkitProps = {
	/** the map's credit line, verbatim into every export footer (§4.3) */
	credits: string;
	/** the localities, for the export footer's selected-suburb title (§4.3) */
	suburbs: import("geojson").FeatureCollection | null;
};

export default function MapToolkit(_props: MapToolkitProps) {
	// a measure tool activating takes the pointer back: the toolkit's tool
	// deactivates, its drawing stays (§3.2). Subscribed here so the store
	// stays the single owner of the state.
	const measureTool = useMeasure((s) => s.activeTool);

	useEffect(() => {
		if (measureTool) useToolkit.getState().deactivate();
	}, [measureTool]);

	return (
		<div className="toolkit-ui">
			<fieldset className="toolkit-bar">
				<legend className="toolkit-legend">{tk("tk.legend")}</legend>
				<CoordinateReadout />
				<ScaleBar />
			</fieldset>
		</div>
	);
}
