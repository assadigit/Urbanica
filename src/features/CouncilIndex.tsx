import { useId, useMemo, useState } from "react";
import { Chevron } from "../design/Chevron";
import { t } from "../i18n";
import { useCouncilSelection } from "../core/store";
import { filterCouncils, type CouncilEntry } from "./scope";

/**
 * The council index (orchestrator/CONTRACTS.md §6): a searchable list of
 * the councils in `lgas.geojson`. Choosing an entry asks the map to fit
 * that LGA by dispatching `urbanica:fly-to-lga` on `window` (Agent B
 * listens); the selection store is untouched. Hidden entirely while the
 * index is empty, so a missing file leaves no dead control behind.
 *
 * Rows are native buttons (Tab, Enter and Space all work) at least
 * 44 px tall on every viewport; the filter narrows the list so the
 * complete index stays reachable without scrolling.
 */
export function CouncilIndex({
	councils,
	onPick,
}: {
	councils: CouncilEntry[];
	/** Called after the fly-to event, e.g. so the phone sheet can get out of the way. */
	onPick?: (lgaId: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const bodyId = useId();
	const selectedLgaId = useCouncilSelection((s) => s.selectedLgaId);
	const results = useMemo(() => filterCouncils(councils, query), [councils, query]);

	if (councils.length === 0) return null;

	const pick = (lgaId: string) => {
		// the pick selects the council; the map's focus camera and blue
		// polygon highlight derive from the same store value
		// (src/map/CouncilSelection.tsx, FeatureStateSync.tsx)
		useCouncilSelection.getState().selectLga(lgaId);
		onPick?.(lgaId);
	};

	return (
		<div className="u-disclosure" data-testid="council-index">
			<button
				type="button"
				className="u-disclosure-toggle"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(!open)}
			>
				<span>{t("councils.titleCount", { count: councils.length })}</span>
				<Chevron className="u-chevron" />
			</button>
			<div id={bodyId} className="u-disclosure-body" hidden={!open}>
				<input
					type="search"
					className="u-filter"
					aria-label={t("councils.filter")}
					placeholder={t("councils.filterPlaceholder")}
					autoComplete="off"
					spellCheck={false}
					value={query}
					onChange={(event) => setQuery(event.target.value)}
				/>
				{query.trim().length > 0 && results.length === 0 && (
					<p className="u-small u-no-results" role="status">
						{t("councils.noMatch", { query: query.trim() })}
					</p>
				)}
				<ul
					className="u-list"
					// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
					role="list"
				>
					{results.map((council) => (
						<li key={council.lgaId}>
							<button
								type="button"
								className="u-list-item"
								data-lga-id={council.lgaId}
								aria-label={t("councils.show", { name: council.name })}
								aria-current={selectedLgaId === council.lgaId ? "true" : undefined}
								onClick={() => pick(council.lgaId)}
							>
								<span className="u-list-name">{council.name}</span>
								<span className="u-list-sub">{council.officialName}</span>
							</button>
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}
