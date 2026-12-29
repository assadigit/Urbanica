#!/usr/bin/env node
// Build public/media/photos.json and public/photos/ — one freely licensed
// Commons photo per Melbourne suburb (Agent F, media lane, photos pipeline).
//
// Run: node scripts/media/build-photos.mjs --tier <1|2|3|all> [--only id1,id2] [--overrides] [--force]
//   --tier 1  the 35 inner suburbs (suburbs.geojson `inner`); --tier 2  the
//   list in scripts/media/tiers.json; --tier 3  every other suburb, largest
//   population first (public/media/facts.json, waited for up to 20 minutes);
//   --only    named suburbs of any tier; --overrides re-applies
//   scripts/media/photo-overrides.json (`replace` = use that Commons file,
//   `none` = no photo: entry and files removed) over any tier; --force
//   rebuilds every photo of the run (a refetch: raw downloads are deleted).
//
// Choice of photo: the page image of the suburb's Wikipedia article ("<Name>,
// Victoria" or the title in scripts/media/titles.json), checked file by file
// on Commons: graphics (logos, seals, maps, SVG) and licences other than CC
// BY, CC BY-SA, CC0 or public domain are skipped and recorded. Each photo is
// two thumbnails — the large one and the "480" variant, which Wikimedia
// serves at 500 px — converted to WebP within byte targets (VARIANT_WIDTHS,
// PHOTO_TARGETS / PHOTO_FLOORS in lib/images.mjs):
//   every tier: the large variant is Wikimedia's 960 px thumbnail (the photo
//   box is 740 px wide on the page, 390 px on the phone; decision of
//   29 December 2026 — session 1 shipped tiers 1–2 at 1280 px), 500 px ≤ 16 KB
//   and 960 px ≤ 50 KB, never below WebP q 40;
//   tier 3 is budgeted as the safety net of the cap: per photo =
//   (38.5 MB − the bytes of tiers 1–2) / the tier-3 suburbs with a candidate,
//   500 px ≤ 16 KB first and the 960 px variant the rest; a floor is dropped
//   only when it would break a hard cap ("cap-driven", recorded); the run
//   goes in population order and stops only when the actual directory size
//   passes 38.5 MB (the projection is reported, not stopped on).
// Hard caps for every tier (the product test): 500 px ≤ 40 KB, large ≤ 120 KB,
// the directory under 40,000,000 bytes. A suburb whose photo cannot be built whole gets none.
// Files are named after their widths: <suburbId>-500.webp and <suburbId>-960.webp
// (the "480" / "1280" keys of photos.json are historical; each entry's
// variantWidths states the real width of its files).
// Idempotent and resumable: a suburb whose files and entry exist within the
// hard caps is skipped unless it is in the override list. Raw downloads go to
// /tmp/urbanica-media-cache/raw/ and are deleted after the conversion. Every
// request goes through lib/wiki.mjs (User-Agent with a contact address, at
// most 4 requests per second over all media processes, retries with back-off).
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import {
	ACCEPTED_IMAGE_TYPES,
	LICENCE_GROUPS,
	LICENCE_LABELS,
	PHOTO_CAPS,
	PHOTO_TARGETS,
	PHOTO_FLOORS,
	TIER3_BUDGET,
	UNKNOWN_AUTHOR,
	VARIANT_WIDTHS,
	cleanArtist,
	cleanDescription,
	classifyLicence,
	completeArtist,
	detectConverter,
	encodeVariant,
	imageWidth,
	isGraphic,
	outputExt,
	sniffImageType,
} from "./lib/images.mjs";
import {
	cleanUrl,
	download,
	imageInfo,
	lanePath,
	log,
	pageImages,
	readJson,
	sleep,
	thumbAt,
	writeJson,
} from "./lib/wiki.mjs";

const PHOTOS_JSON = "public/media/photos.json";
const PHOTOS_DIR = "public/photos";
const SOURCES_MD = "public/media/SOURCES.md";
const OVERRIDES_JSON = "scripts/media/photo-overrides.json";
const TIERS_JSON = "scripts/media/tiers.json";
const TITLES_JSON = "scripts/media/titles.json";
const SUBURBS_GEOJSON = "public/data/suburbs.geojson";
const FACTS_JSON = "public/media/facts.json";
const REPORT_JSON = "scripts/media/reports/photos-build.json";
const REPORT_MD = "scripts/media/reports/photos-build.md";
const REVIEW_JSON = "scripts/media/reports/photos-review.json";
const RAW_DIR =
	process.env.URBANICA_MEDIA_RAW_DIR ??
	path.join("/tmp", "urbanica-media-cache", "raw");
/** The API takes at most 50 titles or files per request. */
const API_BATCH = 50;
const FACTS_POLL_MS = 15_000;
const FACTS_WAIT_MS = 20 * 60_000;
/** Tier-3 progress is logged every this many suburbs. */
const PROGRESS_EVERY = 25;
/** Only names of at least this length are looked for in a file name or description. */
const PLACE_NAME_MIN = 4;

/* ---- small helpers ---- */

const chunk = (list, size) =>
	Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
		list.slice(i * size, i * size + size),
	);
const compareIds = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The Commons file name as the API states it: no "File:", spaces instead of underscores. */
const canonicalName = (file) =>
	String(file ?? "")
		.replace(/^File:/, "")
		.replace(/_/g, " ")
		.trim();
/** Served width of a thumbnail URL ("…/500px-Name.jpg"), or null when it is the original. */
const servedWidth = (url) => Number(/\/(\d+)px-/.exec(url)?.[1] ?? 0) || null;
/** "N KB" of a byte count, or "unknown" when it was not recorded. */
const kb = (bytes) =>
	bytes === null || bytes === undefined
		? "unknown"
		: `${(bytes / 1024).toFixed(1)} KB`;
const median = (values) => {
	if (values.length === 0) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = sorted.length >> 1;
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function parseArgs(argv) {
	const options = { tier: null, only: [], overrides: false, force: false };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--tier") options.tier = argv[++i] ?? "";
		else if (arg === "--only")
			options.only = (argv[++i] ?? "")
				.split(",")
				.map((id) => id.trim().toLowerCase())
				.filter(Boolean);
		else if (arg === "--overrides") options.overrides = true;
		else if (arg === "--force") options.force = true;
		else
			throw new Error(
				`unknown argument "${arg}". Usage: --tier <1|2|3|1,2|all> [--only id1,id2] [--overrides] [--force]`,
			);
	}
	if (
		options.tier === null &&
		options.only.length === 0 &&
		!options.overrides
	) {
		throw new Error(
			"nothing to do. Usage: --tier <1|2|3|1,2|all> [--only id1,id2] [--overrides] [--force]",
		);
	}
	const tiers =
		options.tier === null
			? []
			: options.tier
					.split(",")
					.map((t) => t.trim())
					.filter(Boolean);
	if (
		options.tier !== null &&
		!(
			tiers.join(",") === "all" ||
			(tiers.length > 0 && tiers.every((t) => ["1", "2", "3"].includes(t)))
		)
	)
		throw new Error(
			`--tier must be 1, 2, 3, a comma list of them, or all (got "${options.tier}")`,
		);
	return options;
}

/* ---- titles ---- */

/** Wikipedia titles to try for a suburb, in order, each { title, variant }: the titles.json entry, "<Name>, Victoria", then the case variants. */
function titleCandidates(suburbId, name, titles) {
	const out = [];
	const add = (title, variant = false) => {
		if (title && !out.some((c) => c.title === title))
			out.push({ title, variant });
	};
	add(titles[suburbId]);
	add(`${name}, Victoria`);
	// "Bellfield (greater Melbourne)" → "Bellfield, Victoria"
	const bare = name.replace(/\s*\(.*\)\s*$/, "").trim();
	if (bare !== name) add(`${bare}, Victoria`, true);
	// "Mccrae" → "McCrae", "Mcmahons Creek" → "McMahons Creek"
	const mc = /^(Mc|Mac)([a-z])(.*)$/.exec(name);
	if (mc) add(`${mc[1]}${mc[2].toUpperCase()}${mc[3]}, Victoria`, true);
	return out;
}

