/**
 * Image helpers for the photo pipeline (Agent F, scripts/media/build-photos.mjs):
 * classification of Commons licence metadata, cleaning of the credit fields
 * and the WebP conversion of downloaded thumbnails. Plain Node 24, no new
 * dependencies: `sharp` is used only when it is already installed (it arrives
 * with wrangler), otherwise the ffmpeg CLI; with neither, a raw download is
 * copied through unchanged under a .jpg name. All Wikimedia requests are made
 * by lib/wiki.mjs — nothing here fetches.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, readFileSync, statSync } from "node:fs";

import { stripHtml } from "./wiki.mjs";

/* ---- size targets (shared with the tests) ---- */

/**
 * The Wikimedia thumbnail width each contract variant is cut from (the
 * contract keys are historical: "480" is the 500 px file Wikimedia serves,
 * "1280" is the large variant). Decision of 29 December 2026 (session 2, the
 * owner asked for small, light pictures "similar to Google Maps"): the large
 * variant is 960 px for every tier — the photo box is 740 px wide on the
 * full page and 390 px on the phone sheet, so 960 px is crisp up to a 2×
 * screen and a 1280 px file was never shown at its own size. Files are
 * named after these widths (`<id>-500.webp`, `<id>-960.webp`).
 */
export const VARIANT_WIDTHS = Object.freeze({ 480: 500, 1280: 960 });

/**
 * Hard caps of public/photos, enforced by the product test: per "480"
 * variant (the 500 px file, 48 KB), per large variant (180 KB) and the
 * whole directory under 40,000,000 bytes (40 MB read strictly) for every
 * tier. The caps sit above what the most detailed photo takes at the
 * quality floor (measured 29 December 2026: the heaviest 960 px file is
 * about 150 KB at q 20), so in practice no file is encoded below the floor.
 */
export const PHOTO_CAPS = Object.freeze({
	480: 48 * 1024,
	1280: 180 * 1024,
	total: 40_000_000,
});

/**
 * Byte targets of one photo, every tier: the 500 px variant ≤ 14 KB (a
 * 52 px thumbnail on the desktop panel, the phone sheet on a 1× screen),
 * the 960 px variant ≤ 44 KB — about 60 KB a photo, so all 546 suburbs fit
 * under the 40 MB cap (session 1 shipped 371 photos at 107 KB each; the
 * first re-encode at floor q 25 averaged 76 KB, too much for full
 * coverage). Measured 29 December 2026 on the ten most detailed photos,
 * shown at the 740 px page width: q 20, 25, 30 and 40 are indistinguishable,
 * so the floor is q 20.
 */
export const PHOTO_TARGETS = Object.freeze({
	480: 14 * 1024,
	1280: 44 * 1024,
});

/** Quality floors of a photo: neither variant below WebP q 20 (a photo at the floor that is over its target is kept; only a hard cap may push a file lower). */
export const PHOTO_FLOORS = Object.freeze({
	480: 20,
	1280: 20,
});

/**
 * The safety net of the 40 MB cap for a tier-3 run (tier 3 is built last,
 * in population order): the run stops when the actual directory size
 * passes `stopBytes`, and after a tier-1/2 rebuild that grows the
 * directory, tier-3 photos go from the end of the population order until
 * the sum is under `trimBytes`. The per-photo share it reports —
 * (stopBytes − the bytes of tiers 1–2) / the tier-3 suburbs with a
 * candidate — is information for the report; the byte targets of every
 * photo are PHOTO_TARGETS.
 */
export const TIER3_BUDGET = Object.freeze({
	wideWidth: VARIANT_WIDTHS[1280],
	stopBytes: 38.5 * 1024 * 1024,
	/** After a tier-1/2 rebuild the directory may exceed it: tier-3 photos then go from the end of the population order until the sum is under this (38.0 MiB, so under 40,000,000 bytes). */
	trimBytes: 38 * 1024 * 1024,
});

