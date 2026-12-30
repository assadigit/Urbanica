import { useId, useState } from "react";
import { t } from "../i18n";

/**
 * Data credits, collapsed behind an information disclosure by default
 * (owner request: the lengthy source list must not fill the sidebar).
 * The full wording stays one tap away for the licences.
 */
export function Credits({ titled = false, compact = false }: { titled?: boolean; compact?: boolean }) {
	const [open, setOpen] = useState(false);
	const bodyId = useId();
	return (
		<div className="u-credits-info">
			<button type="button" className="u-credits-info-toggle" aria-expanded={open} aria-controls={bodyId} aria-label={t("credits.info")} onClick={() => setOpen(!open)}>
				<span className="u-info-icon" aria-hidden="true">i</span>
				<span>{titled ? t("credits.title") : t("credits.info")}</span>
			</button>
			<div id={bodyId} hidden={!open}>
				<div className="u-credits">
					{compact ? (
						<p className="u-credit-line">{t("credits.summary")}</p>
					) : (
						<>
							<p>{t("credits.vicmap")}</p>
							<p>{t("credits.lga")}</p>
							<p>{t("credits.centreMarkers")}</p>
							<p>{t("credits.centreAnchors")}</p>
							<p>{t("credits.osm")}</p>
							<p>{t("credits.gtfs")}</p>
							<p>{t("credits.curated")}</p>
							<p>{t("credits.cbdExtent")}</p>
							<p>{t("credits.seifa")}</p>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