/**
 * Page images of the suburbs' articles, trying each suburb's candidate
 * titles in turn. Resolves { resolved: Map suburbId → { title, file, variant },
 * unresolved: [{ suburbId, tried }] } — a title that resolves only through a
 * case or parenthetical variant is reported with `variant: true` (titles.json
 * can adopt it).
 */
async function resolveTitles(suburbs, titles) {
	const resolved = new Map();
	const candidates = new Map(
		[...suburbs].map(([id, p]) => [id, titleCandidates(id, p.name, titles)]),
	);
	let pending = [...suburbs.keys()];
	for (let round = 0; pending.length > 0; round++) {
		const wanted = [
			...new Set(pending.map((id) => candidates.get(id)[round].title)),
		];
		const found = new Map();
		for (const batch of chunk(wanted, API_BATCH)) {
			for (const [title, file] of await pageImages(batch))
				found.set(title, file);
		}
		const next = [];
		for (const id of pending) {
			const candidate = candidates.get(id)[round];
			const file = found.get(candidate.title);
			if (file)
				resolved.set(id, {
					title: candidate.title,
					file,
					variant: candidate.variant,
				});
			else if (candidates.get(id)[round + 1] !== undefined) next.push(id);
		}
		pending = next;
	}
	return {
		resolved,
		unresolved: [...suburbs.keys()]
			.filter((id) => !resolved.has(id))
			.map((id) => ({
				suburbId: id,
				tried: candidates.get(id).map((c) => c.title),
			})),
	};
}

/* ---- tiers ---- */

async function tierIds(tier, inner, tier2, suburbs) {
	if (tier === "1") return inner;
	if (tier === "2") return [...tier2];
	await waitForFacts();
	const rest = [...suburbs.keys()].filter(
		(id) => !inner.includes(id) && !tier2.has(id),
	);
	return populationOrder(rest, suburbs, readJson(FACTS_JSON));
}

/** Tier 3 order: population descending, then the suburbs without a population by name. */
function populationOrder(ids, suburbs, facts) {
	const population = (id) => facts.suburbs?.[id]?.population?.value;
	const name = (id) => suburbs.get(id)?.name ?? id;
	return [...ids].sort((a, b) => {
		const pa = population(a);
		const pb = population(b);
		if (pa != null && pb != null)
			return pb - pa || name(a).localeCompare(name(b));
		if (pa != null) return -1;
		if (pb != null) return 1;
		return name(a).localeCompare(name(b));
	});
}

/** Waits for build-facts.mjs's product (the tier-3 order needs it), polling every 15 s for up to 20 minutes. */
async function waitForFacts() {
	const deadline = Date.now() + FACTS_WAIT_MS;
	while (!existsSync(lanePath(FACTS_JSON))) {
		if (Date.now() >= deadline)
			throw new Error(
				`${FACTS_JSON} did not appear within 20 minutes; run build-facts.mjs first`,
			);
		log(`waiting for ${FACTS_JSON} (tier 3 is ordered by population)`);
		await sleep(FACTS_POLL_MS);
	}
}

/* ---- files ---- */

/** Project-relative path of a raw download: the wiki client writes under the project root, so a /tmp path is expressed relative to it. */
const rawRel = (abs) => path.relative(lanePath("."), abs);
/** Variant files on disk: today's `-500` / `-960` names and session 1's `-480` / `-1280` ones (recognised so a rebuild removes them as orphans). */
const VARIANT_FILE = /^[a-z0-9-]+-(480|500|960|1280)\.(webp|jpg|png)$/;
const isVariantFile = (file) => VARIANT_FILE.test(file);
const fileBytes = (sitePath) => {
	const abs = lanePath(`public${sitePath}`);
	return existsSync(abs) ? statSync(abs).size : null;
};

/** Removes every variant file of a suburb (any width name or extension) under public/photos/. */
function deleteVariantFiles(suburbId) {
	const prefix = new RegExp(
		`^${suburbId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(480|500|960|1280)\\.[a-z]+$`,
	);
	for (const file of readdirSync(lanePath(PHOTOS_DIR))) {
		if (prefix.test(file)) unlinkSync(lanePath(`${PHOTOS_DIR}/${file}`));
	}
}

/* ---- one photo ---- */

/** The API's answer for the 480 px thumbnail of a file (Commons serves it at the nearest standard width), or the original URL. */
async function apiThumbUrl(info) {
	const answer = (await imageInfo([info.title], 480)).get(info.title);
	return cleanUrl(answer?.thumburl ?? info.url);
}

/** The name of another suburb that appears in a photo's name or description (a sign the photo shows another place). */
function otherPlaceNamed(text, suburbId, suburbs) {
	const haystack = text.toLowerCase();
	const own = suburbs.get(suburbId)?.name.toLowerCase() ?? "";
	for (const [id, p] of suburbs) {
		if (
			id === suburbId ||
			id === "melbourne" ||
			p.name.length < PLACE_NAME_MIN ||
			own.includes(p.name.toLowerCase())
		)
			continue;
		if (new RegExp(`\\b${p.name.toLowerCase()}\\b`).test(haystack))
			return p.name;
	}
	return null;
}

/**
 * What one photo may take, in bytes. Tiers 1–2: the fixed targets. Tier 3:
 * `perPhoto` is the budget share; the 500 px variant takes up to
 * TIER3_BUDGET.narrowMax of it first, the large variant the rest; neither
 * goes below its floor quality. The large variant is Wikimedia's 960 px
 * thumbnail for every tier (VARIANT_WIDTHS).
 */
/** What one variant may take: the byte target searched for, and the hard cap a floor may not break. */
function budgetOf(id, tierOf, tier3) {
	if (tierOf(id) !== 3)
		return {
			narrow: { target: PHOTO_TARGETS[480], hardCap: PHOTO_CAPS[480] },
			wide: { target: PHOTO_TARGETS[1280], hardCap: PHOTO_CAPS[1280] },
			perPhoto: null,
			wideWidth: VARIANT_WIDTHS[1280],
			floor: PHOTO_FLOORS,
		};
	return {
		narrow: {
			target: Math.min(tier3.perPhoto, TIER3_BUDGET.narrowMax),
			hardCap: PHOTO_CAPS[480],
		},
		wide: null,
		perPhoto: tier3.perPhoto,
		wideWidth: TIER3_BUDGET.wideWidth,
		floor: TIER3_BUDGET.floor,
	};
}

/** The over-target record of one shipped variant: why it is above its target (floor, cap-driven) and whether it breaks a hard cap. */
function overTargetRecord(id, key, bytes, target, hardCap, quality, floor) {
	return {
		suburbId: id,
		variant: key,
		bytes,
		target,
		quality,
		floorReached: quality !== null && quality === floor,
		capDriven: quality !== null && quality < floor,
		overHardCap: bytes > hardCap,
	};
}

/** Every shipped file above its byte target (tiers 1–2: PHOTO_TARGETS; tier 3: TIER3_BUDGET.narrowMax for the 500 px variant, the budget share minus it for the large one), read from the files on disk — complete after any run. */
function overTargetOf(photos, qualityById, tierOf, tier3) {
	const out = [];
	for (const [id, entry] of Object.entries(photos)) {
		const tier3Photo = tierOf(id) === 3;
		const narrowBytes = fileBytes(entry.variants["480"]);
		for (const key of ["480", "1280"]) {
			const bytes = fileBytes(entry.variants[key]);
			if (bytes === null) continue;
			const target = tier3Photo
				? key === "480"
					? Math.min(tier3.perPhoto, TIER3_BUDGET.narrowMax)
					: Math.max(0, tier3.perPhoto - (narrowBytes ?? 0))
				: PHOTO_TARGETS[key];
			if (bytes <= target) continue;
			out.push(
				overTargetRecord(
					id,
					key,
					bytes,
					target,
					PHOTO_CAPS[key],
					qualityById[id]?.[key] ?? null,
					tier3Photo ? TIER3_BUDGET.floor[key] : PHOTO_FLOORS[key],
				),
			);
		}
	}
	return out;
}

/**
 * Downloads both thumbnails of a file into the raw cache and converts them
 * into public/photos/ (the 500 px variant first, so a budgeted large variant
 * knows what is left). `state.narrowViaApi` remembers that a constructed
 * 500 px URL is not served so later photos ask the API straight away.
 * Resolves { ok: true, entry, notes, overTarget } or { ok: false, reason, detail }.
 */
