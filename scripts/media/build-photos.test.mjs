// Photo pipeline tests (Agent F, media lane). Offline: licence classification,
// credit cleaning, thumbnail URLs, converter detection and encoding, and —
// once it exists — public/media/photos.json against src/media/schema.ts and the
// files in public/photos/. Run with `npx vitest run scripts/media/build-photos.test.mjs`.
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { photosFile } from "../../src/media/schema";
import {
	ACCEPTED_IMAGE_TYPES,
	PHOTO_FLOORS,
	PHOTO_TARGETS,
	TIER3_BUDGET,
	cleanArtistSegment,
	completeArtist,
	DESCRIPTION_MAX,
	LICENCE_GROUPS,
	LICENCE_URLS,
	PHOTO_CAPS,
	QUALITY_LADDER,
	UNKNOWN_AUTHOR,
	VARIANT_WIDTHS,
	classifyLicence,
	cleanArtist,
	cleanDescription,
	cutAtWord,
	detectConverter,
	encodeVariant,
	isGraphic,
	outputExt,
	sniffImageType,
} from "./lib/images.mjs";
import { THUMB_WIDTHS, snapThumbWidth, thumbAt } from "./lib/wiki.mjs";

const CC = "https://creativecommons.org/licenses";

describe("licence classification (docs/13-data-sources.md: check each credit)", () => {
	it.each([
		[
			"CC BY-SA 4.0",
			{
				LicenseShortName: "CC BY-SA 4.0",
				License: "cc-by-sa-4.0",
				UsageTerms: "Creative Commons Attribution-Share Alike 4.0",
				LicenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
				Copyrighted: "True",
			},
			"cc-by-sa",
			"CC BY-SA 4.0",
			`${CC}/by-sa/4.0/`,
		],
		[
			"CC BY-SA 2.0 (http LicenseUrl is upgraded)",
			{
				LicenseShortName: "CC BY-SA 2.0",
				License: "cc-by-sa-2.0",
				LicenseUrl: "http://creativecommons.org/licenses/by-sa/2.0/",
			},
			"cc-by-sa",
			"CC BY-SA 2.0",
			`${CC}/by-sa/2.0/`,
		],
		[
			"CC BY-SA 3.0 without LicenseUrl (derived from the machine code)",
			{ LicenseShortName: "CC BY-SA 3.0", License: "cc-by-sa-3.0" },
			"cc-by-sa",
			"CC BY-SA 3.0",
			`${CC}/by-sa/3.0/`,
		],
		[
			"CC-BY-SA-2.5 (short name normalised)",
			{ LicenseShortName: "CC-BY-SA-2.5", License: "cc-by-sa-2.5" },
			"cc-by-sa",
			"CC BY-SA 2.5",
			`${CC}/by-sa/2.5/`,
		],
		[
			"GFDL/CC BY-SA 3.0 (dual licence used as CC BY-SA)",
			{
				LicenseShortName: "GFDL/CC BY-SA 3.0",
				License: "gfdl,cc-by-sa-3.0",
				LicenseUrl: "http://www.gnu.org/copyleft/fdl.html",
			},
			"cc-by-sa",
			"GFDL/CC BY-SA 3.0",
			`${CC}/by-sa/3.0/`,
		],
		[
			"CC BY 3.0",
			{
				LicenseShortName: "CC BY 3.0",
				License: "cc-by-3.0",
				UsageTerms: "Creative Commons Attribution 3.0",
				LicenseUrl: "https://creativecommons.org/licenses/by/3.0",
			},
			"cc-by",
			"CC BY 3.0",
			`${CC}/by/3.0/`,
		],
		[
			"CC BY 2.0 with a jurisdiction",
			{ LicenseShortName: "CC BY 2.0 Australia", License: "cc-by-2.0-at" },
			"cc-by",
			"CC BY 2.0 Australia",
			`${CC}/by/2.0/at/`,
		],
		[
			"CC BY 4.0 stated only through UsageTerms",
			{
				UsageTerms: "Creative Commons Attribution 4.0",
				License: "cc-by-4.0",
				LicenseUrl: "https://creativecommons.org/licenses/by/4.0/",
			},
			"cc-by",
			"CC BY 4.0",
			`${CC}/by/4.0/`,
		],
		[
			"CC0",
			{
				LicenseShortName: "CC0",
				License: "cc0",
				UsageTerms: "Creative Commons Zero, Public Domain Dedication",
				LicenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
			},
			"cc0",
			"CC0",
			LICENCE_URLS.cc0,
		],
		[
			"Public domain",
			{
				LicenseShortName: "Public domain",
				License: "pd",
				Copyrighted: "False",
			},
			"public-domain",
			"Public domain",
			LICENCE_URLS["public-domain"],
		],
		[
			"Public domain via Copyrighted = False",
			{ Copyrighted: "False" },
			"public-domain",
			"Public domain",
			LICENCE_URLS["public-domain"],
		],
		[
			"PDM",
			{ LicenseShortName: "PDM", License: "pdm", Copyrighted: "False" },
			"public-domain",
			"Public domain mark",
			LICENCE_URLS.pdm,
		],
		[
			"Public domain mark",
			{ LicenseShortName: "Public domain mark", License: "pdm" },
			"public-domain",
			"Public domain mark",
			LICENCE_URLS.pdm,
		],
	])("keeps %s", (_, meta, group, licence, licenceUrl) => {
		const result = classifyLicence(meta);
		expect(result).toMatchObject({ ok: true, group, licence, licenceUrl });
		expect(LICENCE_GROUPS).toContain(group);
		expect(licenceUrl).toMatch(/^https:\/\//);
	});

	it.each([
		[
			"CC BY-NC 4.0",
			{
				LicenseShortName: "CC BY-NC 4.0",
				License: "cc-by-nc-4.0",
				LicenseUrl: "https://creativecommons.org/licenses/by-nc/4.0",
			},
			/CC BY-NC/,
		],
		[
			"CC BY-ND 2.0",
			{
				LicenseShortName: "CC BY-ND 2.0",
				License: "cc-by-nd-2.0",
				UsageTerms: "Creative Commons Attribution No Derivatives 2.0",
			},
			/CC BY-ND/,
		],
		[
			"CC BY-NC-SA 3.0",
			{ LicenseShortName: "CC BY-NC-SA 3.0", License: "cc-by-nc-sa-3.0" },
			/CC BY-NC/,
		],
		[
			"CC BY-NC-ND 4.0",
			{ LicenseShortName: "CC BY-NC-ND 4.0", License: "cc-by-nc-nd-4.0" },
			/CC BY-NC/,
		],
		[
			"GFDL only",
			{
				LicenseShortName: "GFDL",
				License: "gfdl",
				LicenseUrl: "http://www.gnu.org/copyleft/fdl.html",
			},
			/GFDL/,
		],
		[
			"Fair use",
			{ LicenseShortName: "Fair use", License: "fair use" },
			/free licence/,
		],
		[
			"Copyrighted free use",
			{ LicenseShortName: "Copyrighted free use" },
			/copyrighted/,
		],
		[
			"All rights reserved",
			{ LicenseShortName: "All rights reserved" },
			/free licence/,
		],
		[
			"OGL (not in the allowed list)",
			{ LicenseShortName: "OGL", License: "ogl" },
			/not in the allowed list/,
		],
		[
			"No restrictions (not in the allowed list)",
			{ LicenseShortName: "No restrictions" },
			/not in the allowed list/,
		],
		["nothing stated", {}, /no licence stated/],
		[
			"an NC clause beside a CC BY-SA name",
			{ LicenseShortName: "CC BY-SA 3.0", License: "cc-by-nc-sa-3.0" },
			/CC BY-NC/,
		],
	])("refuses %s", (_, meta, reason) => {
		const result = classifyLicence(meta);
		expect(result.ok).toBe(false);
		expect(result.reason).toMatch(reason);
		expect("licenceUrl" in result).toBe(false);
	});
});

describe("credit cleaning", () => {
	it("reads the artist out of Commons HTML and never invents a name", () => {
		expect(
			cleanArtist(
				'<a rel="nofollow" class="external text" href="https://www.flickr.com/photos/rexness/">rexness</a>',
			),
		).toBe("rexness");
		expect(cleanArtist("Philip Mallis")).toBe("Philip Mallis");
		expect(
			cleanArtist(
				'<a href="https://en.wikipedia.org/wiki/User:Frances76" class="extiw" title="en:User:Frances76">en:User:Frances76</a>',
			),
		).toBe("Frances76");
		expect(
			cleanArtist(
				'<bdi><a href="https://www.wikidata.org/wiki/Q34788025" class="extiw" title="d:Q34788025"><span title="German photographer and mathematician">Dietmar Rabich</span></a></bdi>',
			),
		).toBe("Dietmar Rabich");
		expect(cleanArtist("<b>Long &amp; Author</b>")).toBe("Long & Author");
		expect(cleanArtist(undefined)).toBe(UNKNOWN_AUTHOR);
		expect(cleanArtist("")).toBe(UNKNOWN_AUTHOR);
		expect(cleanArtist("<span>&nbsp;</span>")).toBe(UNKNOWN_AUTHOR);
		expect(
			cleanArtist('<span class="int-own-work" lang="en">Own work</span>'),
		).toBe(UNKNOWN_AUTHOR);
	});

	it("keeps the parts of a derivative-work list and drops the file reference", () => {
		const html =
			'<ul><li><a href="//commons.wikimedia.org/wiki/File:Brightontownhall2021.jpg" title="File:Brightontownhall2021.jpg">File:Brightontownhall2021.jpg</a>: <a href="//commons.wikimedia.org/wiki/User:Celco85" title="User:Celco85">Celco85</a></li>\n<li>derivative work: <a href="//commons.wikimedia.org/wiki/User:Georgfotoart" title="User:Georgfotoart">Georgfotoart</a></li></ul>';
		expect(cleanArtist(html)).toBe("Celco85; derivative work: Georgfotoart");
	});

	it("leaves out the long prose segments when a name is among them", () => {
		const html =
			'<ul><li><a href="//commons.wikimedia.org/wiki/File:Mentone_Beach_2.jpg" title="File:Mentone Beach 2.jpg">File:Mentone Beach 2.jpg</a>: <br></li></ul>\n<p><b><span style="font-size: large;"><a href="https://en.wikipedia.org/wiki/User:Jjron" class="extiw" title="en:User:Jjron">John O\'Neill (jjron)</a></span></b>\n</p><p><br>\nYou can contact me about this image, its re-use, or to make a gratuity (donation) by leaving a message on my talkpage or by sending me an email.\n</p><p>This and/or similar images may be available from me in a higher quality or higher resolution format if required. Different terms or a fee may apply.</p>\n<ul><li>derivative work: <a href="//commons.wikimedia.org/wiki/User:Georgfotoart" title="User:Georgfotoart">Georgfotoart</a></li></ul>';
		expect(cleanArtist(html)).toBe(
			"John O'Neill (jjron); derivative work: Georgfotoart",
		);
	});

	it("unwraps Commons' upload notes and never cuts the artist line", () => {
		expect(
			cleanArtist(
				'No machine-readable author provided. <a href="//commons.wikimedia.org/wiki/User:PageantUpdater" class="mw-redirect" title="User:PageantUpdater">PageantUpdater</a> assumed (based on copyright claims).',
			),
		).toBe("PageantUpdater (assumed)");
		expect(
			cleanArtist(
				'The original uploader was <a href="https://en.wikipedia.org/wiki/User:Pjf" class="extiw" title="wikipedia:User:Pjf">Pjf</a> at <a href="https://en.wikipedia.org/wiki/" class="extiw" title="wikipedia:">English Wikipedia</a>.',
			),
		).toBe("Pjf (English Wikipedia)");
		expect(
			cleanArtist(
				'<a href="https://en.wikipedia.org/wiki/User:Biatch" class="extiw" title="wikipedia:User:Biatch">Biatch</a> at <a href="https://en.wikipedia.org/wiki/" class="extiw" title="wikipedia:">English Wikipedia</a>',
			),
		).toBe("Biatch (English Wikipedia)");
		expect(
			cleanArtist(
				'<a href="https://en.wikipedia.org/wiki/User:Biatch" class="extiw" title="wikipedia:User:Biatch">Biatch</a> at <a class="external text" href="http://en.wikipedia.org">en.wikipedia</a>',
			),
		).toBe("Biatch (en.wikipedia)");
		expect(cleanArtist("User:Orderinchaos")).toBe("Orderinchaos");
		expect(cleanArtist("No machine-readable author provided.")).toBe(
			UNKNOWN_AUTHOR,
		);
		const long = `${"Long ".repeat(60).trim()} end`;
		expect(cleanArtist(long)).toBe(long);
		expect(
			cleanArtistSegment("The original uploader was Pjf at English Wikipedia."),
		).toBe("Pjf (English Wikipedia)");
		expect(
			cleanArtistSegment(
				"No machine-readable author provided. X assumed (based on copyright claims).",
			),
		).toBe("X (assumed)");
		expect(cleanArtistSegment("User:Orderinchaos")).toBe("Orderinchaos");
		expect(cleanArtistSegment("derivative work: Georgfotoart")).toBe(
			"derivative work: Georgfotoart",
		);
	});

	it("reads a one-line derivative credit: the file reference goes, the derivative worker stays", () => {
		const credit =
			"File:Caulfieldracecourse2021.jpg: Celco85 derivative work: Georgfotoart";
		expect(cleanArtistSegment(credit)).toBe(
			"Celco85; derivative work: Georgfotoart",
		);
		expect(
			cleanArtist(
				'<ul><li><a href="//commons.wikimedia.org/wiki/File:Caulfieldracecourse2021.jpg" title="File:Caulfieldracecourse2021.jpg">File:Caulfieldracecourse2021.jpg</a>: <a href="//commons.wikimedia.org/wiki/User:Celco85" title="User:Celco85">Celco85</a> derivative work: <a href="//commons.wikimedia.org/wiki/User:Georgfotoart" title="User:Georgfotoart">Georgfotoart</a></li></ul>',
			),
		).toBe("Celco85; derivative work: Georgfotoart");
	});

	it("completes a name Commons truncated only from the file's own description", () => {
		expect(
			completeArtist(
				"Dragan Jankovic Faza…",
				"Glen Waverley-Dragan Jankovic Fazan",
			),
		).toBe("Dragan Jankovic Fazan");
		expect(
			completeArtist(
				"Dragan Jankovic Faza…",
				"Glen Waverley",
				"Dragan Jankovic Fazan",
			),
		).toBe("Dragan Jankovic Fazan");
		expect(
			completeArtist("Dragan Jankovic Faza…", "a street in Glen Waverley"),
		).toBe("Dragan Jankovic Faza…");
		expect(completeArtist("Jane Doe", "Dragan Jankovic Fazan")).toBe(
			"Jane Doe",
		);
		expect(completeArtist("Some Na…", "<b>Some Name</b>")).toBe("Some Name");
	});

	it("cleans descriptions and falls back to the object name, then the file name", () => {
		expect(
			cleanDescription(
				'Beach road between <a href="https://en.wikipedia.org/wiki/Middle_Park,_Victoria" class="extiw" title="en:Middle Park, Victoria">Middle Park</a> and <a href="https://en.wikipedia.org/wiki/Port_Melbourne,_Victoria" class="extiw" title="en:Port Melbourne, Victoria">Port Melbourne</a> bayside foreshore promenade',
			),
		).toBe(
			"Beach road between Middle Park and Port Melbourne bayside foreshore promenade",
		);
		expect(cleanDescription("Elwood Beach &amp; <a>Port Philip Bay</a>")).toBe(
			"Elwood Beach & Port Philip Bay",
		);
		expect(
			cleanDescription(
				"High Street, Preston, Victoria, Australia\nOriginal photograph taken by <a>Paul Fenwick</a>, 10th August 2004.",
			),
		).toBe(
			"High Street, Preston, Victoria, Australia Original photograph taken by Paul Fenwick, 10th August 2004.",
		);
		expect(
			cleanDescription(
				"",
				"Swan Street, Richmond",
				"Swan Street, Richmond.jpg",
			),
		).toBe("Swan Street, Richmond");
		expect(cleanDescription(undefined, undefined, "Kensington 2")).toBe(
			"Kensington 2",
		);
		const long = "word ".repeat(60).trim();
		const cut = cleanDescription(long);
		expect(cut.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
		expect(long.startsWith(cut)).toBe(true);
		expect(cut.endsWith("word")).toBe(true);
	});

	it("cuts at a word boundary and drops trailing separators", () => {
		expect(cutAtWord("short", 160)).toBe("short");
		expect(cutAtWord("one two three four", 9)).toBe("one two");
		expect(cutAtWord("one two, three", 9)).toBe("one two");
		expect(cutAtWord("x".repeat(50), 10)).toBe("xxxxxxxxxx");
	});
});

describe("graphic detection", () => {
	it.each([
		["Melbourne logo.png", true],
		["Brighton_seal.jpg", true],
		["Coat of arms of Melbourne.svg", true],
		["Coat_of_arms_of_Brighton.png", true],
		["Victoria emblem.jpg", true],
		["Flag of Australia.svg", true],
		["Australia Victoria metropolitan Melbourne location map.svg", true],
		["Melbourne locator map.png", true],
		["Map of Collingwood.png", true],
		["Yarra_Range_map.png", true],
		["Something-map.jpg", true],
		["Collingwood_aerial.jpg", false],
		["Swan Street, Richmond.jpg", false],
		["Balaclava VIC 3183, Australia - panoramio (9).jpg", false],
		["Hampshire Rd, Sunshine town centre.png", false],
		["Flagstaff Gardens.jpg", false],
		["Rathdowne st, carlton north.jpg", false],
		[undefined, false],
	])("%s → %s", (name, expected) => {
		expect(isGraphic(name)).toBe(expected);
	});
});

describe("thumbnail URLs", () => {
	const info = {
		url: "https://upload.wikimedia.org/wikipedia/commons/e/e0/Beach_Road%2C_Port_Melbourne.jpg?utm_source=commons",
		thumburl:
			"https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Beach_Road%2C_Port_Melbourne.jpg/1280px-Beach_Road%2C_Port_Melbourne.jpg?utm_source=commons",
	};
	const dir =
		"https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Beach_Road%2C_Port_Melbourne.jpg";

	it("serves the fixed widths Wikimedia renders and snaps a request to the nearest one", () => {
		expect([...THUMB_WIDTHS]).toEqual([500, 960, 1280, 1920]);
		expect(snapThumbWidth(480)).toBe(500);
		expect(snapThumbWidth(640)).toBe(500);
		expect(snapThumbWidth(800)).toBe(960);
		expect(snapThumbWidth(1280)).toBe(1280);
		expect(snapThumbWidth(1500)).toBe(1280);
		expect(snapThumbWidth(2000)).toBe(1920);
	});

	it('derives the 500 px file of the "480" variant from the API\'s 1280 px one', () => {
		expect(thumbAt(info, 480)).toBe(
			`${dir}/500px-Beach_Road%2C_Port_Melbourne.jpg`,
		);
		expect(thumbAt(info, 1920)).toBe(
			`${dir}/1920px-Beach_Road%2C_Port_Melbourne.jpg`,
		);
	});

	it("derives the thumbnail directory from the original URL when the API's thumburl is the original", () => {
		const small = {
			url: "https://upload.wikimedia.org/wikipedia/commons/a/aa/Grandview_Hotel%2C_Fairfield.jpg?utm_source=commons",
			thumburl:
				"https://upload.wikimedia.org/wikipedia/commons/a/aa/Grandview_Hotel%2C_Fairfield.jpg?utm_source=commons",
		};
		expect(thumbAt(small, 480)).toBe(
			"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/Grandview_Hotel%2C_Fairfield.jpg/500px-Grandview_Hotel%2C_Fairfield.jpg",
		);
		expect(thumbAt({ ...small, thumburl: null }, 480)).toBe(
			"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/Grandview_Hotel%2C_Fairfield.jpg/500px-Grandview_Hotel%2C_Fairfield.jpg",
		);
		// an original outside the Commons path: the original itself
		expect(
			thumbAt({ url: "https://example.org/x.jpg", thumburl: null }, 480),
		).toBe("https://example.org/x.jpg");
	});

	it("keeps the raster suffix of an SVG thumbnail", () => {
		expect(
			thumbAt(
				{
					url: "u",
					thumburl:
						"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Flag.svg/1280px-Flag.svg.png",
				},
				480,
			),
		).toBe(
			"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Flag.svg/500px-Flag.svg.png",
		);
	});
});

describe("converter detection", () => {
	const noSharp = async () => {
		throw new Error("Cannot find module 'sharp'");
	};
	const noFfmpeg = () => false;

	it("does not throw when sharp and ffmpeg are missing", async () => {
		await expect(
			detectConverter({ load: noSharp, hasFfmpeg: noFfmpeg }),
		).resolves.toBe("none");
		await expect(
			detectConverter({
				load: noSharp,
				hasFfmpeg: () => {
					throw new Error("ENOENT");
				},
			}),
		).resolves.toBe("none");
	});

	it("prefers sharp and falls back to ffmpeg", async () => {
		await expect(
			detectConverter({ load: async () => () => {}, hasFfmpeg: noFfmpeg }),
		).resolves.toBe("sharp");
		await expect(
			detectConverter({ load: noSharp, hasFfmpeg: () => true }),
		).resolves.toBe("ffmpeg");
	});

	it("reports this machine's converter once", async () => {
		const converter = await detectConverter();
		expect(["sharp", "ffmpeg", "none"]).toContain(converter);
		expect(await detectConverter()).toBe(converter);
		expect(converter === "none" ? ".jpg" : ".webp").toBe(
			outputExt(converter, "image/jpeg"),
		);
	});
});

/* ---- encoding ---- */

// a 64×64 noise PNG (a valid input for sharp and ffmpeg), built by hand so the test needs no image library
const crcTable = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});
const crc32 = (buffer) => {
	let c = 0xffffffff;
	for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
	const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
	const length = Buffer.alloc(4);
	const crc = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([length, body, crc]);
};
function noisePng(size = 64) {
	const stride = size * 3 + 1;
	const raw = Buffer.alloc(stride * size);
	let seed = 7;
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size * 3; x++) {
			seed = (seed * 1103515245 + 12345) & 0x7fffffff;
			raw[y * stride + 1 + x] = (seed >>> 16) & 0xff;
		}
	}
	const header = Buffer.alloc(13);
	header.writeUInt32BE(size, 0);
	header.writeUInt32BE(size, 4);
	header[8] = 8;
	header[9] = 2;
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		pngChunk("IHDR", header),
		pngChunk("IDAT", deflateSync(raw)),
		pngChunk("IEND", Buffer.alloc(0)),
	]);
}

