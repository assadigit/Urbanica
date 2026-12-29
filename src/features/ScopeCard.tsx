import { useId, useState } from "react";
import { Chevron } from "../design/Chevron";
import { t } from "../i18n";
import { CouncilIndex } from "./CouncilIndex";
import { KeyCentres } from "./KeyCentres";
import { Methodology } from "./Methodology";
import type { ScopeData } from "./scope";

/**
 * The scope card (orchestrator/CONTRACTS.md §6, spec §9.5): the council
 * index, the key-centres list and the methodology, in that order, in the
 * left panel (the phone's bottom sheet). The map key that used to open the
 * card is now the floating map legend (MapLegend, rendered once by the
 * shell at the map's bottom-right — docs/MAP-INTERACTION-AND-LEGEND-SPEC.md
 * §5); the two never both draw it.
 */
export function ScopeCard({
	scope,
	defaultOpen = true,
	onPickLga,
	onPickCentre,
}: {
	scope: ScopeData;
	/** Open at the opening view; collapsed to its title row once a suburb shows. */
	defaultOpen?: boolean;
	onPickLga?: (lgaId: string) => void;
	onPickCentre?: (centreId: string) => void;
}) {
	const [open, setOpen] = useState(defaultOpen);
	const bodyId = useId();

	return (
		<section className="u-scope" data-testid="scope-card" data-open={open}>
			<button
				type="button"
				className="u-disclosure-toggle u-scope-toggle"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(!open)}
			>
				<span className="u-eyebrow">{t("scope.toolsTitle")}</span>
				<Chevron className="u-chevron" />
			</button>
			<div id={bodyId} className="u-scope-body" hidden={!open}>
				<div className="u-scope-tools">
					<CouncilIndex councils={scope.councils} onPick={onPickLga} />
					<KeyCentres centres={scope.centres} onPick={onPickCentre} />
					<Methodology generatedAt={scope.generatedAt} localities={scope.localities} covered={scope.covered} />
				</div>
			</div>
		</section>
	);
}