async function buildPhoto(
	{ id, info, licence, source, budget },
	converter,
	state,
	suburbs,
) {
	const meta = info.extmetadata ?? {};
	const rawWide = path.join(RAW_DIR, `${id}-large.jpg`);
	const rawNarrow = path.join(RAW_DIR, `${id}-small.jpg`);
	const notes = [];
	const overTarget = [];
	const cleanup = () => {
		rmSync(rawWide, { force: true });
		rmSync(rawNarrow, { force: true });
	};
	// the API states the format; the bytes are sniffed only when it does not
	const typeOf = (raw, downloaded) => {
		if (typeof info.mime === "string" && info.mime)
			return info.mime.toLowerCase();
		return (
			sniffImageType(readFileSync(raw)) ?? `unrecognised (${downloaded.mime})`
		);
	};
	const fetch = async (url, raw) => {
		try {
			const result = await download(url, rawRel(raw));
			if (!result.ok) return { ok: false, detail: `HTTP ${result.status}` };
			const type = typeOf(raw, result);
			if (!ACCEPTED_IMAGE_TYPES.includes(type))
				return { ok: false, detail: `${type} file` };
			return { ok: true, type };
		} catch (error) {
			return { ok: false, detail: error.message };
		}
	};

	// thumbAt() snaps to the served widths (480 → 500; 960, 1280 and 1920 are served) and derives the thumbnail directory from the original URL; the large variant asks for 960 px
	// an original narrower than a requested width is taken as the original: Wikimedia would else upscale it
	const thumbFor = (width) =>
		Number(info.width) <= width ? cleanUrl(info.url) : thumbAt(info, width);
	const wideUrl = thumbFor(budget.wideWidth);
	const constructed = thumbFor(480);
	let narrowUrl = state.narrowViaApi ? await apiThumbUrl(info) : constructed;

	const wide = await fetch(wideUrl, rawWide);
	if (!wide.ok) {
		cleanup();
		return {
			ok: false,
			reason: "download failed",
			detail: `${budget.wideWidth} px thumbnail: ${wide.detail}`,
		};
	}
	let narrow = await fetch(narrowUrl, rawNarrow);
	if (!narrow.ok && narrowUrl === constructed) {
		state.narrowViaApi = true;
		log(
			`500 px thumbnail of ${info.title}: ${narrow.detail}; asking the API for its URL`,
		);
		narrowUrl = await apiThumbUrl(info);
		narrow = await fetch(narrowUrl, rawNarrow);
	}
	if (!narrow.ok) {
		cleanup();
		return {
			ok: false,
			reason: "download failed",
			detail: `500 px thumbnail: ${narrow.detail}`,
		};
	}
	state.narrowServedWidth = servedWidth(narrowUrl);

	// the actual widths of the two files (an original narrower than the requested width is served at its own width)
	state.measured ??= 0;
	const widths = {
		480: await imageWidth(
			rawNarrow,
			servedWidth(narrowUrl) ?? Number(info.width),
		),
		1280: await imageWidth(rawWide, servedWidth(wideUrl) ?? Number(info.width)),
	};
	// the 500 px variant first: a budgeted large variant takes what is left of the photo's share
	const outputs = {};
	const encode = async (key, raw, type, { target, hardCap }) => {
		const ext = outputExt(converter, type);
		const result = await encodeVariant(
			raw,
			lanePath(`${PHOTOS_DIR}/${id}-${key}${ext}`),
			{ target, hardCap, floor: budget.floor[key] },
		);
		if (!result.ok) {
			cleanup();
			deleteVariantFiles(id);
			return {
				ok: false,
				reason: "conversion failed",
				detail: `${key}: ${result.error}`,
			};
		}
		outputs[key] = {
			// the file is named after the variant's width ("-500", "-960"), whatever the real width of a narrow original
			path: `/photos/${id}-${VARIANT_WIDTHS[key]}${ext}`,
			quality: result.quality,
			bytes: result.bytes,
			width: widths[key],
		};
		if (!result.withinTarget)
			overTarget.push(
				overTargetRecord(
					id,
					key,
					result.bytes,
					target,
					hardCap,
					result.quality,
					budget.floor[key],
				),
			);
		return { ok: true };
	};
	const narrowEncoded = await encode(
		"480",
		rawNarrow,
		narrow.type,
		budget.narrow,
	);
	if (!narrowEncoded.ok) return narrowEncoded;
	const wideEncoded = await encode("1280", rawWide, wide.type, {
		target:
			budget.wide?.target ?? Math.max(0, budget.perPhoto - outputs[480].bytes),
		hardCap: budget.wide?.hardCap ?? PHOTO_CAPS[1280],
	});
	if (!wideEncoded.ok) return wideEncoded;
	cleanup();

	// notes for the review list
	const originalWidth = Number(info.width);
	if (originalWidth < VARIANT_WIDTHS[1280])
		notes.push(`original is only ${originalWidth} px wide`);
	if (source === "override") notes.push("override chosen by the coordinator");
	const fileBase = info.title.replace(/\.[a-z0-9]+$/i, "");
	const description = cleanDescription(
		meta.ImageDescription,
		meta.ObjectName,
		fileBase,
	);
	const cleaned = cleanArtist(meta.Artist);
	const artist = completeArtist(
		cleaned,
		description,
		meta.ImageDescription,
		meta.ObjectName,
		meta.Attribution,
		meta.Credit,
	);
	if (artist === UNKNOWN_AUTHOR) notes.push("no author on Commons");
	else if (artist !== cleaned)
		notes.push("truncated on Commons; completed from the description");
	else if (/…$|\.\.\.$/.test(artist)) notes.push("truncated on Commons");
	if (licence.urlDerived)
		notes.push(
			`licence URL derived from the machine code (${licence.licence})`,
		);
	const other = otherPlaceNamed(`${info.title} ${description}`, id, suburbs);
	if (other) notes.push(`names another place: ${other}`);

	return {
		ok: true,
		entry: {
			file: info.title,
			page: info.descriptionurl.replace(/^http:/i, "https:"),
			licence: licence.licence,
			licenceUrl: licence.licenceUrl,
			artist,
			description,
			width: originalWidth,
			height: Number(info.height),
			variants: { 480: outputs[480].path, 1280: outputs[1280].path },
			variantWidths: { 480: widths[480], 1280: widths[1280] },
		},
		notes,
		overTarget,
		quality: { 480: outputs[480].quality, 1280: outputs[1280].quality },
	};
}

/* ---- reports ---- */

function statsOf(photos, tierOf) {
	const byTier = { 1: 0, 2: 0, 3: 0 };
	const byGroup = Object.fromEntries(LICENCE_GROUPS.map((g) => [g, 0]));
	const byLicence = {};
	for (const [id, entry] of Object.entries(photos)) {
		byTier[tierOf(id)] += 1;
		const { group } = classifyLicence({ LicenseShortName: entry.licence });
		if (group in byGroup) byGroup[group] += 1;
		byLicence[entry.licence] = (byLicence[entry.licence] ?? 0) + 1;
	}
	return { photos: Object.keys(photos).length, byTier, byGroup, byLicence };
}

/** Per tier: photos, files, bytes; per variant: byte and quality min/median/max. */
function tierStats(photos, tierOf, qualityById) {
	const tiers = Object.fromEntries(
		[1, 2, 3].map((t) => [
			t,
			{
				photos: 0,
				files: 0,
				bytes: 0,
				variants: Object.fromEntries(
					["480", "1280"].map((key) => [key, { bytes: [], qualities: [] }]),
				),
			},
		]),
	);
	for (const [id, entry] of Object.entries(photos)) {
		const tier = tiers[tierOf(id)];
		tier.photos += 1;
		for (const key of ["480", "1280"]) {
			const bytes = fileBytes(entry.variants[key]);
			if (bytes === null) continue;
			tier.files += 1;
			tier.bytes += bytes;
			tier.variants[key].bytes.push(bytes);
			const quality = qualityById[id]?.[key];
			if (quality !== null && quality !== undefined)
				tier.variants[key].qualities.push(quality);
		}
	}
	for (const tier of Object.values(tiers)) {
		for (const key of ["480", "1280"]) {
			const { bytes, qualities } = tier.variants[key];
			tier.variants[key] = {
				files: bytes.length,
				minBytes: bytes.length ? Math.min(...bytes) : 0,
				medianBytes: median(bytes),
				maxBytes: bytes.length ? Math.max(...bytes) : 0,
				minQuality: qualities.length ? Math.min(...qualities) : null,
				medianQuality: median(qualities),
				maxQuality: qualities.length ? Math.max(...qualities) : null,
			};
		}
	}
	return tiers;
}