export const QUALITY_LADDER = Object.freeze([
	8, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80,
]);

/** Longest description kept (cut at a word boundary). */
export const DESCRIPTION_MAX = 160;

/** Original formats whose thumbnails are downloaded (image/jpeg, image/png, image/webp). */
export const ACCEPTED_IMAGE_TYPES = Object.freeze([
	"image/jpeg",
	"image/png",
	"image/webp",
]);

/* ---- licence ---- */

/** Licence groups the site accepts, in the order the counts are reported, with their display labels. */
export const LICENCE_GROUPS = Object.freeze([
	"cc-by-sa",
	"cc-by",
	"cc0",
	"public-domain",
]);
export const LICENCE_LABELS = Object.freeze({
	"cc-by-sa": "CC BY-SA",
	"cc-by": "CC BY",
	cc0: "CC0",
	"public-domain": "public domain",
});

/** Licence URLs that Commons does not state per file. */
export const LICENCE_URLS = Object.freeze({
	cc0: "https://creativecommons.org/publicdomain/zero/1.0/",
	"public-domain": "https://commons.wikimedia.org/wiki/Commons:Public_domain",
	pdm: "https://creativecommons.org/publicdomain/mark/1.0/",
	index: "https://creativecommons.org/licenses/",
});

const text = (value) =>
	typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";

/** "CC-BY-SA-3.0", "cc by-sa 2.0" … → "CC BY-SA 3.0", "CC BY-SA 2.0"; the rest of the short name is kept. */
function ccShortName(group, short) {
	const m = /^cc[ _-]*by(?:[ _-]*sa)?[ _-]*(\d.*)$/i.exec(
		short.replace(/_/g, " ").trim(),
	);
	if (!m) return short;
	const sa = /^cc[ _-]*by[ _-]*sa/i.test(short) || group === "cc-by-sa";
	return `CC BY${sa ? "-SA" : ""} ${m[1]}`;
}

/** The CC deed URL: the Commons LicenseUrl when it is a CC licence page (always https), else one derived from the machine code, else the CC index. */
function ccUrl(meta, kind, machine) {
	const stated =
		typeof meta.LicenseUrl === "string"
			? meta.LicenseUrl.trim().replace(/^http:/i, "https:")
			: "";
	if (/^https:\/\/creativecommons\.org\/licenses\/(by|by-sa)\b/.test(stated))
		return { url: stated.replace(/\/?$/, "/"), derived: false };
	const m = new RegExp(`cc-${kind}-(\\d+(?:\\.\\d+)?)(?:-([a-z]{2}))?`).exec(
		machine,
	);
	if (m)
		return {
			url: `https://creativecommons.org/licenses/${kind}/${m[1]}/${m[2] ? `${m[2]}/` : ""}`,
			derived: true,
		};
	return { url: LICENCE_URLS.index, derived: true };
}

/**
 * Classification of a Commons file's extmetadata ({ LicenseShortName,
 * UsageTerms, License, LicenseUrl, Copyrighted }).
 *
 * Allowed: CC BY (any version), CC BY-SA (any version), CC0 and public domain
 * ("Public domain", PDM, Copyrighted = False). Everything else — CC BY-NC,
 * CC BY-ND, GFDL only, fair use, "copyrighted", unknown — is refused; a file
 * with an NC or ND clause is refused even when a CC licence is named beside it.
 * GFDL/CC BY-SA dual licences pass as CC BY-SA (the licence the site uses).
 *
 * Resolves { ok: true, group, licence, licenceUrl, urlDerived } where
 * `licence` is the short name as Commons states it (normalised) and
 * `licenceUrl` is always https, or { ok: false, licence, reason }.
 */