/** The converter of this machine, detected once before the tests register. */
const converterHere = await detectConverter();

const imageTypeOf = (file) => {
	const bytes = readFileSync(file);
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
		return "image/jpeg";
	if (
		bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
		bytes.subarray(8, 12).toString("ascii") === "WEBP"
	)
		return "image/webp";
	return null;
};

describe("variants and caps", () => {
	let dir;
	beforeAll(() => {
		dir = mkdtempSync(path.join(tmpdir(), "urbanica-photos-"));
	});
	afterAll(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	it("shares the caps: 500 px ≤ 48 KB, large ≤ 180 KB, the directory under 40,000,000 bytes; targets 14 KB / 44 KB, floors q 20, the large variant 960 px for every tier", () => {
		expect(PHOTO_CAPS["480"]).toBe(48 * 1024);
		expect(PHOTO_CAPS["1280"]).toBe(180 * 1024);
		expect(PHOTO_CAPS.total).toBe(40_000_000);
		expect(TIER3_BUDGET.trimBytes).toBe(38 * 1024 * 1024);
		expect(TIER3_BUDGET.trimBytes).toBeLessThan(PHOTO_CAPS.total);
		expect(TIER3_BUDGET.trimBytes).toBeLessThan(TIER3_BUDGET.stopBytes);
		// decision 29 December 2026 (session 2): small, light pictures for a 740 px box
		expect(PHOTO_TARGETS["480"]).toBe(14 * 1024);
		expect(PHOTO_TARGETS["1280"]).toBe(44 * 1024);
		expect(PHOTO_FLOORS).toEqual({ 480: 20, 1280: 20 });
		expect(PHOTO_TARGETS["480"]).toBeLessThanOrEqual(PHOTO_CAPS["480"]);
		expect(PHOTO_TARGETS["1280"]).toBeLessThanOrEqual(PHOTO_CAPS["1280"]);
		// the tier-3 budget is only the stop-and-trim safety net: no byte targets of its own
		expect(TIER3_BUDGET).not.toHaveProperty("narrowMax");
		expect(TIER3_BUDGET).not.toHaveProperty("floor");
		expect(TIER3_BUDGET.wideWidth).toBe(960);
		expect(THUMB_WIDTHS).toContain(TIER3_BUDGET.wideWidth);
		// the large variant is 960 px for every tier, and the files carry the real widths in their names
		expect(VARIANT_WIDTHS).toEqual({ 480: 500, 1280: 960 });
		expect(VARIANT_WIDTHS[1280]).toBe(TIER3_BUDGET.wideWidth);
		expect(THUMB_WIDTHS).toContain(VARIANT_WIDTHS[480]);
		expect(VARIANT_WIDTHS[1280]).toBeLessThan(1280);
		expect(TIER3_BUDGET.stopBytes).toBeLessThan(40 * 1024 * 1024);
		expect(TIER3_BUDGET.trimBytes).toBeLessThan(PHOTO_CAPS.total);
		// the caps leave room for the most detailed photo at the floor (the heaviest 960 px file measured: 169 KB at q 20)
		expect(PHOTO_CAPS["1280"]).toBeGreaterThan(169 * 1024);
		expect(QUALITY_LADDER).toContain(PHOTO_FLOORS[1280]);
		expect(QUALITY_LADDER).toContain(PHOTO_FLOORS[480]);
		expect([...QUALITY_LADDER].sort((a, b) => a - b)).toEqual([
			...QUALITY_LADDER,
		]);
		expect(ACCEPTED_IMAGE_TYPES).toEqual([
			"image/jpeg",
			"image/png",
			"image/webp",
		]);
	});

	it("sniffs image types by magic bytes", () => {
		expect(sniffImageType(noisePng())).toBe("image/png");
		expect(
			sniffImageType(
				Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0]),
			),
		).toBe("image/jpeg");
		expect(sniffImageType(Buffer.from("RIFF....WEBPVP8 ", "ascii"))).toBe(
			"image/webp",
		);
		expect(sniffImageType(Buffer.alloc(16))).toBe(null);
		expect(sniffImageType(Buffer.alloc(3))).toBe(null);
	});

	it("copies the raw file unchanged without a converter and reports whether it fits", async () => {
		const raw = path.join(dir, "raw.jpg");
		const out = path.join(dir, "copy.jpg");
		writeFileSync(raw, Buffer.alloc(2048, 1));
		await expect(
			encodeVariant(raw, out, { target: 4096, converter: "none" }),
		).resolves.toMatchObject({
			ok: true,
			bytes: 2048,
			withinTarget: true,
			quality: null,
			tool: "none",
		});
		expect(readFileSync(out).equals(readFileSync(raw))).toBe(true);
		await expect(
			encodeVariant(raw, out, { target: 1024, converter: "none" }),
		).resolves.toMatchObject({
			ok: true,
			withinTarget: false,
			overHardCap: true,
		});
		await expect(
			encodeVariant(path.join(dir, "missing.jpg"), out, {
				target: 1024,
				converter: "none",
			}),
		).resolves.toMatchObject({ ok: false, tool: "none" });
	});

	it.skipIf(converterHere === "none")(
		"encodes WebP at the highest quality that fits, keeps the floor, and drops the floor only to meet the hard cap",
		async () => {
			const raw = path.join(dir, "noise.png");
			const out = path.join(dir, "noise.webp");
			writeFileSync(raw, noisePng());
			const roomy = await encodeVariant(raw, out, { target: 1024 * 1024 });
			expect(roomy).toMatchObject({
				ok: true,
				withinTarget: true,
				floorReached: false,
				capDriven: false,
				overHardCap: false,
				quality: QUALITY_LADDER.at(-1),
			});
			expect(roomy.bytes).toBe(statSync(out).size);
			expect(imageTypeOf(out)).toBe("image/webp");
			// nothing fits even at the ladder's minimum: the smallest result is kept and reported
			const squeezed = await encodeVariant(raw, out, { target: 10 });
			expect(squeezed).toMatchObject({
				ok: true,
				withinTarget: false,
				overHardCap: true,
				quality: QUALITY_LADDER[0],
			});
			// a floor above the target is kept while it stays under the hard cap
			const floored = await encodeVariant(raw, out, {
				target: 10,
				floor: 50,
				hardCap: 1024 * 1024,
			});
			expect(floored).toMatchObject({
				ok: true,
				withinTarget: false,
				floorReached: true,
				capDriven: false,
				overHardCap: false,
				quality: 50,
			});
			// the floor breaks the hard cap: it is dropped for this file down to the highest quality under the cap
			const at30 = await encodeVariant(raw, out, {
				target: 1,
				floor: 30,
				hardCap: 1024 * 1024,
			});
			expect(at30.quality).toBe(30);
			const capDriven = await encodeVariant(raw, out, {
				target: 10,
				floor: 50,
				hardCap: at30.bytes,
			});
			expect(capDriven).toMatchObject({
				ok: true,
				withinTarget: false,
				floorReached: false,
				capDriven: true,
				overHardCap: false,
				quality: 30,
			});
			expect(capDriven.bytes).toBe(at30.bytes);
			expect(imageTypeOf(out)).toBe("image/webp");
			await expect(
				encodeVariant(path.join(dir, "broken.png"), out, { target: 1024 }),
			).resolves.toMatchObject({ ok: false });
			expect(outputExt("sharp", "image/jpeg")).toBe(".webp");
			expect(outputExt("ffmpeg", "image/png")).toBe(".webp");
			expect(outputExt("none", "image/png")).toBe(".png");
		},
	);
});

