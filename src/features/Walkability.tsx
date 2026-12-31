import { useId, useState } from "react";
import { t } from "../i18n";
import { Stars } from "./SocioEconomicProfile";
import { useWalkability, walkabilityView } from "./walkability";

/**
 * The walkability row: one-line heading + ⓘ on the left, stars and
 * grade on the right, under the land-use character row — never naked
 * stars and no numbers in the row itself. The ⓘ disclosure carries
 * the components, the 800 m daily-needs basis, the data dates, the
 * access-not-safety limitation and the sources. Suburbs with too few
 * residents to rate say so instead of showing stars.
 */
export function Walkability({ suburbId }: { suburbId: string }) {
	const data = useWalkability();
	const [open, setOpen] = useState(false);
	const bodyId = useId();
	const view = walkabilityView(data, suburbId);
	const osmDate = data
		? new Date(`${data.inputs.openStreetMap.build}T00:00:00Z`).toLocaleDateString("en-AU", {
				day: "numeric",
				month: "long",
				year: "numeric",
				timeZone: "UTC",
			})
		: "";
	return (
		<div className="u-walk" data-testid="walkability">
			<div className="u-walk-row">
				<div className="u-walk-label">
					<span className="u-walk-title">
						{t("walkability.label")}
						<button
							type="button"
							className="u-walk-info"
							aria-expanded={open}
							aria-controls={bodyId}
							aria-label={t("walkability.infoLabel")}
							onClick={() => setOpen(!open)}
						>
							<span className="u-info-icon" aria-hidden="true">
								i
							</span>
						</button>
					</span>
				</div>
				{view !== null && view.stars !== null ? (
					<div className="u-walk-score" role="img" aria-label={view.ariaLabel}>
						<Stars stars={view.stars} />
						<span className="u-walk-grade" aria-hidden="true">
							{view.grade}
						</span>
					</div>
				) : (
					<span className="u-walk-missing">
						{data === null ? "…" : (view?.grade ?? t("walkability.notAvailable"))}
					</span>
				)}
			</div>
			{open && (
				<div id={bodyId} className="u-walk-howto">
					<p>{t("walkability.howToRead", { date: osmDate })}</p>
					{view !== null && view.scoreLine !== null && (
						<p>
							{view.grade} · {view.scoreLine}
						</p>
					)}
					{view !== null && view.componentLines.length > 0 && (
						<p>{view.componentLines.join(" · ")}</p>
					)}
					<p>{t("walkability.sourceLine")}</p>
				</div>
			)}
		</div>
	);
}
