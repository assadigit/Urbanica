import { useEffect, useState } from "react";
import type { SuburbContent } from "../core/contracts";
import { useSelection } from "../core/store";
import { t } from "../i18n";
import { Credits } from "./Credits";
import { loadContent, placeholderContent } from "./content";
import { ScopeCard } from "./ScopeCard";
import type { ScopeData } from "./scope";
import { SuburbPreview } from "./SuburbPreview";
import type { SuburbMeta } from "./suburbs";
import { useCompactPanel } from "./useCompactPanel";

/**
 * Floating left panel: a calm intro and the scope card (map key, council
 * index, key centres, methodology), or a hovered/locked suburb preview
 * with the scope card collapsed to its title row beneath it.
 */
export function PreviewPanel({ suburbs, scope }: { suburbs: SuburbMeta[]; scope: ScopeData }) {
	const compact = useCompactPanel();
	const hoveredId = useSelection((s) => s.hoveredId);
	const selectedId = useSelection((s) => s.selectedId);
	const select = useSelection((s) => s.select);
	const id = hoveredId ?? selectedId;
	const meta = id !== null ? suburbs.find((s) => s.suburbId === id) : undefined;
	const [content, setContent] = useState<SuburbContent | null>(null);

	useEffect(() => {
		if (meta === undefined) {
			setContent(null);
			return;
		}
		let live = true;
		loadContent(meta.suburbId).then((loaded) => {
			if (live) setContent(loaded);
		});
		return () => {
			live = false;
		};
	}, [meta]);

	const intro = meta === undefined;

	return (
		<aside
			className={compact ? "u-panel u-panel-compact" : "u-panel"}
			data-testid="preview-panel"
		>
			{/* Only the suburb content is a live region: the scope card below
			    it must not be re-announced when the hovered suburb changes. */}
			<div aria-live="polite">
				{intro ? (
					<div className="u-intro">
						<p className="u-eyebrow">{t("home.eyebrow")}</p>
						<h2 className="u-intro-title">{t("home.tagline")}</h2>
						<p className="u-small">{t("home.hint")}</p>
						{suburbs.length > 0 && <p className="u-small">{t("home.count", { count: suburbs.length })}</p>}
					</div>
				) : (
					<>
						<SuburbPreview
							meta={meta}
							content={content ?? placeholderContent(meta.suburbId)}
							onClose={selectedId === meta.suburbId ? () => select(null) : undefined}
							compact={compact}
						/>
						<Credits compact={compact} />
					</>
				)}
			</div>
			{/* Remounted per state so the card opens at the opening view and
			    starts collapsed once a suburb shows. */}
			<ScopeCard key={intro ? "intro" : "suburb"} scope={scope} defaultOpen={intro} />
		</aside>
	);
}