function directoryStats() {
	let total = 0;
	let biggest = { file: null, bytes: 0 };
	let files = 0;
	for (const file of readdirSync(lanePath(PHOTOS_DIR))) {
		const abs = lanePath(`${PHOTOS_DIR}/${file}`);
		if (!statSync(abs).isFile()) continue;
		const bytes = statSync(abs).size;
		total += bytes;
		files += 1;
		if (bytes > biggest.bytes) biggest = { file, bytes };
	}
	return { files, total, biggest };
}

function renderSources({
	generated,
	stats,
	tiers,
	converter,
	narrowServedWidth,
	overrides,
	tier3,
	outcome,
}) {
	const licences = LICENCE_GROUPS.map(
		(g) => `${stats.byGroup[g]} ${LICENCE_LABELS[g]}`,
	);
	const tierCounts = [1, 2, 3]
		.map((t) => `tier ${t}: ${stats.byTier[t]}`)
		.join(", ");
	const table = [
		"| File | Publisher | Dataset | Licence | Download |",
		"|---|---|---|---|---|",
		`| photos.json, ../photos/*.${converter === "none" ? "jpg" : "webp"} (${stats.photos} photos; ${tierCounts}) | Wikimedia Foundation (Wikimedia Commons); each file under its own licence by its uploader | One photo per Melbourne suburb: the Wikipedia article's page image, checked file by file on Commons (graphics and licences outside the allowed set are skipped), or the coordinator's manual choice (see Manual choices). Two thumbnails per photo, 960 px and the ${narrowServedWidth} px one, converted to ${converter === "none" ? "unchanged JPEG" : "WebP"} (decision 29 December 2026: the photo box is 740 px wide on the page and 390 px on the phone, so no 1280 px file is shipped); an original narrower than a requested width is served at its own width — the actual widths are in each entry's \`variantWidths\`. Fetched through the Commons API (\`imageinfo\`) from thumb.wikimedia.org (upload.wikimedia.org for an original) | Per file as Commons states it: ${licences.join(", ")} — artist, licence, licence URL and file page are recorded per photo in photos.json | https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url&#124;size&#124;mime&#124;extmetadata&iiurlwidth=960, https://en.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=name |`,
		"| facts.json | Wikimedia Foundation (Wikipedia); built by `scripts/media/build-facts.mjs` | Suburb facts from each article's infobox | CC BY-SA 4.0 (article text); the article URL is in each entry's `source` | https://en.wikipedia.org/w/api.php?action=parse |",
	].join("\n");
	const manual = Object.entries(overrides.replaceDetails ?? {});
	const manualLines = [
		manual.length === 0
			? "- None applied."
			: `- ${manual.length} photos replaced after the coordinator's visual review (2026-12-29), each under the same licence check: ${manual.map(([id, file]) => `${id} → ${file}`).join("; ")}.`,
		`- Suburbs with no photo by choice (\`none\`): ${overrides.none.length > 0 ? overrides.none.join(", ") : "none"}.`,
	];
	const tier3Line = outcome?.stopped
		? `Tier 3 stopped before ${outcome.stopped.before}; ${outcome.built} of ${outcome.planned} candidate photos are in place (the directory passed 38.5 MB when the run stopped; ${kb(outcome.stopped.used)} recorded, projected total ${kb(outcome.stopped.projected)}); the remaining tier-3 suburbs have no photo.`
		: `Tier 3 stops adding photos only when the actual directory size passes 38.5 MB (now ${kb(tiers[3].bytes)} for ${tiers[3].photos} photos).`;
	const droppedLine = outcome?.dropped?.length
		? ` ${outcome.dropped.length} tier-3 photo(s) were then dropped from the end of the population order (back to ${outcome.dropped[0].suburbId}, rank ${outcome.dropped[0].rank} of ${outcome.dropped[0].of}) for the 40 MB cap (${outcome.built} remain).`
		: "";
	return `# Sources and credits for the files in this directory

Generated ${generated.slice(0, 10)} by \`scripts/media/build-photos.mjs\` (Agent F, media lane). Licence summaries; the licence text governs. Each photo carries its own credit in \`photos.json\` (artist, licence, licence URL and the Commons file page), shown beside the photo on the site.

${table}

## Sizes

- Every tier: 500 px variant ≤ ${kb(PHOTO_TARGETS[480])}, large (960 px) variant ≤ ${kb(PHOTO_TARGETS[1280])}, neither below WebP q ${PHOTO_FLOORS[1280]} (tiers 1–2: ${tiers[1].photos + tiers[2].photos} photos, ${kb(tiers[1].bytes + tiers[2].bytes)}). The files are named \`<suburbId>-500.webp\` and \`<suburbId>-960.webp\`; the keys of photos.json ("480", "1280") are historical.
- Tier 3 is budgeted as the safety net of the cap: what tiers 1–2 leave of the 38.5 MB line (${kb(tier3.remainingBytes)} for ${tier3.photoCount} candidate photos, ${kb(tier3.perPhoto)} per photo) — 500 px ≤ ${kb(tier3.narrowMax)} first, the 960 px variant the rest, floors dropped only to meet a hard cap (then it is dropped for that file) (${tiers[3].photos} photos, ${kb(tiers[3].bytes)}). ${tier3Line}${droppedLine}
- Hard caps for every tier (checked by the product test): 500 px ≤ ${kb(PHOTO_CAPS[480])}, large variant ≤ ${kb(PHOTO_CAPS[1280])}, the directory under ${PHOTO_CAPS.total.toLocaleString("en-AU")} bytes (40 MB read strictly; the sum is kept under ${kb(TIER3_BUDGET.trimBytes)}) — tier-3 photos beyond it are dropped from the end of the population order ("dropped for the 40 MB cap").

## Manual choices (\`scripts/media/photo-overrides.json\`)

${manualLines.join("\n")}

## API endpoints used (all through \`scripts/media/lib/wiki.mjs\`)

- Page images: \`https://en.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=name&pilimit=50&redirects=1&format=json&formatversion=2&maxlag=5\` with \`titles\` = the suburbs' article titles ("<Name>, Victoria" or the title in \`scripts/media/titles.json\`), 50 per request.
- File information and licence: \`https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960\` (and \`iiurlwidth=480\` when a constructed thumbnail URL is not served) with \`titles\` = "File:<name>" for ≤ 50 files per request. \`extmetadata\` gives LicenseShortName, License, UsageTerms, LicenseUrl, Copyrighted, Artist and ImageDescription.
- Thumbnails: \`thumburl\` values and the served widths (500, 960, 1280, 1920 px — Wikimedia renders no others) under thumb.wikimedia.org/wikipedia/commons/thumb/, or upload.wikimedia.org for an original narrower than the requested width. The "480" variant is the ${narrowServedWidth} px file; every tier uses the 960 px one as its large variant (decision 29 December 2026: the photo box is 740 px wide on the page, 390 px on the phone).

## Fetch rules

- Every request carries the User-Agent "UrbanicaMediaBot/1.0 (https://github.com/assadigit/Urbanica; urbanica@atomicmail.io)" — a contact address, as Wikimedia's User-Agent policy asks.
- At most 4 requests per second over all media processes: one request at a time, each process keeps its own requests ≥ 250 ms apart and reads a shared timestamp log (\`/tmp/urbanica-media-rate.log\`) so concurrent pipelines stay under the limit.
- 429, 5xx and network errors retry with exponential back-off and honour Retry-After; \`maxlag\` is set to 5 and honoured; a 404 is a definitive answer.

## Credit lines for the site footer (REQUEST to Agent D and Agent A)

- "Photos: Wikimedia Commons (each under its own free licence; credited beside each photo)"
- "Suburb facts: Wikipedia (CC BY-SA 4.0)"

## Notes

- No Google Maps or other non-free images, ever; a suburb without a usable free photo gets no photo (the reasons are in \`scripts/media/reports/photos-build.json\`).
- Manual choices live in \`scripts/media/photo-overrides.json\` (\`replace\`: a Commons file instead of the page image, under the same licence check; \`none\`: no photo).
`;
}

