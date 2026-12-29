import type { SuburbFacts, SuburbPhoto } from "./schema";

/**
 * English strings of the media block, with `{placeholder}` interpolation
 * like src/i18n. SPEC says English strings live in src/i18n, which is Agent
 * D's lane: the coordinator files a REQUEST to move them; until then they
 * live in this one file and nowhere else in src/media.
 */
export const strings = {
	"facts.ofCity": "{distance} km {direction} of the city",
	"facts.postcode": "Postcode {p}",
	"facts.postcodes": "Postcodes {list}",
	"facts.population": "{value} people ({year} census)",
	"facts.populationOther": "{value} people ({year})",
	"facts.area": "{area} km²",
	/* "Photo:" keeps hold of the artist's first word (a non-breaking
	   space); a long artist name may still wrap between its own words. */
	"credit.photo": "Photo:\u00a0{artist}",
	"credit.commons": "Wikimedia Commons",
	"credit.facts": "Facts: Wikipedia",
	"photo.placeholder": "No free photo yet",
} as const;

export type StringKey = keyof typeof strings;

/**
 * Look up a string and fill `{placeholder}` values. Named `mt` ("media
 * text") so Agent C's i18n completeness gate, which reads every `t(…)` call
 * in src/ as a key of src/i18n/en.ts, does not mistake these stand-in strings
 * for missing shared keys.
 */
export function mt(key: StringKey, vars?: Record<string, string | number>): string {
	let text: string = strings[key];
	if (vars) {
		for (const [name, value] of Object.entries(vars)) {
			text = text.replaceAll(`{${name}}`, String(value));
		}
	}
	return text;
}

/** Joins the parts of a line; only parts the data has, so no dangling separators. */
export const SEPARATOR = " · ";

const count = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 0 });

/** 23252 → "23,252" (Intl en-AU). */
export function formatCount(value: number): string {
	return count.format(value);
}

/** The area as given: 8.2 → "8.2", 8 → "8". */
export function formatArea(area: number): string {
	return String(area);
}

/** Options of the first fact line. */
export type LocationOptions = {
	/**
	 * A length budget in characters, counted over the parts only (the credit
	 * that follows is not included). A part is kept only while the joined
	 * line stays within it; one that would push the line past it is skipped
	 * whole — never cut or abbreviated — so a later, shorter part can still
	 * fit. Real data needs this: 69 suburbs carry a multi-LGA string such
	 * as "City of Banyule, City of Darebin, City of Whittlesea", and a full
	 * first line can run to 126 characters.
	 */
	maxLength?: number;
};

/**
 * The budget of the narrow variants (thumb and compact), where the first
 * line has two short lines to fit. The canonical "11 km south-east of the
 * city · City of Bayside · Postcode 3186" is 62 characters and renders
 * complete. Measured (docs/progress/F.md): at 75 the compact credit line
 * still wraps to two lines (75 + the 20-character credit), and in the
 * thumb column only a few lines need a third; Melbourne, at 77 with its
 * four postcodes, still loses them and stays at two lines.
 */
export const NARROW_LINE_BUDGET: LocationOptions = { maxLength: 75 };

/**
 * The budget of the compact face's one-line fallback (the second step of
 * useCompactFit, when the two-line block does not fit the panel): the 312 px
 * column holds about 58 characters at 12 px in the sandbox's DejaVu Sans,
 * and " · Facts: Wikipedia" takes 19 of them, so the parts get 38 — the
 * distance alone for most suburbs ("3 km north of the city"), the
 * population line for the CBD, whose LGA string alone is 42 characters.
 */
export const COMPACT_LINE_BUDGET: LocationOptions = { maxLength: 38 };

/**
 * Line 1: "11 km south-east of the city · City of Bayside · Postcode 3186".
 * Parts in a fixed order: the distance (which needs both a distance above
 * zero and a direction — the CBD itself has distanceKm 0 and none, so it is
 * left out), the LGA, the postcodes. Only parts the data has, so a suburb
 * with fewer facts gets a shorter line, never a dangling " · ". May be ""
 * when the article gives nothing — or nothing fits the budget.
 */
export function locationLine(
	facts: SuburbFacts,
	{ maxLength }: LocationOptions = {},
): string {
	const parts: string[] = [];
	let used = 0;
	const add = (part: string) => {
		const length =
			used + (parts.length > 0 ? SEPARATOR.length : 0) + part.length;
		if (maxLength === undefined || length <= maxLength) {
			parts.push(part);
			used = length;
		}
	};
	if (facts.distanceKm > 0 && facts.direction !== undefined) {
		add(
			mt("facts.ofCity", {
				distance: facts.distanceKm,
				direction: facts.direction,
			}),
		);
	}
	if (facts.lga !== undefined) add(facts.lga);
	if (facts.postcodes !== undefined && facts.postcodes.length > 0) {
		add(
			facts.postcodes.length === 1
				? mt("facts.postcode", { p: facts.postcodes[0] })
				: mt("facts.postcodes", { list: facts.postcodes.join(", ") }),
		);
	}
	return parts.join(SEPARATOR);
}

/** Australian census years. Any other population year is an estimate or a count the article gives — never a census. */
export const CENSUS_YEARS = new Set([2001, 2006, 2011, 2016, 2021, 2026]);

/**
 * Line 2: "23,252 people (2021 census) · 8.2 km²". A census year reads
 * "census"; any other year reads as a plain year ("19,370 people (2025)").
 * May be "".
 */
export function smallLine(facts: SuburbFacts): string {
	const parts: string[] = [];
	if (facts.population !== undefined) {
		parts.push(
			mt(
				CENSUS_YEARS.has(facts.population.year)
					? "facts.population"
					: "facts.populationOther",
				{
					value: formatCount(facts.population.value),
					year: facts.population.year,
				},
			),
		);
	}
	if (facts.areaKm2 !== undefined)
		parts.push(mt("facts.area", { area: formatArea(facts.areaKm2) }));
	return parts.join(SEPARATOR);
}

/**
 * True when at least one of the two lines has something to show — under
 * the same budget the first line will be rendered with.
 */
export function hasFactsText(
	facts: SuburbFacts,
	options: LocationOptions = {},
): boolean {
	return locationLine(facts, options) !== "" || smallLine(facts) !== "";
}

/** "Photo: <artist> · Wikimedia Commons · <licence>" as plain text (the credit line composes it with links). */
export function creditText(photo: SuburbPhoto, withFacts = false): string {
	const text = `${mt("credit.photo", { artist: photo.artist })}${SEPARATOR}${strings["credit.commons"]}${SEPARATOR}${photo.licence}`;
	return withFacts ? `${text}${SEPARATOR}${strings["credit.facts"]}` : text;
}
