import { useId, useState } from "react";
import { Chevron } from "../design/Chevron";
import { t } from "../i18n";
import { theme } from "../map/theme";
import { flyToCentre, type KeyCentre } from "./scope";
import { Swatch } from "../design/Swatch";

/**
 * The key-centres list (orchestrator/CONTRACTS.md §6): the accessible
 * companion to the map's strategic-centre markers, for narrow viewports
 * where the labels are decluttered. Choosing an entry dispatches
 * `urbanica:fly-to-centre` on `window` (Agent B fits the view); the
 * selection store is untouched. Existing and future centres are told
 * apart by their text, never by the marker colour alone (UI laws §7).
 * Hidden while the list is empty.
 */
export function KeyCentres({
	centres,
	onPick,
}: {
	centres: KeyCentre[];
	/** Called after the fly-to event, e.g. so the phone sheet can get out of the way. */
	onPick?: (centreId: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const bodyId = useId();

	if (centres.length === 0) return null;

	const pick = (centreId: string) => {
		flyToCentre(centreId);
		onPick?.(centreId);
	};

	return (
		<div className="u-disclosure" data-testid="key-centres">
			<button
				type="button"
				className="u-disclosure-toggle"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(!open)}
			>
				<span>{t("centres.titleCount", { count: centres.length })}</span>
				<Chevron className="u-chevron" />
			</button>
			<ul
				id={bodyId}
				className="u-list"
				// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
				role="list"
				hidden={!open}
			>
				{centres.map((centre) => (
					<li key={centre.centreId}>
						<button
							type="button"
							className="u-list-item"
							data-centre-id={centre.centreId}
							data-status={centre.status}
							aria-label={t("centres.show", { name: centre.name })}
							onClick={() => pick(centre.centreId)}
						>
							<span className="u-list-name">{centre.name}</span>
							<span className="u-list-sub">
								{centre.status === "future" ? (
									<Swatch kind="centre-future" color={theme.centreFuture} />
								) : (
									<Swatch kind="centre" color={theme.centreDot} />
								)}
								{centre.status === "future" ? t("centres.future") : t("centres.existing")}
							</span>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}
