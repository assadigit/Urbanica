import { useEffect, useState } from "react";
import { z } from "zod";
import { fetchDataJson } from "../core/loader";
import { t } from "../i18n";

export { useLandUseLayer } from "./choropleth";

/**
 * Land-use character: planning-scheme zone area shares by suburb
 * (public/data/land-use.json, built by scripts/data/build-land-use.mjs
 * from Vicmap Planning PLAN_ZONE). Zones are permitted use, not
 * observed use — the panel row's information disclosure says so.
 * A composition bar, never stars: categorical shares are not a ranking.
 */
export const LAND_USE_DATA_PATH = "/data/land-use.json";

export const LAND_USE_CATEGORIES = [
	"residential",
	"commercial",
	"green",
	"industrial",
	"rural",
	"other",
] as const;
export type LandUseCategory = (typeof LAND_USE_CATEGORIES)[number];

const sharesSchema = z.object({
	residential: z.number().min(0).max(100),
	commercial: z.number().min(0).max(100),
	green: z.number().min(0).max(100),
	industrial: z.number().min(0).max(100),
	rural: z.number().min(0).max(100),
	other: z.number().min(0).max(100),
});

export const landUseData = z.object({
	measure: z.literal("land-use character"),
	source: z.url().refine((s) => s.startsWith("https://"), "source must be an https URL"),
	service: z.string(),
	publisher: z.string(),
	licence: z.string(),
	updateFrequency: z.string(),
	retrieved: z.iso.datetime(),
	sourceLastEdit: z.iso.datetime().nullable(),
	generated: z.iso.datetime(),
	method: z.string(),
	zoneCategories: z.record(z.string(), z.string()),
	zoneCodesEncountered: z.record(z.string(), z.number().int().positive()),
	coverage: z.object({ covered: z.number().int().nonnegative(), total: z.number().int().positive() }),
	missing: z.array(z.string()),
	suburbs: z.record(
		z.string(),
		z.object({
			label: z.string(),
			dominant: z.enum(LAND_USE_CATEGORIES),
			dominantShare: z.number().min(0).max(100),
			topTwo: z.tuple([z.enum(LAND_USE_CATEGORIES), z.enum(LAND_USE_CATEGORIES)]),
			shares: sharesSchema,
			builtUpShares: z
				.object({
					residential: z.number().min(0).max(100),
					commercial: z.number().min(0).max(100),
					industrial: z.number().min(0).max(100),
				})
				.nullable(),
		}),
	),
});
export type LandUseData = z.infer<typeof landUseData>;
export type LandUseEntry = LandUseData["suburbs"][string];
export type LandUseShares = z.infer<typeof sharesSchema>;

/** Category colours: sand, amber, green, grey-purple, pale olive, grey. */
export const LAND_USE_COLORS: Record<LandUseCategory | "mixed", string> = {
	residential: "#cfa15f",
	commercial: "#d97706",
	green: "#4e9a51",
	industrial: "#7a7390",
	rural: "#a8b165",
	other: "#9aa0a6",
	mixed: "#b0a89c",
};

const mixWithPale = (hex: string, amount: number): string => {
	const pale = [245, 241, 232];
	const rgb = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
	const mixed = rgb.map((channel, index) =>
		Math.round(pale[index] + (channel - pale[index]) * amount),
	);
	return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
};

/**
 * Map fill for a suburb: its dominant category's colour, stronger as
 * the dominant share grows (35% is pale, 100% is the full colour).
 * Mixed suburbs get the muted mixed colour.
 */
export function landUseColor(entry: LandUseEntry): string {
	const base = entry.label === "Mixed" ? LAND_USE_COLORS.mixed : LAND_USE_COLORS[entry.dominant];
	const strength = 0.35 + 0.65 * Math.max(0, Math.min(1, (entry.dominantShare - 30) / 70));
	return mixWithPale(base, strength);
}

/** Category wording, spelled out for the i18n gate. */
export function categoryName(category: LandUseCategory): string {
	if (category === "residential") return t("landUse.category.residential");
	if (category === "commercial") return t("landUse.category.commercial");
	if (category === "green") return t("landUse.category.green");
	if (category === "industrial") return t("landUse.category.industrial");
	if (category === "rural") return t("landUse.category.rural");
	return t("landUse.category.other");
}

/**
 * The dominant label from shares — the same rule the build script
 * applies (>=50% Mostly X; 35-49% and >=15 points clear Largely X;
 * else Mixed), kept here so tests can pin the data file to it.
 */
export function labelForShares(shares: LandUseShares): string {
	const ranked = [...LAND_USE_CATEGORIES].sort((a, b) => shares[b] - shares[a]);
	const [top, second] = ranked;
	if (shares[top] >= 50) return `Mostly ${top}`;
	if (shares[top] >= 35 && shares[top] - shares[second] >= 15) return `Largely ${top}`;
	return "Mixed";
}

export type LandUseView = {
	label: string;
	/** Categories at 1% or more, largest first, for the bar's label list. */
	parts: { category: LandUseCategory; share: number; color: string; text: string }[];
	ariaLabel: string;
};

export function landUseView(data: LandUseData | null, suburbId: string): LandUseView | null {
	const entry = data?.suburbs[suburbId];
	if (!entry) return null;
	const parts = [...LAND_USE_CATEGORIES]
		.filter((category) => entry.shares[category] >= 1)
		.sort((a, b) => entry.shares[b] - entry.shares[a])
		.map((category) => ({
			category,
			share: entry.shares[category],
			color: LAND_USE_COLORS[category],
			text: t("landUse.share", {
				category: categoryName(category),
				share: Math.round(entry.shares[category]),
			}),
		}));
	const ranked = [...LAND_USE_CATEGORIES].sort((a, b) => entry.shares[b] - entry.shares[a]);
	const topName = categoryName(ranked[0]).toLowerCase();
	const label =
		entry.label === "Mixed"
			? t("landUse.mixed")
			: entry.label.startsWith("Mostly")
				? t("landUse.mostly", { category: topName })
				: t("landUse.largely", { category: topName });
	return {
		label,
		parts,
		ariaLabel: t("landUse.aria", {
			label,
			shares: parts.map((part) => part.text).join(", "),
		}),
	};
}

let landUseFile: LandUseData | null | undefined;

/** Load land-use.json once, only when first needed (preview row or layer on). */
export async function loadLandUse(): Promise<LandUseData | null> {
	if (landUseFile === undefined) {
		const raw = await fetchDataJson(LAND_USE_DATA_PATH);
		if (raw === null) {
			landUseFile = null;
		} else {
			const parsed = landUseData.safeParse(raw);
			landUseFile = parsed.success ? parsed.data : null;
			if (!parsed.success) {
				console.error(`${LAND_USE_DATA_PATH} fails the land-use contract`, parsed.error);
			}
		}
	}
	return landUseFile;
}

/** Test hook: drop the cached file between isolated cases. */
export function __resetLandUseForTests(): void {
	landUseFile = undefined;
}

export function useLandUse(): LandUseData | null {
	const [data, setData] = useState<LandUseData | null>(null);
	useEffect(() => {
		let live = true;
		loadLandUse().then((file) => {
			if (live) setData(file);
		});
		return () => {
			live = false;
		};
	}, []);
	return data;
}
