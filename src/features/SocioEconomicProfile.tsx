import { useId, useState } from "react";
import { t } from "../i18n";
import { seifaView, useSeifa } from "./seifa";

/** One star, filled by `fraction` (0, 0.5 or 1) via a clipped overlay. */
function Star({ fraction }: { fraction: number }) {
	return (
		<span className="u-star" aria-hidden="true">
			<span className="u-star-empty">★</span>
			{fraction > 0 && (
				<span className="u-star-fill" style={{ inlineSize: `${fraction * 100}%` }}>
					★
				</span>
			)}
		</span>
	);
}

export function Stars({ stars }: { stars: number }) {
	return (
		<span className="u-stars" aria-hidden="true">
			{[1, 2, 3, 4, 5].map((position) => (
				<Star key={position} fraction={Math.max(0, Math.min(1, stars - (position - 1)))} />
			))}
		</span>
	);
}

/**
 * The socio-economic profile row (owner-approved Option A): label and
 * subtitle on the left, stars on the right, directly under the suburb
 * name/guide line — never inside the Rent tile and never naked stars.
 * The ⓘ disclosure carries the how-to-read wording and source.
 * Missing ABS score: an honest "Not available", no stars.
 */
export function SocioEconomicProfile({ suburbId }: { suburbId: string }) {
	const data = useSeifa();
	const [open, setOpen] = useState(false);
	const bodyId = useId();
	const view = seifaView(data, suburbId);
	return (
		<div className="u-seifa" data-testid="socio-economic-profile">
			<div className="u-seifa-row">
				<div className="u-seifa-label">
					<span className="u-seifa-title">
						{t("seifa.label")}
						<button
							type="button"
							className="u-seifa-info"
							aria-expanded={open}
							aria-controls={bodyId}
							aria-label={t("seifa.infoLabel")}
							onClick={() => setOpen(!open)}
						>
							<span className="u-info-icon" aria-hidden="true">
								i
							</span>
						</button>
					</span>
					<span className="u-seifa-subtitle">{t("seifa.subtitle")}</span>
				</div>
				{view !== null ? (
					<div className="u-seifa-score" role="img" aria-label={view.ariaLabel}>
						<Stars stars={view.stars} />
						<span className="u-seifa-score-line" aria-hidden="true">
							{view.scoreLine}
						</span>
						<span className="u-seifa-band" aria-hidden="true">
							{view.bandLine}
						</span>
					</div>
				) : (
					<span className="u-seifa-missing">{data === null ? "…" : t("seifa.notAvailable")}</span>
				)}
			</div>
			<div id={bodyId} hidden={!open} className="u-seifa-howto">
				<p>{t("seifa.howToRead")}</p>
				<p>
					{data !== null ? (
						<a href={data.source} rel="noreferrer" target="_blank">
							{t("seifa.sourceLine")}
						</a>
					) : (
						t("seifa.sourceLine")
					)}
				</p>
			</div>
		</div>
	);
}
