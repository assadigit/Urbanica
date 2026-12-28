import { t } from "../i18n";

/** Data credits (wording fixed by public/data/SOURCES.md). */
export function Credits({ titled = false }: { titled?: boolean }) {
	return (
		<div className="u-credits">
			{titled && <h2 className="u-eyebrow">{t("credits.title")}</h2>}
			<p>{t("credits.vicmap")}</p>
			<p>{t("credits.osm")}</p>
		</div>
	);
}