/** "min–max (median m)" of a variant's WebP qualities, or "none" for a tier without photos. */
const qualityRange = ({ minQuality, medianQuality, maxQuality }) =>
	minQuality === null
		? "none"
		: `${minQuality}–${maxQuality} (median ${medianQuality})`;

function renderReportMarkdown(report) {
	const tierLine = (tier, t) =>
		`- Tier ${tier}: ${t.photos} photos, ${t.files} files, ${kb(t.bytes)}; 500 px variant ${kb(t.variants[480].medianBytes)} median, WebP q ${qualityRange(t.variants[480])}; 960 px variant ${kb(t.variants[1280].medianBytes)} median, q ${qualityRange(t.variants[1280])}`;
	const lines = [
		"# Photos build report",
		"",
		`Generated ${report.generated}. Tiers run: ${report.run.tiers.join(", ") || "-"}${report.run.only.length ? `; only: ${report.run.only.join(", ")}` : ""}${report.run.overrides ? "; overrides re-applied" : ""}${report.run.force ? "; forced rebuild" : ""}. Converter: ${report.run.converter}.`,
		"",
		`Photos: ${report.stats.photos} (tier 1: ${report.stats.byTier["1"]}, tier 2: ${report.stats.byTier["2"]}, tier 3: ${report.stats.byTier["3"]}); built this run: ${report.run.built}, skipped as already built: ${report.run.skipped}.`,
		"",
		`Files: ${report.bytes.files} in public/photos/, ${report.bytes.total.toLocaleString("en-AU")} bytes (${(report.bytes.total / 1024 / 1024).toFixed(2)} MiB) of the 40,000,000-byte bound; biggest ${report.bytes.biggest.file} (${kb(report.bytes.biggest.bytes)}).`,
		"",
		"Per-tier totals and WebP quality (min / median / max per variant):",
		...[1, 2, 3].map((t) => tierLine(t, report.tiers[t])),
		"",
		`Byte targets (every tier): the large variant is Wikimedia's 960 px thumbnail (decision 29 December 2026: the photo box is 740 px wide on the page, 390 px on the phone; session 1 shipped tiers 1–2 at 1280 px) — tiers 1–2: 500 px ≤ ${kb(PHOTO_TARGETS[480])}, large ≤ ${kb(PHOTO_TARGETS[1280])} (floors q ${PHOTO_FLOORS[480]} / q ${PHOTO_FLOORS[1280]}). Tier 3 — budgeted as the safety net of the cap: ${kb(report.targets.tier3.perPhoto)} per photo (${kb(report.targets.tier3.remainingBytes)} of the ${kb(report.targets.tier3.stopBytes)} line for ${report.targets.tier3.photoCount} candidates), 500 px ≤ ${kb(report.targets.tier3.narrowMax)} first, the 960 px variant the rest, floors q ${report.targets.tier3.floor[480]} / q ${report.targets.tier3.floor[1280]} dropped only to meet a hard cap; the run stops when the actual directory size passes the line (the projection is reported, not stopped on).`,
		report.tier3Outcome?.stopped
			? `Tier 3 stopped before ${report.tier3Outcome.stopped.before} (run of ${report.tier3Outcome.run}); ${report.tier3Outcome.built} of ${report.tier3Outcome.planned} candidate photos are in place: directory ${kb(report.tier3Outcome.stopped.used)} when it passed the line, projected total ${kb(report.tier3Outcome.stopped.projected)}; the rest have no photo ("stopped at the 38.5 MB budget").${report.tier3Outcome.reached?.lastBuilt ? ` The run got through rank ${report.tier3Outcome.reached.rank} of ${report.tier3Outcome.reached.of} tier-3 suburbs in population order (last photo built: ${report.tier3Outcome.reached.lastBuilt}).` : ""}`
			: report.tier3Outcome
				? `Tier 3 built: ${report.tier3Outcome.built} of ${report.tier3Outcome.planned} candidate photos (run of ${report.tier3Outcome.run}); last photo built ${report.tier3Outcome.reached.lastBuilt ?? "none"}, rank ${report.tier3Outcome.reached.rank} of ${report.tier3Outcome.reached.of} in population order.`
				: "Tier 3 has not been run.",
		report.tier3Outcome?.dropped?.length
			? `Dropped for the 40 MB cap: ${report.tier3Outcome.dropped.length} tier-3 photo(s) from the end of the population order (${report.tier3Outcome.dropped.at(-1).suburbId}, rank ${report.tier3Outcome.dropped.at(-1).rank}, back to ${report.tier3Outcome.dropped[0].suburbId}, rank ${report.tier3Outcome.dropped[0].rank}) so the sum stays under ${kb(TIER3_BUDGET.trimBytes)} (40,000,000 bytes); ${report.tier3Outcome.built} tier-3 photos remain.`
			: "",
		"",
		"Licences as built:",
		...Object.entries(report.stats.byLicence)
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([name, n]) => `- ${n} × ${name}`),
		"",
	];
	const overHard = report.overTarget.filter((o) => o.overHardCap);
	const capDriven = report.overTarget.filter(
		(o) => !o.overHardCap && o.capDriven,
	);
	const floors = report.overTarget.filter(
		(o) => !o.overHardCap && !o.capDriven,
	);
	if (overHard.length === 0)
		lines.push(
			`Every file is within the hard caps (60 KB / ${kb(PHOTO_CAPS[1280])}).`,
		);
	else {
		lines.push("Over the hard caps (the test fails until they are replaced):");
		for (const o of overHard)
			lines.push(
				`- ${o.suburbId} ${o.variant}: ${kb(o.bytes)} > ${kb(PHOTO_CAPS[o.variant])} (q ${o.quality})`,
			);
	}
	if (report.capDriven?.length > 0) {
		lines.push(
			"",
			"Cap-driven: the quality floor was dropped so the file stays under its hard cap:",
		);
		for (const o of report.capDriven)
			lines.push(
				`- ${o.suburbId} ${o.variant}: q ${o.quality}, ${kb(o.bytes)}`,
			);
	}
	if (capDriven.length > 0) {
		lines.push("", "Cap-driven and above the byte target:");
		for (const o of capDriven)
			lines.push(
				`- ${o.suburbId} ${o.variant}: ${kb(o.bytes)} > ${kb(o.target)} (q ${o.quality})`,
			);
	}
	if (floors.length > 0) {
		lines.push(
			"",
			"Above the byte target at the quality floor (under the hard cap, kept):",
		);
		for (const o of floors)
			lines.push(
				`- ${o.suburbId} ${o.variant}: ${kb(o.bytes)} > ${kb(o.target)} (q ${o.quality}${o.floorReached ? ", floor" : ""})`,
			);
	}
	lines.push(
		"",
		"Suburbs without a photo (full list with reasons in photos-build.json):",
	);
	const grouped = new Map();
	for (const w of report.without) {
		if (!grouped.has(w.reason)) grouped.set(w.reason, []);
		grouped.get(w.reason).push(w);
	}
	for (const [reason, items] of grouped) {
		lines.push(
			`- ${reason} (${items.length}, tier ${[...new Set(items.map((w) => w.tier))].join("/")})`,
		);
		if (reason.startsWith("stopped"))
			lines.push(
				`  - from ${items[0].suburbId} to ${items.at(-1).suburbId} in population order`,
			);
		else {
			for (const w of items.slice(0, 40))
				lines.push(`  - ${w.suburbId}${w.detail ? ` — ${w.detail}` : ""}`);
			if (items.length > 40) lines.push(`  - … and ${items.length - 40} more`);
		}
	}
	if (report.unresolvedTitles.length > 0) {
		lines.push("", "Titles that did not resolve:");
		for (const u of report.unresolvedTitles)
			lines.push(
				`- ${u.suburbId}: tried ${u.tried.map((t) => `"${t}"`).join(", ")}`,
			);
	}
	if (Object.keys(report.resolvedVariants).length > 0) {
		lines.push(
			"",
			"Resolved through a case or parenthetical variant (titles.json can adopt these):",
		);
		for (const [id, title] of Object.entries(report.resolvedVariants))
			lines.push(`- ${id}: "${title}"`);
	}
	if (
		report.overridesApplied.replace.length > 0 ||
		report.overridesApplied.none.length > 0
	) {
		lines.push("", "Overrides applied:");
		for (const id of report.overridesApplied.replace)
			lines.push(
				`- replace ${id}: ${report.overridesApplied.replaceDetails[id] ?? ""}`,
			);
		for (const id of report.overridesApplied.none) lines.push(`- none ${id}`);
	}
	if (report.orphansRemoved.length > 0)
		lines.push("", `Orphan files removed: ${report.orphansRemoved.join(", ")}`);
	if (report.failed.length > 0)
		lines.push(
			"",
			"Rebuilds that failed:",
			...report.failed.map((f) => `- ${f.suburbId}: ${f.reason} (${f.detail})`),
		);
	lines.push(
		"",
		"Visual review list: scripts/media/reports/photos-review.json (tier 1 and 2).",
		"",
	);
	return lines.join("\n");
}

