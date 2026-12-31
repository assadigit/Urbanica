/**
 * The corridor buffer's card (§4.2): the buffer width selector (50 m …
 * 2 km, the circles spacing pattern), the width step keys, the
 * centerline length and the corridor area, in the measure card's visual
 * language. Pure presentation over the store — the drawing rules (taps,
 * keyboard, finish) live in ToolkitBar's bridge.
 */
import { pathLength, sphericalArea } from "../measure/geodesy";
import {
	formatArea,
	formatCircleLabel,
	formatDistance,
} from "../measure/format";
import { corridorRing } from "./corridor";
import { CORRIDOR_WIDTHS_M, useToolkit, type CorridorState } from "./store";
import { tk } from "./strings";

export type CorridorDescription = {
	/** the result lines for the card */
	primary: string;
	secondary: string | null;
	/** the same result as one sentence for the live region */
	announce: string;
};

/** The corridor's result: length now, length + area from two points (§4.2). */
export function describeCorridor(
	corridor: CorridorState | null,
): CorridorDescription {
	if (!corridor || corridor.points.length === 0) {
		const none = tk("tk.noPoints");
		return { primary: none, secondary: null, announce: none };
	}
	if (corridor.points.length === 1) {
		const one = tk("tk.onePoint");
		return { primary: one, secondary: null, announce: one };
	}
	const length = formatDistance(pathLength(corridor.points));
	const ring = corridorRing(corridor.points, corridor.width);
	const area = formatArea(sphericalArea(ring));
	return {
		primary: tk("tk.centerline", { length }),
		secondary: tk("tk.corridorArea", { area }),
		announce: `${tk("tk.centerline", { length })}, ${tk("tk.corridorArea", { area })}`,
	};
}

export function CorridorTool({ onTurnOff }: { onTurnOff: () => void }) {
	const corridor = useToolkit((s) => s.corridor);
	const description = describeCorridor(corridor);
	const points = corridor?.points ?? [];
	const canFinish = points.length >= 2 && !corridor?.finished;

	const undo = (): void => {
		const state = useToolkit.getState();
		state.undoPoint();
		state.announce(
			tk("tk.announceUndo", {
				result: describeCorridor(useToolkit.getState().corridor).announce,
			}),
		);
	};
	const finish = (): void => {
		const state = useToolkit.getState();
		state.finishLine();
		state.announce(
			tk("tk.announceFinished", {
				result: describeCorridor(useToolkit.getState().corridor).announce,
			}),
		);
	};
	const step = (direction: 1 | -1): void => {
		const state = useToolkit.getState();
		state.stepWidth(direction);
		state.announce(
			tk("tk.announceWidth", {
				width: formatCircleLabel(useToolkit.getState().corridor?.width ?? 0),
			}),
		);
	};

	return (
		<section
			className="toolkit-card"
			aria-label={tk("tk.corridor")}
			data-toolkit-card="corridor"
		>
			<button
				type="button"
				className="toolkit-card-close"
				aria-label={tk("tk.corridorTurnOff")}
				title={tk("tk.corridorTurnOff")}
				onClick={onTurnOff}
			>
				<span aria-hidden="true">×</span>
			</button>
			<div className="toolkit-result">
				{description.primary}
				{description.secondary ? (
					<span className="toolkit-result-secondary">
						{description.secondary}
					</span>
				) : null}
			</div>
			<p className="toolkit-help">{tk("tk.corridorHelp")}</p>
			<div className="toolkit-controls">
				<button
					type="button"
					className="toolkit-step"
					aria-label={tk("tk.widthDown")}
					title={tk("tk.widthDown")}
					onClick={() => step(-1)}
					disabled={corridor?.width === CORRIDOR_WIDTHS_M[0]}
				>
					<span aria-hidden="true">−</span>
				</button>
				<label className="toolkit-width">
					<span>{tk("tk.width")}</span>
					<select
						aria-label={tk("tk.width")}
						value={corridor?.width}
						onChange={(event) =>
							useToolkit.getState().setWidth(Number(event.target.value))
						}
					>
						{CORRIDOR_WIDTHS_M.map((width) => (
							<option key={width} value={width}>
								{formatCircleLabel(width)}
							</option>
						))}
					</select>
				</label>
				<button
					type="button"
					className="toolkit-step"
					aria-label={tk("tk.widthUp")}
					title={tk("tk.widthUp")}
					onClick={() => step(1)}
					disabled={
						corridor?.width === CORRIDOR_WIDTHS_M[CORRIDOR_WIDTHS_M.length - 1]
					}
				>
					<span aria-hidden="true">+</span>
				</button>
				<button type="button" onClick={undo} disabled={points.length === 0}>
					{tk("tk.undo")}
				</button>
				<button
					type="button"
					className="toolkit-done"
					onClick={finish}
					disabled={!canFinish}
				>
					{tk("tk.done")}
				</button>
			</div>
		</section>
	);
}
