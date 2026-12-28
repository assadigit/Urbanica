import { useEffect, useId, useRef, useState } from "react";
import type { SuburbContent } from "../core/contracts";
import { useSelection } from "../core/store";
import { t } from "../i18n";
import { Chevron } from "../design/Chevron";
import { loadContent, placeholderContent } from "./content";
import { Credits } from "./Credits";
import { fieldText } from "./fields";
import { ScopeCard } from "./ScopeCard";
import type { ScopeData } from "./scope";
import { SuburbPreview } from "./SuburbPreview";
import type { SuburbMeta } from "./suburbs";

/**
 * Phone-first bottom sheet (SPEC): a collapsed peek with the suburb name
 * and guide line; tap the toggle to expand the full preview and credits.
 * Expanded with a suburb, the header leaves the name and guide line to
 * the preview (each shown once); expanded with nothing selected it keeps
 * the guide's intro, and the labels describe the intro, not suburb
 * details. The empty state's body carries the scope card (CONTRACTS §6):
 * the map key, the council index, the key-centres list and the
 * methodology. Its collapsed peek names the coverage ("Metropolitan
 * Melbourne") rather than repeating the wordmark already in the header.
 */
export function BottomSheet({
	suburbs,
	scope,
	expanded,
	onToggle,
}: {
	suburbs: SuburbMeta[];
	scope: ScopeData;
	expanded: boolean;
	onToggle: (next: boolean) => void;
}) {
	const hoveredId = useSelection((s) => s.hoveredId);
	const selectedId = useSelection((s) => s.selectedId);
	const id = hoveredId ?? selectedId;
	const meta = id !== null ? suburbs.find((s) => s.suburbId === id) : undefined;
	const [content, setContent] = useState<SuburbContent | null>(null);
	const bodyId = useId();
	const toggleRef = useRef<HTMLButtonElement>(null);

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

	/* Choosing a council or centre flies the map there (CONTRACTS §6
	   events); the expanded sheet would cover the result, so it returns
	   to its peek and focus moves to the toggle — the row that was just
	   pressed is inside the now-hidden body. */
	const afterPick = () => {
		onToggle(false);
		toggleRef.current?.focus();
	};

	return (
		<section className="u-sheet" data-testid="bottom-sheet" data-expanded={expanded}>
			<span className="u-sheet-grabber" aria-hidden="true" />
			<button
				ref={toggleRef}
				type="button"
				className="u-sheet-toggle"
				aria-expanded={expanded}
				aria-controls={bodyId}
				aria-label={toggleLabel}
				onClick={() => onToggle(!expanded)}
			>
				{showPeek && (
					<>
						<span className="u-sheet-title">{meta !== undefined ? meta.name : t("home.eyebrow")}</span>
						<span className="u-sheet-sub">
							{meta !== undefined ? guideText : t("home.tagline")}
						</span>
					</>
				)}
				<Chevron className="u-chevron" />
			</button>
			{/* Collapsed peek: the map's own attribution control is hidden behind
			    the sheet on phones, so the licences stay visible here (full wording
			    in the expanded body). */}
			{!expanded && <p className="u-sheet-credit">{t("credits.summary")}</p>}
			<div id={bodyId} className="u-sheet-body" hidden={!expanded}>
				{meta !== undefined ? (
					<>
						<SuburbPreview meta={meta} content={content ?? placeholderContent(meta.suburbId)} />
						<ScopeCard
							key="suburb"
							scope={scope}
							defaultOpen={false}
							onPickLga={afterPick}
							onPickCentre={afterPick}
						/>
					</>
				) : (
					<>
						<p className="u-small">{t("home.hint")}</p>
						<ScopeCard key="intro" scope={scope} onPickLga={afterPick} onPickCentre={afterPick} />
					</>
				)}
				<Credits />
			</div>
		</section>
	);
}
