import {
	factsFile,
	type FactsFile,
	photosFile,
	type PhotosFile,
} from "./schema";

/**
 * Sample facts.json / photos.json for the tests and for the story of every
 * variant (Agent F, src/media). They parse with the schema contracts; the
 * figures stand in for the real pipeline output (scripts/media/build-*.mjs)
 * and are never shown to a visitor.
 *
 *   brighton  — the brief's canonical line (62 characters): one postcode,
 *               population, area; NO photo
 *   melbourne — the CBD as the real file has it: distanceKm 0, no direction,
 *               a multi-LGA string, no postcodes, a photo
 *   carlton   — no postcodes, a photo
 *   bundoora  — a multi-LGA string with one postcode (the real shape)
 *   somerville — a population year that is not a census (2025)
 *   tooradin  — only a distance and a direction (no dangling separators)
 *   spare     — an article with nothing usable to say (distanceKm 0, no
 *               direction), but a photo
 *   nowhere   — in neither file: renders nothing
 */

const facts = {
	generated: "2026-12-29T04:00:00.000Z",
	source: "English Wikipedia infoboxes",
	suburbs: {
		brighton: {
			lga: "City of Bayside",
			postcodes: ["3186"],
			population: { value: 23252, year: 2021 },
			areaKm2: 8.2,
			established: "1858",
			distanceKm: 11,
			direction: "south-east",
			source: "https://en.wikipedia.org/wiki/Brighton,_Victoria",
			checked: "2026-12-29",
			status: "draft",
		},
		melbourne: {
			lga: "City of Melbourne, City of Port Phillip",
			population: { value: 54941, year: 2021 },
			areaKm2: 6.5,
			established: "1837",
			distanceKm: 0,
			source: "https://en.wikipedia.org/wiki/Melbourne",
			checked: "2026-12-29",
			status: "draft",
		},
		carlton: {
			lga: "City of Melbourne",
			population: { value: 16559, year: 2021 },
			areaKm2: 2.1,
			distanceKm: 3,
			direction: "north",
			source: "https://en.wikipedia.org/wiki/Carlton,_Victoria",
			checked: "2026-12-29",
			status: "draft",
		},
		bundoora: {
			lga: "City of Banyule, City of Darebin, City of Whittlesea",
			postcodes: ["3083"],
			population: { value: 28068, year: 2021 },
			areaKm2: 15,
			distanceKm: 16,
			direction: "north-east",
			source: "https://en.wikipedia.org/wiki/Bundoora",
			checked: "2026-12-29",
			status: "draft",
		},
		somerville: {
			lga: "Shire of Mornington Peninsula",
			postcodes: ["3912"],
			population: { value: 19370, year: 2025 },
			areaKm2: 38,
			distanceKm: 50,
			direction: "south-east",
			source: "https://en.wikipedia.org/wiki/Somerville,_Victoria",
			checked: "2026-12-29",
			status: "draft",
		},
		tooradin: {
			distanceKm: 65,
			direction: "south-east",
			source: "https://en.wikipedia.org/wiki/Tooradin",
			checked: "2026-12-29",
			status: "draft",
		},
		spare: {
			distanceKm: 0,
			source: "https://en.wikipedia.org/wiki/Spare",
			checked: "2026-12-29",
			status: "draft",
		},
	},
};

const photos = {
	generated: "2026-12-29T04:00:00.000Z",
	photos: {
		melbourne: {
			file: "Flinders Street Station, Melbourne.jpg",
			page: "https://commons.wikimedia.org/wiki/File:Flinders_Street_Station,_Melbourne.jpg",
			licence: "CC BY-SA 4.0",
			licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
			artist: "Sample Artist",
			description: "Flinders Street Station seen from Flinders Street",
			width: 4000,
			height: 1800,
			variants: {
				"480": "/photos/melbourne-500.webp",
				"1280": "/photos/melbourne-960.webp",
			},
		},
		carlton: {
			file: "Carlton Gardens, Melbourne.jpg",
			page: "https://commons.wikimedia.org/wiki/File:Carlton_Gardens,_Melbourne.jpg",
			licence: "CC BY 2.0",
			licenceUrl: "https://creativecommons.org/licenses/by/2.0/",
			artist: "Another Photographer",
			description: "Carlton Gardens with the Exhibition Building",
			width: 3000,
			height: 1000,
			variants: {
				"480": "/photos/carlton-500.webp",
				"1280": "/photos/carlton-960.webp",
			},
			/* The large file is 960 px, as every photo's is since 29 December 2026. */
			variantWidths: { "480": 500, "1280": 960 },
		},
		spare: {
			file: "Spare reserve.jpg",
			page: "https://commons.wikimedia.org/wiki/File:Spare_reserve.jpg",
			licence: "CC0",
			licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
			artist: "A Third Artist",
			description: "The reserve at Spare",
			/* An original narrower than 960 px: the large file is the original. */
			width: 840,
			height: 472,
			variants: {
				"480": "/photos/spare-500.webp",
				"1280": "/photos/spare-960.webp",
			},
			variantWidths: { "480": 500, "1280": 840 },
		},
	},
};

/** public/media/facts.json as the pipeline writes it. */
export const factsFixture: FactsFile = factsFile.parse(facts);

/** public/media/photos.json as the pipeline writes it (an entry without variantWidths — the fallback widths 500/960 apply — one with them, and an original narrower than 960 px). */
export const photosFixture: PhotosFile = photosFile.parse(photos);
