import { useEffect, useId, useState } from "react";
import type { SuburbContent } from "../core/contracts";
import { useSelection } from "../core/store";
import { t } from "../i18n";
import { loadContent, placeholderContent } from "./content";
import { Credits } from "./Credits";
import { fieldText } from "./fields";
import { SuburbPreview } from "./SuburbPreview";
import type { SuburbMeta } from "./suburbs";

/**
 * Phone-first bottom sheet (SPEC): a collapsed peek with the suburb name
 * and guide line; tap the toggle to expand the full preview and credits.
 * Expanded with a suburb, the header leaves the name and guide line to
 * the preview (each shown once); expanded with nothing selected it keeps
 * the app intro, and the labels describe the intro, not suburb details.
 */
export function BottomSheet({
	suburbs,
	expanded,
	onToggle,
}: {
	suburbs: SuburbMeta[];
	expanded: boolean;
	onToggle: (next: boolean) => void;
}) {
	const hoveredId = useSelection((s) => s.hoveredId);
	const selectedId = useSelection((s) => s.selectedId);
	const id = hoveredId ?? selectedId;
	const meta = id !== null ? suburbs.find((s) => s.suburbId === id) : undefined;
	const [content, setContent] = useState<SuburbContent | null>(null);
	const bodyId = useId();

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

	const guideText = meta !== undefined ? fieldText((content ?? placeholderContent(meta.suburbId)).guideLine).text : "";
	/* Empty state: nothing is selected, so the sheet holds the guide's
	   intro, not suburb details — the labels say so. */
	const toggleLabel = expanded
		? t(meta !== undefined ? "sheet.collapse" : "sheet.collapseEmpty")
		: t(meta !== undefined ? "sheet.expand" : "sheet.expandEmpty");
	/* Expanded with a suburb: the preview body carries the name and guide
	   line, so the header drops them instead of showing each twice. */
	const showPeek = !expanded || meta === undefined;

	return (
		<section className="u-sheet" data-testid="bottom-sheet" data-expanded={expanded}>
			<span className="u-sheet-grabber" aria-hidden="true" />
			<button
				type="button"
				className="u-sheet-toggle"
				aria-expanded={expanded}
				aria-controls={bodyId}
				aria-label={toggleLabel}
				onClick={() => onToggle(!expanded)}
			>
				{showPeek && (
					<>
						<span className="u-sheet-title">{meta !== undefined ? meta.name : t("app.name")}</span>
						<span className="u-sheet-sub">
							{meta !== undefined ? guideText : t("home.tagline")}
						</span>
					</>
				)}
				<svg className="u-chevron" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
					<path
						d="M3 6l5 5 5-5"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.8"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</svg>
			</button>
			{/* Collapsed peek: the map's own attribution control is hidden behind
			    the sheet on phones, so the licences stay visible here (full wording
			    in the expanded body). */}
			{!expanded && <p className="u-sheet-credit">{t("credits.summary")}</p>}
			<div id={bodyId} className="u-sheet-body" hidden={!expanded}>
				{meta !== undefined ? (
					<SuburbPreview meta={meta} content={content ?? placeholderContent(meta.suburbId)} />
				) : (
					<p className="u-small">{t("home.hint")}</p>
				)}
				<Credits />
			</div>
		</section>
	);
}