export function classifyLicence(meta = {}) {
	const short = text(meta.LicenseShortName);
	const terms = text(meta.UsageTerms).toLowerCase();
	const machine = text(meta.License).toLowerCase();
	const all = `${short} ${terms} ${machine}`.toLowerCase();
	const refuse = (reason) => ({
		ok: false,
		licence: short || machine || "unknown licence",
		reason,
	});
	if (/fair use|all rights reserved/.test(all))
		return refuse("not a free licence");
	if (/\bnc\b|non-?commercial/.test(all))
		return refuse("CC BY-NC: non-commercial licences are not used");
	if (/\bnd\b|no-?deriv/.test(all))
		return refuse("CC BY-ND: no-derivatives licences are not used");

	const family =
		/cc[- ]?by[- ]?sa\b/.test(all) ||
		/attribution[- ]share[- ]alike/.test(terms)
			? "cc-by-sa"
			: /\bcc[- ]?by\b/.test(all) || /attribution\b/.test(terms)
				? "cc-by"
				: null;
	if (family) {
		const version = /(\d+\.\d+)/.exec(short) ?? /(\d+(?:\.\d+)?)/.exec(machine);
		const label = short
			? ccShortName(family, short)
			: `${LICENCE_LABELS[family]}${version ? ` ${version[1]}` : ""}`;
		const { url, derived } = ccUrl(
			meta,
			family === "cc-by-sa" ? "by-sa" : "by",
			machine,
		);
		return {
			ok: true,
			group: family,
			licence: label,
			licenceUrl: url,
			urlDerived: derived,
		};
	}
	if (
		/\bcc0\b/.test(all) ||
		/cc[- ]?zero\b/.test(all) ||
		/commons zero/.test(terms)
	) {
		return {
			ok: true,
			group: "cc0",
			licence: "CC0",
			licenceUrl: LICENCE_URLS.cc0,
			urlDerived: false,
		};
	}
	if (
		/public domain|\bpdm?\b/.test(all) ||
		String(meta.Copyrighted).toLowerCase() === "false"
	) {
		const mark = /\bpdm\b|public domain mark/.test(all);
		return {
			ok: true,
			group: "public-domain",
			licence: mark ? "Public domain mark" : "Public domain",
			licenceUrl: mark ? LICENCE_URLS.pdm : LICENCE_URLS["public-domain"],
			urlDerived: false,
		};
	}
	if (/\bgfdl\b/.test(all)) return refuse("GFDL only");
	if (/copyrighted/.test(all)) return refuse("copyrighted, no free licence");
	return refuse(
		short ? `licence not in the allowed list: ${short}` : "no licence stated",
	);
}

/* ---- credits ---- */

/** Truncates `text` to `max` characters at a word boundary; trailing separators are dropped. */
export function cutAtWord(text, max) {
	if (text.length <= max) return text;
	const head = text.slice(0, max + 1);
	const cut = head.lastIndexOf(" ");
	const out =
		cut >= Math.floor(max / 2) ? head.slice(0, cut) : text.slice(0, max);
	return out.replace(/[\s,;:.…-]+$/, "");
}

export const UNKNOWN_AUTHOR = "Unknown author";
/** Credit values that are a note, not an author. */
const NOT_A_NAME =
	/^(own work|self[- ]photographed|self[- ]published work|unknown|unspecified|anonymous|various)$/i;
/** A credit segment longer than this is prose (a request for donations, an upload note), not a name. */
const NAME_SEGMENT_MAX = 80;
/** Commons' upload-note wording around a name, in the order it is unwrapped. */
const ARTIST_BOILERPLATE = [
	// a "File:x.jpg:" reference prefix names the source file, not a person
	[/^file:[^:]*:\s*/i, ""],
	[/^the original uploader was\s+(.+)$/i, "$1"],
	[
		/^no machine-readable author provided\.?\s*(\S.*?)\s+assumed \(based on copyright claims\)\.?$/i,
		"$1 (assumed)",
	],
	[/^(.+?)\s+at\s+(English Wikipedia|en\.wikipedia)\.?$/i, "$1 ($2)"],
	// the derivative worker stays credited as its own part: "X derivative work: Y" → "X; derivative work: Y"
	[/\s+derivative work:\s*/g, "; derivative work: "],
	// a bare note names nobody: the segment is dropped
	[/^no machine-readable (author|source) provided\.?$/i, ""],
];

