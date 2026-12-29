import { z } from "zod";

/**
 * Contracts for the media lane's two data files (Agent F, src/media). The
 * interface is built against exactly these shapes; docs/progress/F.md is the
 * record. Both files are produced by scripts/media/build-*.mjs and consumed
 * through src/media/useMedia.ts.
 */

/** 8-point compass direction from the CBD to the suburb. */
export const COMPASS = [
	"north",
	"north-east",
	"east",
	"south-east",
	"south",
	"south-west",
	"west",
	"north-west",
] as const;
export type Compass = (typeof COMPASS)[number];

/**
 * public/media/facts.json — one entry per suburb with a matched article.
 * `distanceKm` (rounded straight-line distance from the centre of the CBD
 * polygon to the centre of the suburb polygon) is always present; `direction`
 * only when the suburb is not the CBD itself. Article facts (lga, postcodes,
 * population, areaKm2, established) are present only when the Wikipedia
 * infobox gives them — never guessed, never zero for a missing value.
 */
export const suburbFacts = z.object({
	lga: z.string().min(1).optional(),
	/** Victorian postcodes as four-digit strings; a range the infobox gives ("3121–3124") is kept as one entry. */
	postcodes: z.array(z.string().regex(/^\d{4}(–\d{4})?$/)).min(1).optional(),
	population: z
		.object({
			value: z.number().int().nonnegative(),
			year: z.number().int().min(1800).max(2100),
		})
		.optional(),
	areaKm2: z.number().positive().optional(),
	established: z.string().min(1).optional(),
	distanceKm: z.number().int().min(0),
	direction: z.enum(COMPASS).optional(),
	/** The English Wikipedia article the facts come from. */
	source: z.url(),
	/** Day the article was read (ISO date). */
	checked: z.iso.date(),
	status: z.literal("draft"),
});
export type SuburbFacts = z.infer<typeof suburbFacts>;

export const factsFile = z.object({
	generated: z.iso.datetime(),
	source: z.string().min(1),
	suburbs: z.record(z.string(), suburbFacts),
});
export type FactsFile = z.infer<typeof factsFile>;

/**
 * public/media/photos.json — one entry per suburb with a freely licensed
 * photo (CC BY, CC BY-SA, CC0 or public domain). `width` and `height` are the
 * original file's pixel size; the variants are the two thumbnails shipped
 * under public/photos/ (`<id>-500.webp` and `<id>-960.webp`; the keys are
 * historical).
 */
export const suburbPhoto = z.object({
	/** Commons file name without the "File:" prefix. */
	file: z.string().min(1),
	/** The Commons file page (the credit line links here). */
	page: z.url(),
	licence: z.string().min(1),
	licenceUrl: z.url(),
	artist: z.string().min(1),
	description: z.string().min(1),
	width: z.number().int().positive(),
	height: z.number().int().positive(),
	variants: z.object({
		"480": z.string().startsWith("/photos/"),
		"1280": z.string().startsWith("/photos/"),
	}),
	/**
	 * Actual pixel widths of the two variants. Wikimedia renders only certain
	 * thumbnail widths (the "480" variant is the 500 px file), and an original
	 * narrower than the 960 px large variant ships at its own width, so the
	 * interface reads these for its srcSet. Absent means 500 and 960.
	 */
	variantWidths: z
		.object({
			"480": z.number().int().positive(),
			"1280": z.number().int().positive(),
		})
		.optional(),
});
export type SuburbPhoto = z.infer<typeof suburbPhoto>;

export const photosFile = z.object({
	generated: z.iso.datetime(),
	photos: z.record(z.string(), suburbPhoto),
});
export type PhotosFile = z.infer<typeof photosFile>;

/** Site URLs of the two files (public/media/*). */
export const MEDIA = {
	facts: "/media/facts.json",
	photos: "/media/photos.json",
} as const;
