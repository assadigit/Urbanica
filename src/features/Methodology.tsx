import { useId, useState } from "react";
import { Chevron } from "../design/Chevron";
import { t } from "../i18n";

/**
 * "Data & methodology" (spec §2.2 wording, §14 "accurate and traceable"):
 * how the coverage perimeter was derived, what a locality is and is not,
 * when the boundary data was built (metadata.json `generatedAt`), and
 * that context overlays declare official versus indicative geometry.
 * "Locality" is the term here; "suburb" stays in the search copy.
 */
export function Methodology({
	generatedAt,
	localities,
	covered,
}: {
	generatedAt: string | null;
	localities: number | null;
	covered: boolean;
}) {
	const [open, setOpen] = useState(false);
	const bodyId = useId();

	return (
		<div className="u-disclosure" data-testid="methodology">
			<button
				type="button"
				className="u-disclosure-toggle"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(!open)}
			>
				<span>{t("methodology.title")}</span>
				<Chevron className="u-chevron" />
			</button>
			<div id={bodyId} className="u-disclosure-body u-methodology" hidden={!open}>
				<p>{covered ? t("methodology.perimeter") : t("methodology.perimeterUncounted")}</p>
				<p>{localities !== null ? t("methodology.localityCount", { count: localities }) : t("methodology.localities")}</p>
				<p>{t("methodology.context")}</p>
				{/* Map-detail round (spec §1, §8): the street, transit, park and
				    shop detail's sources and refresh cadence. */}
				<p>{t("methodology.detail")}</p>
				{generatedAt !== null && <p>{t("methodology.generated", { date: generatedAt })}</p>}
			</div>
		</div>
	);
}