/**
 * One credit segment with Commons' boilerplate unwrapped: a leading
 * "File:x.jpg:" reference is dropped; a leading "User:" is dropped; "The
 * original uploader was X at English Wikipedia." → "X (English Wikipedia)";
 * "No machine-readable author provided. X assumed (based on copyright
 * claims)." → "X (assumed)"; "X at en.wikipedia" → "X (en.wikipedia)";
 * "File:x.jpg: X derivative work: Y" → "X; derivative work: Y". Never cut.
 */
export function cleanArtistSegment(segment) {
	let out = segment.trim();
	for (const [pattern, replacement] of ARTIST_BOILERPLATE)
		out = out.replace(pattern, replacement);
	return out.replace(/^user:/i, "").trim();
}

/**
 * The artist line: Commons `Artist` (HTML) through stripHtml. List and block
 * elements are read as separate segments joined with "; " (a derivative
 * worker stays credited), each unwrapped by cleanArtistSegment; a
 * "File:x.jpg:" reference prefix is dropped, and when some segments are short
 * (names, roles) the long prose segments are left out. "Own work" and the
 * like, or nothing usable, give "Unknown author". The line is never cut.
 */
export function cleanArtist(value) {
	const segments = String(value ?? "")
		.split(/<\s*\/?\s*(?:li|ul|ol|p|br|div|table|tr|td|th|center)\b[^>]*>/i)
		.map((segment) => stripHtml(segment))
		// a "File:x.jpg:" link prefix names the source file, not a person; an interwiki link keeps its prefix ("en:User:X")
		.map((segment) =>
			segment
				.replace(/^file:[^:]*:\s*/i, "")
				.replace(/^file:.*$/i, "")
				.replace(/^[a-z-]+:(?=user:)/i, "")
				.replace(/^[\s;,:-]+|[\s;,:]+$/g, ""),
		)
		.filter(Boolean)
		.map(cleanArtistSegment)
		.filter(Boolean);
	if (segments.length === 0) return UNKNOWN_AUTHOR;
	const names = segments.filter(
		(segment) => segment.length <= NAME_SEGMENT_MAX,
	);
	const artist = (names.length > 0 ? names : segments).join("; ");
	return !artist || NOT_A_NAME.test(artist) || !/[a-z]{2,}/i.test(artist)
		? UNKNOWN_AUTHOR
		: artist;
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Commons itself truncates some link texts ("Dragan Jankovic Faza…"). When the
 * text before the ellipsis is the start of a name that appears complete in
 * the file's own description or attribution, that complete form is used;
 * otherwise the artist line is returned unchanged (a name is never invented).
 */
export function completeArtist(artist, ...sources) {
	const end = /(…|\.\.\.)$/.exec(artist);
	if (!end) return artist;
	const stem = artist.slice(0, artist.length - end[1].length);
	const prefix = artist.slice(0, artist.length - stem.length - end[1].length);
	const text = sources
		.map((source) => stripHtml(String(source ?? "")))
		.join(" ");
	const found = new RegExp(`\\b${escapeRegExp(stem)}[\\w'’-]+`).exec(text);
	return found ? `${prefix}${found[0]}` : artist;
}

/**
 * The description: Commons `ImageDescription` (HTML) through stripHtml,
 * collapsed and cut to 160 characters at a word boundary; when empty, the
 * fallbacks in order (ObjectName, then the file name without its extension).
 */
export function cleanDescription(value, ...fallbacks) {
	for (const candidate of [value, ...fallbacks]) {
		const text = cutAtWord(stripHtml(String(candidate ?? "")), DESCRIPTION_MAX);
		if (text) return text;
	}
	return "";
}

/** True for a page image that is a graphic, not a photo: a logo, seal, coat of arms, emblem, flag, locator or map, or an SVG. Underscores are read as spaces. */
export function isGraphic(fileName) {
	if (typeof fileName !== "string") return false;
	if (/\.svg$/i.test(fileName.trim())) return true;
	const pattern =
		/\blogos?\b|\bseals?\b|coat[-_ ]of[-_ ]arms|\bemblems?\b|\bflags?\b|locator|\bmap of\b|[-_ ]map\./i;
	return pattern.test(fileName) || pattern.test(fileName.replace(/_/g, " "));
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The image type by magic bytes: image/jpeg, image/png, image/webp or null. */
export function sniffImageType(buffer) {
	if (
		buffer.length >= 3 &&
		buffer[0] === 0xff &&
		buffer[1] === 0xd8 &&
		buffer[2] === 0xff
	)
		return "image/jpeg";
	if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_MAGIC))
		return "image/png";
	if (
		buffer.length >= 12 &&
		buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
		buffer.subarray(8, 12).toString("ascii") === "WEBP"
	)
		return "image/webp";
	return null;
}

