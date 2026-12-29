import type { ReactNode } from "react";
import type { SuburbFacts } from "./schema";
import type { MediaVariant } from "./useMediaLayout";
import {
	locationLine,
	type LocationOptions,
	NARROW_LINE_BUDGET,
	SEPARATOR,
	smallLine,
	mt,
} from "./strings";

/** "Facts: Wikipedia" — the credit link to the article the facts come from. */
export function FactsCredit({ source }: { source: string }) {
	return (
		<a href={source} rel="noreferrer" target="_blank">
			{mt("credit.facts")}
		</a>
	);
}

/** The separator without its leading space: "· ", which travels with what follows it. */
const DOT = SEPARATOR.slice(1);

/**
 * A " · " separator attached to what follows it (seen in the browser: a bare
 * " · " ended a line with "Facts: Wikipedia" starting the next, and
 * wrapping the whole separator made the credit one unbreakable, overflowing
 * line). The separator's leading space stays outside as the line's break
 * point — at a line end it is simply not rendered — while "· " and the
 * content travel together inside one .u-media-nowrap span (media.css).
 */
export function Attached({ children }: { children: ReactNode }) {
	return (
		<>
			{" "}
			<span className="u-media-nowrap">
				{DOT}
				{children}
			</span>
		</>
	);
}

/**
 * The first fact line's length budget per variant: the narrow ones (the
 * 304 px panel and compact, where the line has two short lines to fit)
 * keep every part only while the line stays within it; the banner and the
 * page show every part. SuburbMediaBlock tests "has the suburb anything
 * to show" with the same budget, so the credit never appears without a
 * fact.
 */
export function lineBudget(variant: MediaVariant): LocationOptions | undefined {
	return variant === "panel" || variant === "compact"
		? NARROW_LINE_BUDGET
		: undefined;
}

/**
 * The two quick-fact lines, right under the suburb name. Every variant
 * shows "11 km south-east of the city · City of Bayside · Postcode 3186"
 * and "23,252 people (2021 census) · 8.2 km²" — only the parts the data
 * has, so a suburb with fewer facts gets a shorter line, never a dangling
 * " · ". In thumb and compact a part that would push the first line past
 * the budget (75 characters) is skipped whole: a multi-LGA string such as
 * "City of Banyule, City of Darebin, City of Whittlesea" gives way to the
 * postcode. The compact variant (short desktop windows) has room for the
 * first line alone, with its credit inline at the end, and falls back to
 * the second line when the first has nothing left. No heading: D's page
 * keeps the suburb name as its only h1.
 */
export function QuickFacts({
	facts,
	variant,
	budget,
}: {
	facts: SuburbFacts;
	variant: MediaVariant;
	/** Replaces the variant's own first-line budget (the compact face's one-line fallback). */
	budget?: LocationOptions;
}) {
	const line = locationLine(facts, budget ?? lineBudget(variant));
	if (variant === "compact") {
		/* Two lines at the 312 px panel width: the location string plus
		   " · Facts: Wikipedia" wraps to two lines and never gets a third;
		   the separator travels with its link so it never ends a line alone. */
		const text = line === "" ? smallLine(facts) : line;
		return (
			<p className="u-media-facts">
				{text}
				{text !== "" ? (
					<Attached>
						<FactsCredit source={facts.source} />
					</Attached>
				) : (
					<FactsCredit source={facts.source} />
				)}
			</p>
		);
	}
	const small = smallLine(facts);
	return (
		<>
			{line !== "" && <p className="u-media-facts">{line}</p>}
			{small !== "" && <p className="u-media-facts-small">{small}</p>}
		</>
	);
}
