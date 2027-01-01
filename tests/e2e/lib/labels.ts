/**
 * Overlay-label reads (CONTRACTS-DETAIL §6.1, §12 "Labels"): which labels
 * are shown, their texts and boxes, and every overlap between two
 * different visible overlay labels.
 *
 * Split from tests/e2e/helpers.ts (the A6 helpers reorganisation, PR 1);
 * helpers.ts stays the barrel every spec imports, so no spec changes.
 */
import type { Page } from "@playwright/test";
import { labelOverlaps, visibleLabels } from "../../../scripts/e2e/lib/dom.mjs";

/** Every overlay label class the collision registry knows (src/map/overlay.ts and the passes that use it). */
export const OVERLAY_LABELS = [
	".lga-label",
	".suburb-label",
	".centre-label",
	".precinct-label",
	".cbd-callout",
	".park-label",
	".water-label",
	".station-label",
	".landmark-label",
	".shopping-label",
	".street-label",
] as const;

/** The detail set's named labels: the ones that must never overlap another overlay label. */
export const DETAIL_LABELS = [
	".landmark-label",
	".station-label",
	".shopping-label",
] as const;

export type LabelBox = {
	text: string;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
};
export type LabelOverlap = {
	a: { cls: string; text: string };
	b: { cls: string; text: string };
	area: number;
};

/** The labels of a selector that are shown now (display not "none", with a box). */
export const labels = async (
	page: Page,
	selector: string,
): Promise<LabelBox[]> =>
	(await page.evaluate(visibleLabels, selector)) as LabelBox[];

/** Their texts. */
export const labelTexts = async (page: Page, selector: string) =>
	(await labels(page, selector)).map((label) => label.text);

/** Every overlap between two different visible overlay labels, each pair once. */
export const overlaps = async (
	page: Page,
	selectors: readonly string[] = OVERLAY_LABELS,
): Promise<LabelOverlap[]> =>
	(await page.evaluate(labelOverlaps, [...selectors])) as LabelOverlap[];

/** Overlaps in which at least one side is a detail name (landmark, station, shopping). */
export const detailLabelOverlaps = (all: LabelOverlap[]) =>
	all.filter((pair) =>
		[pair.a.cls, pair.b.cls].some((cls) =>
			DETAIL_LABELS.includes(`.${cls}` as never),
		),
	);

/** Overlaps in which one side is a street name and the other any other overlay label. */
export const streetLabelOverlaps = (all: LabelOverlap[]) =>
	all.filter(
		(pair) =>
			(pair.a.cls === "street-label") !== (pair.b.cls === "street-label"),
	);