/* ---- the product ---- */

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PHOTOS_JSON = path.join(ROOT, "public", "media", "photos.json");
const PHOTOS_DIR = path.join(ROOT, "public", "photos");
const OVERRIDES = path.join(ROOT, "scripts", "media", "photo-overrides.json");
const suburbIds = new Set(
	JSON.parse(
		readFileSync(path.join(ROOT, "public", "data", "suburbs.geojson"), "utf8"),
	).features.map((f) => f.properties.suburbId),
);
const hasProduct = existsSync(PHOTOS_JSON);
const readProduct = () => JSON.parse(readFileSync(PHOTOS_JSON, "utf8"));

describe("public/media/photos.json", () => {
	it.skipIf(!hasProduct)("parses with the Zod schema", () => {
		expect(() => photosFile.parse(readProduct())).not.toThrow();
	});

	it.skipIf(!hasProduct)("only names suburbs of suburbs.geojson", () => {
		const { photos } = readProduct();
		expect(Object.keys(photos).length).toBeGreaterThan(0);
		for (const id of Object.keys(photos))
			expect(suburbIds.has(id), id).toBe(true);
	});

	it.skipIf(!hasProduct)("gives every photo a complete free credit", () => {
		const { photos } = readProduct();
		for (const [id, photo] of Object.entries(photos)) {
			expect(photo.file.length, id).toBeGreaterThan(0);
			expect(photo.page, id).toMatch(
				/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/,
			);
			expect(
				classifyLicence({ LicenseShortName: photo.licence }),
				`${id} ${photo.licence}`,
			).toMatchObject({ ok: true });
			expect(photo.licenceUrl, id).toMatch(/^https:\/\//);
			expect(photo.artist.length, id).toBeGreaterThan(0);
			expect(photo.description.length, id).toBeGreaterThan(0);
			expect(Number.isInteger(photo.width) && photo.width > 0, id).toBe(true);
			expect(Number.isInteger(photo.height) && photo.height > 0, id).toBe(true);
		}
	});

	it.skipIf(!hasProduct)("records the actual width of every variant", () => {
		const { photos } = readProduct();
		for (const [id, photo] of Object.entries(photos)) {
			for (const [key, max] of [
				["480", 500],
				["1280", VARIANT_WIDTHS[1280]],
			]) {
				const width = photo.variantWidths?.[key];
				expect(Number.isInteger(width) && width > 0, `${id} ${key}`).toBe(true);
				expect(width, `${id} ${key}`).toBeLessThanOrEqual(max);
			}
		}
	});

	it.skipIf(!hasProduct)(
		"ships both variants on disk as WebP or JPEG within their caps",
		() => {
			const { photos } = readProduct();
			for (const [id, photo] of Object.entries(photos)) {
				for (const key of ["480", "1280"]) {
					const file = path.join(ROOT, "public", photo.variants[key]);
					expect(existsSync(file), `${id} ${photo.variants[key]}`).toBe(true);
					expect(["image/jpeg", "image/webp"], `${id} ${key}`).toContain(
						imageTypeOf(file),
					);
					expect(statSync(file).size, `${id} ${key}`).toBeLessThanOrEqual(
						PHOTO_CAPS[key],
					);
				}
			}
		},
	);

	it.skipIf(!hasProduct)(
		"keeps the directory under 40 MB and leaves no orphan file",
		() => {
			const { photos } = readProduct();
			const referenced = new Set(
				Object.values(photos).flatMap((photo) =>
					Object.values(photo.variants).map((v) => path.basename(v)),
				),
			);
			let total = 0;
			const files = readdirSync(PHOTOS_DIR);
			for (const file of files) {
				expect(referenced.has(file), `orphan ${file}`).toBe(true);
				total += statSync(path.join(PHOTOS_DIR, file)).size;
			}
			expect(total).toBeLessThanOrEqual(PHOTO_CAPS.total);
			expect(files.length).toBe(Object.keys(photos).length * 2);
		},
	);

	it.skipIf(!hasProduct || !existsSync(OVERRIDES))(
		"applies photo-overrides.json",
		() => {
			const { photos } = readProduct();
			const { replace, none } = JSON.parse(readFileSync(OVERRIDES, "utf8"));
			for (const [id, file] of Object.entries(replace)) {
				expect(photos[id], `replace ${id}`).toBeDefined();
				expect(photos[id].file).toBe(
					String(file)
						.replace(/^File:/, "")
						.replace(/_/g, " ")
						.trim(),
				);
			}
			for (const id of none) {
				expect(photos[id], `none ${id}`).toBeUndefined();
				expect(
					readdirSync(PHOTOS_DIR).some((file) => file.startsWith(`${id}-`)),
				).toBe(false);
			}
		},
	);
});
