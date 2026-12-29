import { t } from "../i18n";

/**
 * Data credits (wording fixed by public/data/SOURCES.md and, for the
 * map-detail sources, orchestrator/CONTRACTS-DETAIL.md §11). `compact`
 * swaps the full list for the one-line summary; the full wording stays on
 * the suburb page, in the phone sheet and under a selected suburb. Both
 * forms name OpenStreetMap contributors and the Department of Transport
 * and Planning (the GTFS lines).
 */
export function Credits({ titled = false, compact = false }: { titled?: boolean; compact?: boolean }) {
	return (
		<div className="u-credits">
			{titled && <h2 className="u-eyebrow">{t("credits.title")}</h2>}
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
				</>
			)}
		</div>
	);
}