/* ---- main ---- */

async function main() {
	const options = parseArgs(process.argv.slice(2));
	const geojson = readJson(SUBURBS_GEOJSON);
	const suburbs = new Map(
		geojson.features.map((f) => [f.properties.suburbId, f.properties]),
	);
	const tier2 = new Set(readJson(TIERS_JSON).tier2);
	const titles = readJson(TITLES_JSON);
	const overrides = existsSync(lanePath(OVERRIDES_JSON))
		? readJson(OVERRIDES_JSON)
		: { replace: {}, none: [] };
	const replace = overrides.replace ?? {};
	const none = new Set(overrides.none ?? []);
	const inner = geojson.features
		.filter((f) => f.properties.inner === true)
		.map((f) => f.properties.suburbId);
	const tierOf = (id) => (inner.includes(id) ? 1 : tier2.has(id) ? 2 : 3);

	for (const id of [
		...tier2,
		...Object.keys(replace),
		...none,
		...options.only,
	]) {
		if (!suburbs.has(id))
			throw new Error(`unknown suburbId "${id}" (not in ${SUBURBS_GEOJSON})`);
	}

	const runTiers =
		options.tier === "all"
			? ["1", "2", "3"]
			: options.tier === null
				? []
				: options.tier
						.split(",")
						.map((t) => t.trim())
						.filter(Boolean);
	const ids = [
		...new Set([
			...options.only,
			...(
				await Promise.all(
					runTiers.map((t) => tierIds(t, inner, tier2, suburbs)),
				)
			).flat(),
		]),
	];
	const forced = options.overrides ? Object.keys(replace) : [];

	mkdirSync(lanePath(PHOTOS_DIR), { recursive: true });
	mkdirSync(RAW_DIR, { recursive: true });
	mkdirSync(path.dirname(lanePath(REPORT_JSON)), { recursive: true });
	const converter = await detectConverter();
	log(
		`converter: ${converter}; ${ids.length} suburb(s) in this run${forced.length ? `, ${forced.length} override(s)` : ""}${options.force ? ", forced rebuild" : ""}`,
	);

	const previous = existsSync(lanePath(PHOTOS_JSON))
		? readJson(PHOTOS_JSON)
		: { generated: null, photos: {} };
	const photos = { ...previous.photos };
	const previousReport = existsSync(lanePath(REPORT_JSON))
		? readJson(REPORT_JSON)
		: null;
	// notes and qualities of photos not rebuilt this run are carried over (the served width is a global fact, kept in the report only)
	const notesById = Object.fromEntries(
		Object.entries(previousReport?.notes ?? {}).map(([id, notes]) => [
			id,
			notes.filter((note) => !note.startsWith("480 variant served at")),
		]),
	);
	const qualityById = { ...(previousReport?.quality ?? {}) };
	/** Removes a suburb's photo whole: files, entry, review notes. */
	const dropPhoto = (id) => {
		deleteVariantFiles(id);
		delete photos[id];
		delete notesById[id];
		delete qualityById[id];
	};

	// "none": no photo for the suburb — entry and files go, whatever the tier
	const noneApplied = [];
	for (const id of none) {
		if (!photos[id]) continue;
		dropPhoto(id);
		noneApplied.push(id);
		log(`none ${id}: entry and files removed`);
	}

	// idempotent: skip what exists within the hard caps, unless the overrides force a rebuild
	const withdrawn = new Set(
		(previousReport?.overridesApplied?.replace ?? []).filter(
			(id) => !replace[id],
		),
	);
	const fits = (id) => {
		const entry = photos[id];
		if (!entry) return false;
		return ["480", "1280"].every(
			(key) =>
				fileBytes(entry.variants[key]) !== null &&
				fileBytes(entry.variants[key]) <= PHOTO_CAPS[key],
		);
	};
	const work = [];
	let skipped = 0;
	let skippedTier3 = 0;
	for (const id of ids) {
		if (none.has(id)) continue;
		if (
			!forced.includes(id) &&
			!withdrawn.has(id) &&
			!options.force &&
			fits(id)
		) {
			skipped += 1;
			if (tierOf(id) === 3) skippedTier3 += 1;
		} else work.push(id);
	}
	for (const id of forced) {
		if (!work.includes(id) && !none.has(id)) work.push(id);
	}
	log(`${skipped} already built, ${work.length} to build`);

	// pass 1: which file each suburb uses and whether it passes the checks
	const needTitles = work.filter(
		(id) => !replace[id] && (withdrawn.has(id) || !photos[id]),
	);
	const { resolved, unresolved } = await resolveTitles(
		new Map(needTitles.map((id) => [id, suburbs.get(id)])),
		titles,
	);
	const pageImage = (id) => canonicalName(resolved.get(id)?.file);
	const sourceOf = (id) =>
		replace[id]
			? "override"
			: withdrawn.has(id)
				? "page-image"
				: photos[id]
					? "entry"
					: "page-image";
	const fileOf = (id) =>
		canonicalName(
			replace[id] ??
				(withdrawn.has(id)
					? pageImage(id)
					: (photos[id]?.file ?? pageImage(id))),
		);
	const infos = new Map();
	for (const batch of chunk(
		[...new Set(work.map(fileOf).filter(Boolean))],
		API_BATCH,
	)) {
		for (const [name, info] of await imageInfo(batch, VARIANT_WIDTHS[1280]))
			infos.set(name, info);
	}
	const infoOf = (file) =>
		infos.get(file) ??
		[...infos].find(
			([name]) => name.toLowerCase() === file.toLowerCase(),
		)?.[1] ??
		null;

	const plans = [];
	const without = new Map();
	const recordWithout = (id, reason, detail = "") => {
		without.set(id, {
			suburbId: id,
			tier: tierOf(id),
			reason,
			detail,
			title: resolved.get(id)?.title ?? null,
		});
		// a withdrawn override leaves its photo behind: when nothing usable takes its place, it goes
		if (withdrawn.has(id) && photos[id]) {
			log(`withdrawn override ${id}: ${photos[id].file} removed — ${reason}`);
			dropPhoto(id);
		}
	};
	for (const id of needTitles) {
		if (!resolved.has(id))
			recordWithout(
				id,
				"title did not resolve",
				"no page image for any tried title",
			);
	}
	for (const id of work) {
		const source = sourceOf(id);
		const file = fileOf(id);
		if (!file) {
			if (!without.has(id))
				recordWithout(id, "no page image", resolved.get(id)?.title ?? "");
			continue;
		}
		const info = infoOf(file);
		if (!info) {
			recordWithout(id, "file not on Commons", file);
			continue;
		}
		if (
			!(
				Number.isInteger(info.width) &&
				info.width > 0 &&
				Number.isInteger(info.height) &&
				info.height > 0
			)
		) {
			recordWithout(
				id,
				"not a still image",
				`${file} (${info.width}×${info.height})`,
			);
			continue;
		}
		if (source !== "override" && isGraphic(file)) {
			recordWithout(id, "graphic", file);
			continue;
		}
		const mime = typeof info.mime === "string" ? info.mime.toLowerCase() : "";
		if (mime && !ACCEPTED_IMAGE_TYPES.includes(mime)) {
			recordWithout(id, "unsupported format", `${file} (${mime})`);
			continue;
		}
		const licence = classifyLicence(info.extmetadata);
		if (!licence.ok) {
			recordWithout(
				id,
				"licence not allowed",
				`${licence.licence} — ${licence.reason}`,
			);
			continue;
		}
		plans.push({ id, source, info, licence });
	}
	log(
		`${plans.length} photo(s) to download; ${without.size} suburb(s) without one so far`,
	);

	// tier 3 is budgeted before any download: what tiers 1–2 leave of the stop line, shared over the tier-3 suburbs with a candidate
	const bytesOf = (entry) =>
		(fileBytes(entry.variants["480"]) ?? 0) +
		(fileBytes(entry.variants["1280"]) ?? 0);
	const tier3Plans = plans.filter((plan) => tierOf(plan.id) === 3);
	const tier12Bytes = Object.entries(photos)
		.filter(([id]) => tierOf(id) !== 3)
		.reduce((sum, [, entry]) => sum + bytesOf(entry), 0);
	const photoCount = tier3Plans.length + skippedTier3;
	const remainingBytes = Math.max(0, TIER3_BUDGET.stopBytes - tier12Bytes);
	const tier3 = {
		perPhoto: photoCount > 0 ? Math.floor(remainingBytes / photoCount) : 0,
		remainingBytes,
		tier12Bytes,
		photoCount,
		narrowMax: TIER3_BUDGET.narrowMax,
		wideWidth: TIER3_BUDGET.wideWidth,
		floor: TIER3_BUDGET.floor,
		stopBytes: TIER3_BUDGET.stopBytes,
		active: tier3Plans.length > 0,
		built: 0,
		stopped: null,
		reached: null,
	};
	// a run without tier-3 plans keeps reporting the budget of the last tier-3 run
	const tier3Budget = tier3.active
		? tier3
		: (previousReport?.targets?.tier3 ?? tier3);
	if (tier3.active)
		log(
			`tier 3 budget: ${kb(remainingBytes)} of the ${kb(tier3.stopBytes)} line left after tiers 1–2 for ${photoCount} candidate photos → ${kb(tier3.perPhoto)} per photo (large variant ${tier3.wideWidth} px; 500 px ≤ ${kb(tier3.narrowMax)}, floors q ${tier3.floor[480]} / q ${tier3.floor[1280]}, dropped only to meet a hard cap; stops when the actual size passes the line)`,
		);
	else
		log(
			`byte targets for tiers 1–2: 500 px ≤ ${kb(PHOTO_TARGETS[480])}, large ≤ ${kb(PHOTO_TARGETS[1280])} (floors q ${PHOTO_FLOORS[480]} / q ${PHOTO_FLOORS[1280]})`,
		);

	// pass 2: download, convert, record — one request at a time, tier 3 in population order
	const state = { narrowViaApi: false, narrowServedWidth: null };
	const built = [];
	const overTargetThisRun = [];
	const failed = [];
	/** The tier-3 photos in place (built earlier or now). */
	const tier3InPlace = () =>
		Object.entries(photos).filter(([key]) => tierOf(key) === 3);
	const usedBytes = () =>
		Object.values(photos).reduce((sum, entry) => sum + bytesOf(entry), 0);
	/** Projected directory size (reported, never stopped on): tiers 1–2 plus every tier-3 candidate at the average of the photos in place. */
	const projectedTotal = () => {
		const inPlace = tier3InPlace();
		if (inPlace.length === 0) return usedBytes();
		const t3Bytes = inPlace.reduce((sum, [, entry]) => sum + bytesOf(entry), 0);
		return tier12Bytes + Math.ceil((t3Bytes / inPlace.length) * photoCount);
	};
	let stoppedAt = -1;
	for (let i = 0; i < plans.length; i++) {
		const { id } = plans[i];
		if (tierOf(id) === 3) {
			// tier 3 stops only when the actual directory size passes the stop line
			const used = usedBytes();
			if (used >= tier3.stopBytes) {
				stoppedAt = i;
				tier3.stopped = { before: id, used, projected: projectedTotal() };
				log(
					`tier 3 stopped before ${id}: directory ${kb(used)} passed the ${kb(tier3.stopBytes)} line (projected total ${kb(tier3.stopped.projected)}); ${plans.length - i} candidates get no photo`,
				);
				break;
			}
		}
		const result = await buildPhoto(
			{ ...plans[i], budget: budgetOf(id, tierOf, tier3) },
			converter,
			state,
			suburbs,
		).catch((error) => ({
			ok: false,
			reason: "download failed",
			detail: error.message,
		}));
		if (result.ok) {
			photos[id] = result.entry;
			notesById[id] = result.notes;
			qualityById[id] = result.quality;
			overTargetThisRun.push(...result.overTarget);
			without.delete(id);
			built.push(id);
			if (tierOf(id) === 3) tier3.built += 1;
			log(
				`✓ ${id}: ${result.entry.file}${result.notes.length ? ` (${result.notes.join("; ")})` : ""}${result.quality[480] !== null ? ` — q ${result.quality[480]} / ${result.quality[1280]}` : ""}`,
			);
		} else {
			// never a half entry: without both files on disk the old one goes too
			if (!fits(id)) dropPhoto(id);
			failed.push({
				suburbId: id,
				reason: result.reason,
				detail: result.detail,
			});
			if (!photos[id]) recordWithout(id, result.reason, result.detail);
			log(`✗ ${id}: ${result.reason} — ${result.detail}`);
		}
		if (tierOf(id) === 3) {
			// how far in population order the run got
			tier3.reached = {
				suburbId: id,
				rank: ids.indexOf(id) + 1,
				of: ids.length,
			};
			if ((i + 1) % PROGRESS_EVERY === 0)
				log(
					`tier 3 progress: ${i + 1}/${plans.length} candidates tried, ${tier3InPlace().length} tier-3 photos in place, directory ${kb(usedBytes())} (${(usedBytes() / 1048576).toFixed(2)} MB), projected total ${kb(projectedTotal())}`,
				);
		}
	}
	if (stoppedAt >= 0) {
		for (const plan of plans.slice(stoppedAt))
			recordWithout(
				plan.id,
				"stopped at the 38.5 MB budget",
				`tier 3 stopped before ${tier3.stopped.before} at ${kb(tier3.stopped.used)} (projected ${kb(tier3.stopped.projected)})`,
			);
	}

	// when the directory passes the trim line (a tier-1/2 rebuild grows it), tier-3 photos go from the end of
	// the population order — lowest population first — until it is under it; recorded as dropped for the 40 MB cap
	const dropped = [];
	if (usedBytes() >= TIER3_BUDGET.trimBytes) {
		const order = await tierIds("3", inner, tier2, suburbs);
		for (
			let k = order.length - 1;
			k >= 0 && usedBytes() >= TIER3_BUDGET.trimBytes;
			k--
		) {
			const id = order[k];
			if (!photos[id] || tierOf(id) !== 3) continue;
			dropped.push({
				suburbId: id,
				rank: k + 1,
				of: order.length,
				bytes: bytesOf(photos[id]),
			});
			dropPhoto(id);
			without.delete(id);
			recordWithout(
				id,
				"dropped for the 40 MB cap",
				`tier-3 photo removed from the end of the population order (rank ${k + 1} of ${order.length}) so the directory stays under ${kb(TIER3_BUDGET.trimBytes)}`,
			);
		}
		log(
			`dropped ${dropped.length} tier-3 photo(s) from the end of the population order for the 40 MB cap: directory ${kb(usedBytes())} (line ${kb(TIER3_BUDGET.trimBytes)})`,
		);
	}

	// orphans: variant files of suburbs without an entry (a photo replaced, removed or renamed)
	const referenced = new Set(
		Object.values(photos).flatMap((entry) =>
			Object.values(entry.variants).map((v) => path.basename(v)),
		),
	);
	const orphansRemoved = [];
	for (const file of readdirSync(lanePath(PHOTOS_DIR))) {
		if (referenced.has(file) || !isVariantFile(file)) continue;
		unlinkSync(lanePath(`${PHOTOS_DIR}/${file}`));
		orphansRemoved.push(file);
	}
	if (orphansRemoved.length > 0)
		log(`orphan files removed: ${orphansRemoved.join(", ")}`);

	// the product: keys sorted, so a rebuild only changes what changed
	const sorted = Object.fromEntries(
		Object.entries(photos).sort(([a], [b]) => compareIds(a, b)),
	);
	const changed = JSON.stringify(sorted) !== JSON.stringify(previous.photos);
	const generated =
		changed || !previous.generated
			? new Date().toISOString()
			: previous.generated;
	writeJson(PHOTOS_JSON, { generated, photos: sorted });

	// reports
	const stats = statsOf(sorted, tierOf);
	const bytes = directoryStats();
	const tiers = tierStats(sorted, tierOf, qualityById);
	const carried = (key) =>
		(previousReport?.[key] ?? []).filter(
			(item) => !ids.includes(item.suburbId) && !photos[item.suburbId],
		);
	// a suburb recorded now (dropped, stopped, failed) replaces its carried record
	const withoutById = new Map(carried("without").map((w) => [w.suburbId, w]));
	for (const w of without.values()) withoutById.set(w.suburbId, w);
	const allWithout = [...withoutById.values()].sort(
		(a, b) => a.tier - b.tier || compareIds(a.suburbId, b.suburbId),
	);
	const reportTime = new Date().toISOString();
	const report = {
		generated: reportTime,
		run: {
			tiers: runTiers,
			only: options.only,
			overrides: options.overrides,
			force: options.force,
			converter,
			built: built.length,
			skipped,
		},
		targets: { tiers12: PHOTO_TARGETS, tier3: tier3Budget },
		// the last tier-3 run's outcome, recomputed from the photos in place every run: how many candidates have a photo,
		// how far in population order the run got, and what was dropped for the cap (carried between runs)
		tier3Outcome: await (async () => {
			const carried = previousReport?.tier3Outcome ?? null;
			const inPlace = Object.keys(photos).filter((key) => tierOf(key) === 3);
			if (tier3Plans.length === 0 && !dropped.length && !carried) return null;
			const order =
				tier3Plans.length > 0 || dropped.length
					? ids
					: await tierIds("3", inner, tier2, suburbs);
			const rankOf = (key) =>
				order.includes(key) ? order.indexOf(key) + 1 : 0;
			const lastBuilt = inPlace.reduce(
				(best, key) => (rankOf(key) > rankOf(best) ? key : best),
				inPlace[0],
			);
			// the stop record must name a suburb without a photo: one carried from a run that stopped before rebuilding anything is not the real stop
			const carriedStop =
				carried?.stopped && !photos[carried.stopped.before]
					? carried.stopped
					: null;
			const stoppedFirst = [...withoutById.values()]
				.filter((w) => w.reason === "stopped at the 38.5 MB budget")
				.sort((a, b) => rankOf(a.suburbId) - rankOf(b.suburbId))[0];
			const stopped =
				tier3.stopped ??
				carriedStop ??
				(stoppedFirst
					? { before: stoppedFirst.suburbId, used: null, projected: null }
					: null);
			return {
				run: tier3Plans.length > 0 ? reportTime : (carried?.run ?? reportTime),
				built: inPlace.length,
				planned:
					tier3Plans.length > 0
						? tier3Plans.length + skippedTier3
						: (carried?.planned ?? inPlace.length),
				stopped,
				reached: {
					lastBuilt: lastBuilt ?? null,
					rank: lastBuilt ? rankOf(lastBuilt) : 0,
					of: order.length,
				},
				dropped: [...(carried?.dropped ?? []), ...dropped],
			};
		})(),
		stats,
		bytes,
		tiers,
		// complete after any run: read from the shipped files, not only this run's builds
		overTarget: overTargetOf(sorted, qualityById, tierOf, tier3Budget),
		// files encoded below their quality floor because the floor broke a hard cap
		capDriven: Object.entries(sorted).flatMap(([id, entry]) =>
			["480", "1280"]
				.filter((key) => {
					const quality = qualityById[id]?.[key];
					const floor =
						tierOf(id) === 3 ? TIER3_BUDGET.floor[key] : PHOTO_FLOORS[key];
					return quality !== null && quality !== undefined && quality < floor;
				})
				.map((key) => ({
					suburbId: id,
					variant: key,
					quality: qualityById[id][key],
					bytes: fileBytes(entry.variants[key]),
				})),
		),
		without: allWithout,
		unresolvedTitles: [...carried("unresolvedTitles"), ...unresolved].sort(
			(a, b) => compareIds(a.suburbId, b.suburbId),
		),
		resolvedVariants: {
			...Object.fromEntries(
				Object.entries(previousReport?.resolvedVariants ?? {}).filter(
					([id]) => !ids.includes(id) && photos[id],
				),
			),
			...Object.fromEntries(
				[...resolved]
					.filter(([, r]) => r.variant)
					.map(([id, r]) => [id, r.title]),
			),
		},
		overridesApplied: {
			// the manual choices in force: the file's `replace` entries whose photo is in place (built now or earlier)
			replace: Object.keys(replace)
				.filter(
					(id) =>
						photos[id] &&
						canonicalName(photos[id].file) === canonicalName(replace[id]),
				)
				.sort(compareIds),
			replaceDetails: Object.fromEntries(
				Object.keys(replace)
					.filter(
						(id) =>
							photos[id] &&
							canonicalName(photos[id].file) === canonicalName(replace[id]),
					)
					.map((id) => [id, photos[id].file]),
			),
			none: [
				...new Set([
					...noneApplied,
					...(previousReport?.overridesApplied?.none ?? []).filter(
						(id) => !photos[id],
					),
				]),
			].sort(compareIds),
		},
		orphansRemoved,
		failed,
		notes: notesById,
		quality: qualityById,
		narrowServedWidth:
			state.narrowServedWidth ?? previousReport?.narrowServedWidth ?? null,
	};
	writeJson(REPORT_JSON, report);
	writeFileSync(lanePath(REPORT_MD), renderReportMarkdown(report));

	const review = Object.entries(sorted)
		.map(([id, entry]) => ({
			suburbId: id,
			tier: tierOf(id),
			review: tierOf(id) <= 2,
			file: entry.file,
			description: entry.description,
			page: entry.page,
			licence: entry.licence,
			artist: entry.artist,
			width: entry.width,
			height: entry.height,
			notes: notesById[id] ?? [],
			quality: qualityById[id] ?? null,
		}))
		.sort((a, b) => a.tier - b.tier || compareIds(a.suburbId, b.suburbId));
	writeJson(REVIEW_JSON, {
		generated,
		_comment:
			"Photos for the coordinator's visual review (tier 1 and 2): suburbId → file — description. Replace a choice in scripts/media/photo-overrides.json (replace / none) and re-run with --overrides; tier 3 photos are accepted without review.",
		photos: review,
	});

	// the sources file carries the same numbers as the product
	writeFileSync(
		lanePath(SOURCES_MD),
		renderSources({
			generated,
			stats,
			tiers,
			converter,
			narrowServedWidth:
				state.narrowServedWidth ?? previousReport?.narrowServedWidth ?? 500,
			overrides: report.overridesApplied,
			tier3: report.targets.tier3,
			outcome: report.tier3Outcome,
		}),
	);

	for (const t of [1, 2, 3])
		log(
			`tier ${t}: ${tiers[t].photos} photos, ${kb(tiers[t].bytes)}; 500 px q ${qualityRange(tiers[t].variants[480])}, 1280 q ${qualityRange(tiers[t].variants[1280])}`,
		);
	log(
		`photos: ${stats.photos}; ${bytes.files} files, total ${(bytes.total / 1024 / 1024).toFixed(2)} MB of 40 MB, biggest ${bytes.biggest.file} ${kb(bytes.biggest.bytes)}`,
	);
	const overHard = report.overTarget.filter((o) => o.overHardCap);
	if (overHard.length > 0)
		log(
			`${overHard.length} file(s) over the hard caps — the test fails until they are replaced`,
		);
}

main().catch((error) => {
	if (process.env.URBANICA_MEDIA_DEBUG) console.error(error.stack);
	console.error(error.message);
	process.exit(1);
});