/* ---- conversion ---- */

let sharpFactory = null;
let defaultConverter = null;

async function loadSharp() {
	if (sharpFactory) return sharpFactory;
	const { default: sharp } = await import("sharp");
	// a 1×1 encode proves the native library is installed, not only the wrapper
	await sharp({
		create: { width: 1, height: 1, channels: 3, background: "#000000" },
	})
		.webp()
		.toBuffer();
	sharpFactory = sharp;
	return sharp;
}

const probeFfmpeg = () =>
	spawnSync("ffmpeg", ["-hide_banner", "-version"], {
		encoding: "utf8",
		timeout: 15_000,
	}).status === 0;

async function detect({ load = loadSharp, hasFfmpeg = probeFfmpeg }) {
	try {
		await load();
		return "sharp";
	} catch {
		// sharp is not installed or its binary does not load: try ffmpeg
	}
	try {
		if (hasFfmpeg()) return "ffmpeg";
	} catch {
		// ffmpeg cannot be probed
	}
	return "none";
}

/**
 * The image converter of this machine: "sharp", "ffmpeg" or "none". Never
 * throws — a missing tool is reported as "none". The default detection runs
 * once and is reused; `dependencies` ({ load, hasFfmpeg }) replace the sharp
 * loader and the ffmpeg probe (for tests) and bypass the cache.
 */
export function detectConverter(dependencies) {
	if (dependencies) return detect(dependencies);
	defaultConverter ??= detect({});
	return defaultConverter;
}

/**
 * Converts `input` to WebP at `quality` (0–100) and writes `output`.
 * sharp: sharp(input).webp({ quality }).toFile(output); ffmpeg:
 * ffmpeg -y -loglevel error -i in -c:v libwebp -quality N -map_metadata -1 out.
 * `converter` defaults to the detected one; "none" throws.
 */
export async function toWebp(input, output, quality, converter) {
	const tool = converter ?? (await detectConverter());
	if (tool === "sharp") {
		// the photo preset and the highest effort spend 2× the time for ~17 % fewer bytes at the same quality
		await (await loadSharp())(input)
			.webp({ quality, preset: "photo", effort: 6 })
			.toFile(output);
	} else if (tool === "ffmpeg") {
		const result = spawnSync(
			"ffmpeg",
			[
				"-y",
				"-loglevel",
				"error",
				"-i",
				input,
				"-c:v",
				"libwebp",
				"-preset",
				"photo",
				"-compression_level",
				"6",
				"-quality",
				String(quality),
				"-map_metadata",
				"-1",
				output,
			],
			{ encoding: "utf8", timeout: 120_000 },
		);
		if (result.status !== 0)
			throw new Error(`ffmpeg exit ${result.status}: ${result.stderr?.trim()}`);
	} else {
		throw new Error("no image converter (sharp or ffmpeg) is available");
	}
	return { tool, bytes: statSync(output).size };
}

