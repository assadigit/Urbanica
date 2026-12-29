import type { ReactNode } from "react";
import "./media.css";
import { Attached, FactsCredit, lineBudget, QuickFacts } from "./QuickFacts";
import { PhotoPlaceholder, SuburbPhoto } from "./SuburbPhoto";
import { COMPACT_LINE_BUDGET, hasFactsText, mt } from "./strings";
import { useCompactFit } from "./useCompactFit";
import type { MediaVariant } from "./useMediaLayout";
import { useMediaLayout } from "./useMediaLayout";
import { useMedia } from "./useMedia";

export type SuburbMediaProps = {
	/** The suburb's `suburbId` (lowercase name with hyphens). */
	suburbId: string;
	/** D's compact panel (short desktop window): only the first fact line. */
	compact?: boolean;
	/** The suburb full page: the large photo and its placeholder band. */
	page?: boolean;
};

/**
 * Quick facts and photo for one suburb (Google-Maps style), one block
 * with four faces (Agent F, src/media). This is the lazy implementation
 * behind the `SuburbMedia` wrapper that D's files import; it carries
 * the code, the data loading and media.css, none of which is in the
 * critical bundle — nothing of the feature loads when a page opens.
 *
 * Faces — measured constraints, see docs/progress/F.md:
 *  - page    (780 px column): the two fact lines, a 2.2 / 1 photo, credit.
 *  - banner  (phone sheet, ≤ 768 px): the same, lazy photo, no placeholder.
 *  - panel   (desktop panel ≥ 881 px tall): a full-width 3 / 1 photo
 *            under the suburb name (the shape the owner drew on
 *            30 December 2026; the 52 px thumbnail was "very small"),
 *            the two fact lines under it, then the credit line — the
 *            panel scrolls below the tiles in the shortest windows
 *            (measured in docs/progress/F.md).
 *  - compact (short desktop windows): only the first fact line with its
 *            credit inline — 28.8 px when it wraps to two lines; when that
 *            pushes D's "Read the full guide" button out of the panel (on
 *            main since the official rent tile's year line, 29 December
 *            2026: 8 px of slack at a 620 px window), one line (14.4 px),
 *            then nothing — see useCompactFit.
 *
 * Nothing shows while the files load or when the suburb has neither facts
 * nor a photo, so D's layout never shifts for a missing block. Both files
 * load here, on first mount — never at page open.
 */
export default function SuburbMediaBlock({
	suburbId,
	compact = false,
	page = false,
}: SuburbMediaProps) {
	const layout = useMediaLayout();
	const { facts, photo, loading } = useMedia(suburbId);
	const variant: MediaVariant = page
		? "page"
		: layout === "banner"
			? "banner"
			: compact
				? "compact"
				: "panel";
	/* The compact face steps down (two lines → one line → nothing) until D's
	   guide button is back inside the panel; measured before paint. */
	const fit = useCompactFit(variant === "compact" && !loading, suburbId);
	/* Facts with nothing to say (no LGA, postcodes, population or area —
	   distanceKm 0 without a direction) count as no facts, under the same
	   first-line budget the variant renders with. */
	const lines =
		facts !== null && hasFactsText(facts, lineBudget(variant)) ? facts : null;
	if (loading) return null;
	if (variant === "compact" && lines === null) return null;
	if (lines === null && photo === null) return null;
	/* Step 2 of the compact fit: nothing fits — an empty, hidden root, so
	   the hook keeps the panel for a later resize. */
	const hidden = variant === "compact" && fit.step === 2;

	/* One credit line under every photo (the credit must stay visible):
	   "Photo: <artist> · Wikimedia Commons · <licence>" with the Commons
	   file page and the licence as links, then "Facts: Wikipedia" when the
	   facts show. New tab like D's other source links. Line breaking
	   (seen in the browser: "CC BY-SA" / "2.0" split across lines, and a
	   bare " · " ending one): each separator is Attached to the link it
	   introduces — its leading space is the break point, "· " and the link
	   travel together — and media.css keeps every link on one line, so
	   "Wikimedia Commons" and the licence never break inside while a long
	   artist name may wrap between its own words. */
	let credit: ReactNode = null;
	if (variant !== "compact" && (photo !== null || lines !== null)) {
		credit = (
			<p className="u-media-credit">
				{photo !== null && (
					<>
						{mt("credit.photo", { artist: photo.artist })}
						<Attached>
							<a href={photo.page} rel="noreferrer" target="_blank">
								{mt("credit.commons")}
							</a>
						</Attached>
						<Attached>
							<a href={photo.licenceUrl} rel="noreferrer" target="_blank">
								{photo.licence}
							</a>
						</Attached>
					</>
				)}
				{lines !== null &&
					(photo !== null ? (
						<Attached>
							<FactsCredit source={lines.source} />
						</Attached>
					) : (
						<FactsCredit source={lines.source} />
					))}
			</p>
		);
	}

	return (
		<div
			className="u-media"
			data-testid="suburb-media"
			data-variant={variant}
			data-fit={variant === "compact" ? fit.step : undefined}
			ref={fit.ref}
			hidden={hidden || undefined}
		>
			{/* Panel: the photo banner first (the shape the owner drew), then the facts. */}
			{variant === "panel" && photo !== null && (
				<SuburbPhoto photo={photo} variant="panel" />
			)}
			{variant === "panel" && lines !== null && (
				<QuickFacts facts={lines} variant="panel" />
			)}
			{/* Compact: the first fact line with its credit inline, nothing else —
			    one line when the two-line block does not fit (useCompactFit). */}
			{variant === "compact" && lines !== null && fit.step < 2 && (
				<QuickFacts
					facts={lines}
					variant="compact"
					budget={fit.step === 1 ? COMPACT_LINE_BUDGET : undefined}
				/>
			)}
			{(variant === "banner" || variant === "page") && (
				<>
					{lines !== null && <QuickFacts facts={lines} variant={variant} />}
					{photo === null ? (
						variant === "page" && <PhotoPlaceholder />
					) : (
						<SuburbPhoto photo={photo} variant={variant} />
					)}
				</>
			)}
			{credit}
		</div>
	);
}
