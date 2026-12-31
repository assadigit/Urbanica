import { useId, useState } from "react";
import { t } from "../i18n";

/**
 * Data credits, collapsed behind an information disclosure by default
 * (owner request: the lengthy source list must not fill the sidebar).
 * The full wording stays one tap away for the licences — the map-detail
 * round's set (orchestrator/CONTRACTS-DETAIL.md §11: Vicmap, the activity
 * centres and anchors, the transit lines, OpenStreetMap and the DTP GTFS
 * licence, the CBD extent) in the disclosure form.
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
							<p>{t("credits.transit")}</p>
							<p>{t("credits.osm")}</p>
							<p>{t("credits.gtfs")}</p>
							<p>{t("credits.cbdExtent")}</p>
							<p>{t("credits.seifa")}</p>
							<p>{t("credits.landUse")}</p>
							<p>{t("credits.walkability")}</p>
						<p>{t("credits.landmarks")}</p>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
