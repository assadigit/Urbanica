/**
 * The elevation profile card (§4.4): the drawing controls while the line
 * is being drawn, then the fetched profile — an SVG chart (X cumulative
 * ground distance, Y elevation, min/max gridline labels, the polyline in
 * navy) with a stats row (distance, min, max, ascent, descent) and the
 * terrain attribution. Any failure shows the honest "Elevation data
 * unavailable" with a Retry button; too long a line is refused with its
 * own message. Never a hang, never a partial profile.
 */
import { pathLength } from "../../measure/geodesy";
import { formatDistance } from "../../measure/format";
import { profileStats, type ProfileSample } from "./profile";
import { useToolkit, type ProfileState } from "../store";
import { tk } from "../strings";

const CHART_W = 280;
const CHART_H = 120;
const PAD_L = 6;
const PAD_R = 6;
const PAD_T = 10;
const PAD_B = 14;

/** The profile's result line for the card and the live region. */
export function describeProfile(profile: ProfileState | null): {
	primary: string;
	secondary: string | null;
	announce: string;
} {
	if (!profile || profile.points.length === 0) {
		const none = tk("tk.noPoints");
		return { primary: none, secondary: null, announce: none };
	}
	if (profile.points.length === 1) {
		const one = tk("tk.onePoint");
		return { primary: one, secondary: null, announce: one };
	}
	const length = formatDistance(pathLength(profile.points));
	const lengthText = tk("tk.statDistance", { distance: length });
	if (profile.status === "ready" && profile.samples) {
		const stats = profileStats(profile.samples);
		const summary = `${tk("tk.statMin", { min: elevationText(stats.min) })}, ${tk(
			"tk.statMax",
			{ max: elevationText(stats.max) },
		)}`;
		return {
			primary: lengthText,
			secondary: summary,
			announce: `${lengthText}, ${summary}`,
		};
	}
	return { primary: lengthText, secondary: null, announce: lengthText };
}

/** Elevations are whole metres; bathymetry stays negative (§4.4). */
export const elevationText = (metres: number): string =>
	`${Math.round(metres)} m`;

/** The chart's polyline points, scaled into the padded box. */
export function chartPolyline(
	samples: readonly ProfileSample[],
	width = CHART_W,
	height = CHART_H,
): string {
	if (samples.length < 2) return "";
	const distances = samples.map((sample) => sample.distance);
	const min = Math.min(...samples.map((sample) => sample.elevation));
	const max = Math.max(...samples.map((sample) => sample.elevation));
	// a flat line needs a non-degenerate Y range
	const lo = min === max ? min - 1 : min;
	const hi = min === max ? max + 1 : max;
	const total = distances[distances.length - 1] || 1;
	const x = (d: number): number =>
		PAD_L + (d / total) * (width - PAD_L - PAD_R);
	const y = (e: number): number =>
		PAD_T + (1 - (e - lo) / (hi - lo)) * (height - PAD_T - PAD_B);
	return samples
		.map((s) => `${x(s.distance).toFixed(1)},${y(s.elevation).toFixed(1)}`)
		.join(" ");
}

export function ElevationCard({ onTurnOff }: { onTurnOff: () => void }) {
	const profile = useToolkit((s) => s.profile);
	const description = describeProfile(profile);
	const points = profile?.points ?? [];
	const finished = profile?.finished ?? false;
	const canFinish = points.length >= 2 && !finished;

	const undo = (): void => {
		const state = useToolkit.getState();
		state.undoPoint();
		state.announce(
			tk("tk.announceUndo", {
				result: describeProfile(useToolkit.getState().profile).announce,
			}),
		);
	};
	const finish = (): void => {
		const state = useToolkit.getState();
		state.finishLine();
		state.announce(
			tk("tk.announceFinished", {
				result: describeProfile(useToolkit.getState().profile).announce,
			}),
		);
	};
	const retry = (): void => {
		// back to "drawing" with the line intact: the fetch effect refires
		useToolkit.getState().setProfileStatus("drawing");
	};

	return (
		<section
			className="toolkit-card"
			aria-label={tk("tk.elevation")}
			data-toolkit-card="profile"
		>
			<button
				type="button"
				className="toolkit-card-close"
				aria-label={tk("tk.elevationTurnOff")}
				title={tk("tk.elevationTurnOff")}
				onClick={onTurnOff}
			>
				<span aria-hidden="true">×</span>
			</button>
			{!finished || !profile ? (
				<>
					<div className="toolkit-result">{description.primary}</div>
					<p className="toolkit-help">{tk("tk.elevationHelp")}</p>
					<div className="toolkit-controls">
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
				</>
			) : (
				<>
					<div className="toolkit-result">
						{description.primary}
						{description.secondary ? (
							<span className="toolkit-result-secondary">
								{description.secondary}
							</span>
						) : null}
					</div>
					<ProfileBody profile={profile} onRetry={retry} />
				</>
			)}
		</section>
	);
}

function ProfileBody({
	profile,
	onRetry,
}: {
	profile: ProfileState;
	onRetry: () => void;
}) {
	if (profile.status === "loading" || profile.status === "drawing") {
		return <p className="toolkit-help">{tk("tk.loading")}</p>;
	}
	if (profile.status === "tooLong") {
		return <p className="toolkit-help">{tk("tk.tooLong")}</p>;
	}
	if (profile.status === "unavailable" || !profile.samples) {
		return (
			<div className="toolkit-controls">
				<span className="toolkit-help">{tk("tk.unavailable")}</span>
				<button type="button" onClick={onRetry}>
					{tk("tk.retry")}
				</button>
			</div>
		);
	}
	// ready
	const samples = profile.samples;
	const stats = profileStats(samples);
	const min = Math.min(...samples.map((s) => s.elevation));
	const max = Math.max(...samples.map((s) => s.elevation));
	return (
		<>
			<svg
				className="toolkit-chart"
				viewBox={`0 0 ${CHART_W} ${CHART_H}`}
				role="img"
				aria-label={tk("tk.elevation")}
			>
				{/* the min/max gridlines with their labels */}
				<line
					className="toolkit-chart-grid"
					x1={PAD_L}
					x2={CHART_W - PAD_R}
					y1={PAD_T}
					y2={PAD_T}
				/>
				<line
					className="toolkit-chart-grid"
					x1={PAD_L}
					x2={CHART_W - PAD_R}
					y1={CHART_H - PAD_B}
					y2={CHART_H - PAD_B}
				/>
				<text className="toolkit-chart-label" x={PAD_L + 2} y={PAD_T - 1}>
					{elevationText(max)}
				</text>
				<text
					className="toolkit-chart-label"
					x={PAD_L + 2}
					y={CHART_H - PAD_B + 10}
				>
					{elevationText(min)}
				</text>
				<polyline
					className="toolkit-chart-line"
					points={chartPolyline(samples)}
				/>
			</svg>
			<p className="toolkit-stats">
				{tk("tk.statDistance", { distance: formatDistance(stats.distance) })}
				{" · "}
				{tk("tk.statMin", { min: elevationText(stats.min) })}
				{" · "}
				{tk("tk.statMax", { max: elevationText(stats.max) })}
				{" · "}
				{tk("tk.statAscent", { ascent: elevationText(stats.ascent) })}
				{" · "}
				{tk("tk.statDescent", { descent: elevationText(stats.descent) })}
			</p>
			<p className="toolkit-attribution">{tk("tk.terrain")}</p>
		</>
	);
}
