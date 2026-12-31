import { useEffect, useState } from "react";
import { z } from "zod";
import { fetchDataJson } from "../core/loader";
import { t } from "../i18n";

export { useWalkabilityLayer } from "./choropleth";

/**
 * Walkability: the Urbanica Walkability 2026 index by suburb
 * (public/data/walkability.json, built by
 * scripts/data/build-walkability.mjs). Urbanica's own transparent
 * index from open data — daily destinations within an 800 m network
 * walk, street connectivity, public transport, residential density
 * and park access, measured at ABS SA1 sample points and weighted by
 * 2021 Census population. Not Walk Score, not Australian Urban
 * Observatory data. Absolute bands (80+ Exceptionally walkable …
 * below 35 Car-reliant); stars are the nearest half of score/20.
 * Suburbs with too few residents to rate honestly say so.
 */
export const WALKABILITY_DATA_PATH = "/data/walkability.json";

export const WALKABILITY_GRADES = [
	"Exceptionally walkable",
	"Very walkable",
	"Walkable",
	"Limited walkability",
	"Car-reliant",
] as const;
export type WalkabilityGrade = (typeof WALKABILITY_GRADES)[number];

const componentsSchema = z.object({
	destinations: z.number().min(0).max(100),
	connectivity: z.number().min(0).max(100),
	transport: z.number().min(0).max(100),
	density: z.number().min(0).max(100),
	park: z.number().min(0).max(100),
});

const ratedEntry = z.object({
	score: z.number().min(0).max(100),
	grade: z.enum(WALKABILITY_GRADES),
	stars: z.number().min(0.5).max(5),
	components: componentsSchema,
	population: z.number().int().nonnegative(),
});
const notRatedEntry = z.object({
	notRated: z.literal(true),
	population: z.number().int().nonnegative(),
});

export const walkabilityData = z.object({
	measure: z.literal("Urbanica Walkability 2026"),
	version: z.number().int().positive(),
	generated: z.iso.datetime(),
	method: z.string(),
	weights: componentsSchema,
	bands: z.array(z.object({ min: z.number(), grade: z.enum(WALKABILITY_GRADES) })),
	categories: z.record(z.string(), z.string()),
	inputs: z.object({
		openStreetMap: z.object({ source: z.string(), build: z.string(), licence: z.string() }),
		vicmapFeaturesOfInterest: z.object({
			source: z.string(),
			retrieved: z.iso.datetime(),
			licence: z.string(),
		}),
		gtfs: z.object({
			source: z.string(),
			downloaded: z.iso.datetime(),
			representativeWednesday: z.string(),
			licence: z.string(),
		}),
		absSa1: z.object({
			source: z.string(),
			geography: z.string(),
			retrieved: z.iso.datetime(),
			licence: z.string(),
		}),
	}),
	coverage: z.object({
		rated: z.number().int().nonnegative(),
		total: z.number().int().positive(),
	}),
	notRated: z.array(z.string()),
	suburbs: z.record(z.string(), z.union([ratedEntry, notRatedEntry])),
});
export type WalkabilityData = z.infer<typeof walkabilityData>;
export type WalkabilityEntry = WalkabilityData["suburbs"][string];
export type WalkabilityComponents = z.infer<typeof componentsSchema>;

/**
 * Five absolute bands, palest to darkest purple — distinct from the
 * socio-economic teal and the land-use sand/amber.
 */
export const WALKABILITY_BANDS = [
	{ min: 0, grade: "Car-reliant", color: "#efeaf7" },
	{ min: 35, grade: "Limited walkability", color: "#d6c9ec" },
	{ min: 50, grade: "Walkable", color: "#b294dd" },
	{ min: 65, grade: "Very walkable", color: "#7e57c2" },
	{ min: 80, grade: "Exceptionally walkable", color: "#4a2a85" },
] as const;

/** Fill for suburbs with too few residents to rate: neutral grey. */
export const WALKABILITY_NOT_RATED_COLOR = "#e8e8e8";

/** Band for a rounded score; the build script applies the same rule. */
export const bandForScore = (score: number) =>
	[...WALKABILITY_BANDS].reverse().find((band) => score >= band.min) ?? WALKABILITY_BANDS[0];

/** Stars track the score: nearest half of score/20, clamped 0.5–5. */
export const starsForScore = (score: number): number =>
	Math.min(5, Math.max(0.5, Math.round((score / 20) * 2) / 2));

export const formatStars = (stars: number): string =>
	Number.isInteger(stars) ? String(stars) : stars.toFixed(1);

/** Grade wording, spelled out for the i18n gate. */
export function gradeLabel(grade: WalkabilityGrade): string {
	if (grade === "Exceptionally walkable") return t("walkability.grade.exceptionally");
	if (grade === "Very walkable") return t("walkability.grade.very");
	if (grade === "Walkable") return t("walkability.grade.walkable");
	if (grade === "Limited walkability") return t("walkability.grade.limited");
	return t("walkability.grade.carReliant");
}

export type WalkabilityView = {
	/** null when the suburb is not rated (too few residents). */
	score: number | null;
	stars: number | null;
	grade: string;
	/** "86 / 100 · 4.5 / 5" — ⓘ detail only. */
	scoreLine: string | null;
	/** Component lines with values — ⓘ detail only. */
	componentLines: string[];
	ariaLabel: string;
};

export function walkabilityView(
	data: WalkabilityData | null,
	suburbId: string,
): WalkabilityView | null {
	const entry = data?.suburbs[suburbId];
	if (!entry) return null;
	if ("notRated" in entry) {
		return {
			score: null,
			stars: null,
			grade: t("walkability.notRated"),
			scoreLine: null,
			componentLines: [],
			ariaLabel: t("walkability.ariaNotRated"),
		};
	}
	const grade = gradeLabel(entry.grade);
	const componentLines = [
		t("walkability.component.destinations", { value: entry.components.destinations }),
		t("walkability.component.connectivity", { value: entry.components.connectivity }),
		t("walkability.component.transport", { value: entry.components.transport }),
		t("walkability.component.density", { value: entry.components.density }),
		t("walkability.component.park", { value: entry.components.park }),
	];
	return {
		score: entry.score,
		stars: entry.stars,
		grade,
		scoreLine: t("walkability.score", {
			score: Math.round(entry.score),
			stars: formatStars(entry.stars),
		}),
		componentLines,
		ariaLabel: t("walkability.aria", { grade, stars: formatStars(entry.stars) }),
	};
}

let walkabilityFile: WalkabilityData | null | undefined;

/** Load walkability.json once, only when first needed (preview row or layer on). */
export async function loadWalkability(): Promise<WalkabilityData | null> {
	if (walkabilityFile === undefined) {
		const raw = await fetchDataJson(WALKABILITY_DATA_PATH);
		if (raw === null) {
			walkabilityFile = null;
		} else {
			const parsed = walkabilityData.safeParse(raw);
			walkabilityFile = parsed.success ? parsed.data : null;
			if (!parsed.success) {
				console.error(`${WALKABILITY_DATA_PATH} fails the walkability contract`, parsed.error);
			}
		}
	}
	return walkabilityFile;
}

/** Test hook: drop the cached file between isolated cases. */
export function __resetWalkabilityForTests(): void {
	walkabilityFile = undefined;
}

export function useWalkability(): WalkabilityData | null {
	const [data, setData] = useState<WalkabilityData | null>(null);
	useEffect(() => {
		let live = true;
		loadWalkability().then((file) => {
			if (live) setData(file);
		});
		return () => {
			live = false;
		};
	}, []);
	return data;
}
