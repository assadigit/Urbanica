import { useEffect, useState } from "react";
import { DATA, rentData, type RentData } from "../core/contracts";
import { fetchDataJson } from "../core/loader";
import { t } from "../i18n";
import { formatDate, sourceHost } from "./content";

/**
 * Status of the official rent figures (SPEC content rules). "draft" shows
 * the "Not yet checked" chip; flip to "verified" in this one place once
 * the owner has checked a sample against the Homes Victoria report
 * (PLAN section 7, owner action 3).
 */
export const RENT_STATUS: "draft" | "verified" = "draft";

/**
 * Load public/data/rent.json (PLAN section 4.1) once, and only once a
 * tile is first shown — never at startup, so the opening budget is
 * unchanged. The fetch goes through the shared core loader, so every
 * consumer shares one request. A missing file (Agent B's pipeline has
 * not landed yet) resolves null silently; a file that fails the
 * `rentData` contract logs why and also resolves null — either way the
 * affordability tile falls back to content/<suburbId>.json with no error
 * reaching the visitor.
 */
let rentFile: RentData | null | undefined;

export async function loadRent(): Promise<RentData | null> {
	if (rentFile === undefined) {
		const raw = await fetchDataJson(DATA.rent);
		if (raw === null) {
			rentFile = null;
		} else {
			const parsed = rentData.safeParse(raw);
			rentFile = parsed.success ? parsed.data : null;
			if (!parsed.success) {
				console.error(`${DATA.rent} fails the rent contract; affordability tiles fall back to suburb content`, parsed.error);
			}
		}
	}
	return rentFile;
}

/** Test hook: drop the cached file between isolated cases. */
export function __resetRentForTests(): void {
	rentFile = undefined;
}

/** "2026-06-30" → "June 2026", for the "Year to …" line. */
function monthYear(iso: string): string {
	const date = new Date(`${iso}T00:00:00`);
	if (Number.isNaN(date.getTime())) return iso;
	return new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric" }).format(date);
}

/** Everything the affordability tile shows when the report lists a suburb. */
export type RentView = {
	/** "Median rent $520 weekly". */
	value: string;
	/** "Not yet checked" while RENT_STATUS is "draft"; undefined after. */
	badge?: string;
	/** "Year to June 2026" — previews show this under the value. */
	yearLine: string;
	/** "Rent index 107 (metro = 100)" — the area's rent relative to metro Melbourne,
	 * from the same report; undefined when the file carries no index. */
	indexLine?: string;
	/** The full page shows the source and date as it does for other tiles. */
	source: string;
	host: string;
	dateLine: string;
};

/**
 * The official figure for one suburb, or null. Null means the tile falls
 * back to content/<suburbId>.json (or placeholders) exactly as before —
 * the report wins only where it lists the suburb (PLAN 4.1: it replaces
 * hand-written figures, including Carlton's 2021 census one, and fills
 * Melbourne's empty tile if the report lists Melbourne).
 */
export function rentView(rent: RentData | null, suburbId: string): RentView | null {
	if (rent === null) return null;
	const entry = rent.suburbs[suburbId];
	if (entry === undefined) return null;
	return {
		value: t("rent.value", { rent: entry.median }),
		badge: RENT_STATUS === "draft" ? t("content.draftNote") : undefined,
		yearLine: t("rent.yearTo", { year: monthYear(rent.date) }),
		indexLine: entry.index === undefined ? undefined : t("rent.index", { index: Math.round(entry.index) }),
		source: rent.source,
		host: sourceHost(rent.source),
		dateLine: formatDate(rent.date),
	};
}

/** The rent file as shown by whichever tile first needs it (cached). */
export function useRent(): RentData | null {
	const [rent, setRent] = useState<RentData | null>(null);
	useEffect(() => {
		let live = true;
		loadRent().then((file) => {
			if (live) setRent(file);
		});
		return () => {
			live = false;
		};
	}, []);
	return rent;
}