/**
 * Produces `output` from the raw thumbnail `rawPath` as WebP at the highest
 * quality of the ladder that fits `target` (a binary search), never below
 * `floor`. When even the floor exceeds `hardCap`, the floor is dropped for
 * this file and the highest quality under the hard cap is kept (`capDriven`);
 * when nothing fits even at the ladder's minimum, the smallest result is
 * kept (`overHardCap`). Without a converter the raw bytes are copied
 * unchanged.
 * Resolves { ok: true, bytes, quality, withinTarget, floorReached,
 * capDriven, overHardCap, tool } or { ok: false, error, tool }.
 */
export async function encodeVariant(
	rawPath,
	outPath,
	{
		target,
		hardCap = target,
		floor = QUALITY_LADDER[0],
		converter,
		ladder = QUALITY_LADDER,
	} = {},
) {
	const tool = converter ?? (await detectConverter());
	if (tool === "none") {
		try {
			copyFileSync(rawPath, outPath);
			const bytes = statSync(outPath).size;
			return {
				ok: true,
				bytes,
				quality: null,
				withinTarget: bytes <= target,
				floorReached: false,
				capDriven: false,
				overHardCap: bytes > hardCap,
				tool,
			};
		} catch (error) {
			return { ok: false, error: error.message, tool };
		}
	}
	/** The highest of `qualities` whose file stays within `limit`, or null (a binary search: the file shrinks as the quality drops). */
	const highest = async (qualities, limit) => {
		let lo = 0;
		let hi = qualities.length - 1;
		let fit = -1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			const { bytes } = await toWebp(rawPath, outPath, qualities[mid], tool);
			if (bytes <= limit) {
				fit = mid;
				lo = mid + 1;
			} else hi = mid - 1;
		}
		return fit >= 0 ? qualities[fit] : null;
	};
	try {
		let quality = await highest(
			ladder.filter((q) => q >= floor),
			target,
		);
		let capDriven = false;
		if (quality === null) {
			// nothing at or above the floor fits the target: keep the floor unless it breaks the hard cap
			const { bytes } = await toWebp(rawPath, outPath, floor, tool);
			if (bytes > hardCap) {
				quality = await highest(
					ladder.filter((q) => q < floor),
					hardCap,
				);
				capDriven = quality !== null;
			} else quality = floor;
		}
		if (quality === null) quality = ladder[0];
		// the search leaves the last tried quality in outPath: write the chosen one
		const { bytes } = await toWebp(rawPath, outPath, quality, tool);
		return {
			ok: true,
			bytes,
			quality,
			withinTarget: bytes <= target,
			floorReached: quality === floor && bytes > target,
			capDriven,
			overHardCap: bytes > hardCap,
			tool,
		};
	} catch (error) {
		return { ok: false, error: error.message, tool };
	}
}

/**
 * The pixel width of an image file, read with sharp when it is installed,
 * else `fallback` (the served width of the URL, or the original's width).
 */
export async function imageWidth(file, fallback) {
	try {
		const metadata = await (await loadSharp())(file).metadata();
		return Number.isInteger(metadata.width) && metadata.width > 0
			? metadata.width
			: fallback;
	} catch {
		return fallback;
	}
}

/**
 * The file extension of a site variant: .webp with a converter; without one
 * the raw type keeps its own (.jpg for JPEG, .png for PNG, .webp for WebP).
 */
export function outputExt(converter, imageType) {
	if (converter !== "none") return ".webp";
	return imageType === "image/png"
		? ".png"
		: imageType === "image/webp"
			? ".webp"
			: ".jpg";
}

/** The image type of a file on disk by its magic bytes (see sniffImageType). */
export const fileTypeOnDisk = (file) => sniffImageType(readFileSync(file));
