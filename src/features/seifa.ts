import { useEffect, useState } from "react";
import { z } from "zod";
import { create } from "zustand";
import { fetchDataJson } from "../core/loader";
import { t } from "../i18n";

/**
 * Socio-economic profile: ABS SEIFA 2021 IRSAD deciles by suburb
 * (public/data/seifa.json, built by scripts/data/build-seifa.mjs).
 * Owner-approved design: a labelled stars row in the suburb preview
 * and an off-by-default choropleth layer. The wording is measured and
 * neutral — "Socio-economic profile", never a class label (SPEC).
 */
export const SEIFA_DATA_PATH = "/data/seifa.json";

export const seifaData = z.object({
	measure: z.literal("IRSAD"),
	year: z.literal(2021),
	geography: z.string(),
	source: z.url().refine((s) => s.startsWith("https://"), "source must be an https URL"),
	publisher: z.string(),
	licence: z.string(),
	generated: z.iso.datetime(),
	coverage: z.object({ covered: z.number().int().nonnegative(), total: z.number().int().positive() }),
	missing: z.array(z.string()),
	suburbs: z.record(
		z.string(),
		z.object({
			decile: z.number().int().min(1).max(10),
			score: z.number(),
			salCode: z.string(),
			salName: z.string(),
		}),
	),
});
export type SeifaData = z.infer<typeof seifaData>;

/** Five bands of two deciles, palest to darkest teal (prototype v2). */
export const SEIFA_BANDS = [
	{ minDecile: 1, maxDecile: 2, color: "#e3ede6" },
	{ minDecile: 3, maxDecile: 4, color: "#cfe0d8" },
	{ minDecile: 5, maxDecile: 6, color: "#a9cbbd" },
	{ minDecile: 7, maxDecile: 8, color: "#6fa893" },
	{ minDecile: 9, maxDecile: 10, color: "#2f7d6b" },
] as const;

/** Fill for suburbs ABS gives no score: neutral grey, legend-noted. */
export const SEIFA_MISSING_COLOR = "#e8e8e8";

export const bandForDecile = (decile: number) =>
	SEIFA_BANDS.find((band) => decile >= band.minDecile && decile <= band.maxDecile) ?? SEIFA_BANDS[2];

/** Stars preserve the decile: 10 → 5, 9 → 4.5, 1 → 0.5. Never a bare 1-star verdict. */
export const starsForDecile = (decile: number): number => decile / 2;

export const formatStars = (stars: number): string =>
	Number.isInteger(stars) ? String(stars) : stars.toFixed(1);

/** Band wording, spelled out so the i18n completeness gate sees every key. */
export function bandLineForDecile(decile: number): string {
	if (decile >= 9) return t("seifa.band.highest");
	if (decile >= 7) return t("seifa.band.upperMiddle");
	if (decile >= 5) return t("seifa.band.middle");
	if (decile >= 3) return t("seifa.band.lowerMiddle");
	return t("seifa.band.lowest");
}

export type SeifaView = {
	decile: number;
	stars: number;
	/** "4.5 / 5 · decile 9/10" */
	scoreLine: string;
	/** "Highest fifth nationally" */
	bandLine: string;
	ariaLabel: string;
};

export function seifaView(data: SeifaData | null, suburbId: string): SeifaView | null {
	const entry = data?.suburbs[suburbId];
	if (!entry) return null;
	const stars = starsForDecile(entry.decile);
	return {
		decile: entry.decile,
		stars,
		scoreLine: t("seifa.score", { stars: formatStars(stars), decile: entry.decile }),
		bandLine: bandLineForDecile(entry.decile),
		ariaLabel: t("seifa.aria", { stars: formatStars(stars), decile: entry.decile }),
	};
}

let seifaFile: SeifaData | null | undefined;

/** Load seifa.json once, only when first needed (preview row or layer on). */
export async function loadSeifa(): Promise<SeifaData | null> {
	if (seifaFile === undefined) {
		const raw = await fetchDataJson(SEIFA_DATA_PATH);
		if (raw === null) {
			seifaFile = null;
		} else {
			const parsed = seifaData.safeParse(raw);
			seifaFile = parsed.success ? parsed.data : null;
			if (!parsed.success) {
				console.error(`${SEIFA_DATA_PATH} fails the SEIFA contract`, parsed.error);
			}
		}
	}
	return seifaFile;
}

/** Test hook: drop the cached file between isolated cases. */
export function __resetSeifaForTests(): void {
	seifaFile = undefined;
}

export function useSeifa(): SeifaData | null {
	const [data, setData] = useState<SeifaData | null>(null);
	useEffect(() => {
		let live = true;
		loadSeifa().then((file) => {
			if (live) setData(file);
		});
		return () => {
			live = false;
		};
	}, []);
	return data;
}

/** Choropleth toggle: off by default, so the calm map is the first impression. */
type LayerState = { on: boolean; setOn: (on: boolean) => void };
export const useSeifaLayer = create<LayerState>((set) => ({
	on: false,
	setOn: (on) => set({ on }),
}));
