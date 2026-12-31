import { useId, useState } from "react";
import { t } from "../i18n";
import { LAND_USE_CATEGORIES, LAND_USE_COLORS, landUseView, useLandUse } from "./landUse";

/**
 * The land-use character row: one-line heading + ⓘ on the left, the
 * dominant label on the right, then a stacked composition bar with
 * each material category's share under it. No stars — categorical
 * shares are not a ranking. The ⓘ disclosure carries the method:
 * planning zones are permitted use, not observed use.
 */
export function LandUseCharacter({ suburbId }: { suburbId: string }) {
	const data = useLandUse();
	const [open, setOpen] = useState(false);
	const bodyId = useId();
	const view = landUseView(data, suburbId);
	const entry = data?.suburbs[suburbId];
	const retrieved = data
		? new Date(data.retrieved).toLocaleDateString("en-AU", {
				day: "numeric",
				month: "long",
				year: "numeric",
			})
		: "";
	return (
		<div className="u-landuse" data-testid="land-use-character">
			<div className="u-landuse-row">
				<div className="u-landuse-label">
					<span className="u-landuse-title">
						{t("landUse.label")}
						<button
							type="button"
							className="u-landuse-info"
							aria-expanded={open}
							aria-controls={bodyId}
							aria-label={t("landUse.infoLabel")}
							onClick={() => setOpen(!open)}
						>
							<span className="u-info-icon" aria-hidden="true">
								i
							</span>
						</button>
					</span>
				</div>
				{view !== null ? (
					<span className="u-landuse-grade">{view.label}</span>
				) : (
					<span className="u-landuse-missing">
						{data === null ? "…" : t("landUse.notAvailable")}
					</span>
				)}
			</div>
			{view !== null && entry !== undefined && (
				<>
					<div className="u-landuse-bar" role="img" aria-label={view.ariaLabel}>
						{LAND_USE_CATEGORIES.filter((category) => entry.shares[category] > 0).map(
							(category) => (
								<span
									key={category}
									className="u-landuse-segment"
									style={{
										flexGrow: entry.shares[category],
										background: LAND_USE_COLORS[category],
									}}
								/>
							),
						)}
					</div>
					<ul className="u-landuse-parts" aria-hidden="true">
						{view.parts.map((part) => (
							<li key={part.category} className="u-landuse-part">
								<span
									className="u-landuse-dot"
									style={{ background: part.color }}
								/>
								{part.text}
							</li>
						))}
					</ul>
				</>
			)}
			{open && (
				<div id={bodyId} className="u-landuse-howto">
					<p>{t("landUse.howToRead", { date: retrieved })}</p>
					<p>
						{data !== null ? (
							<a href={data.source} rel="noreferrer" target="_blank">
								{t("landUse.sourceLine")}
							</a>
						) : (
							t("landUse.sourceLine")
						)}
					</p>
				</div>
			)}
		</div>
	);
}
