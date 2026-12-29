/**
 * Candidate photos for the visual review (Agent F). For each suburb listed
 * in `scripts/media/review-wanted.json` it lists the files of the suburb's
 * Commons category(ies), keeps the names matching the suburb's keyword
 * pattern (or every photo with `patternAll`), reads their licence / author /
 * description, drops the files the build would refuse (graphics, licences
 * outside the allowed set, non-still images), ranks the rest, downloads 500
 * px thumbnails of the best `--per` to /tmp/render/candidates/ and writes
 * candidates.json for `scripts/media/sheets.mjs`, which lays them out on
 * contact sheets. The chosen files go into scripts/media/photo-overrides.json
 * (`replace`) and are built by `node scripts/media/build-photos.mjs --overrides`.
 *
 * Categories: the entry's `categories` when it has them; otherwise the
 * article's Wikidata item's Commons category (P373) and "<Name>, Victoria"
 * (`search: true` adds the searches below even when the category has photos).
 * When they hold no photo (87 of the 116 stub suburbs have an empty or
 * missing category), Commons full-text searches for "<Name> Melbourne" and
 * "<Name> Victoria" supply the names, kept when the suburb's name is in
 * the file name or its description. Ranking: the suburb's name in the file name, an original
 * at least 960 px wide (so the large variant is a real thumbnail),
 * landscape shape, size.
 *
 * Usage: node scripts/media/candidates.mjs [--only id,id] [--per 12]
 * Uses the shared polite client only (≤ 4 requests per second over all media
 * processes). Nothing it downloads is committed.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { classifyLicence } from "./lib/images.mjs";
import {
	categoryFiles,
	cleanUrl,
	commonsCategories,
	commonsSearch,
	imageInfo,
	lanePath,
	log,
	politeFetch,
	stripHtml,
	thumbAt,
	wikibaseItems,
} from "./lib/wiki.mjs";

const ROOT = lanePath(".");
const OUT = "/tmp/render/candidates";
const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const only = arg("only", "") ? new Set(arg("only", "").split(",")) : null;
const per = Number.parseInt(arg("per", "12"), 10);

/** File names that are graphics, not photos (the build refuses them too). */
const GRAPHIC =
	/\.svg$|\.pdf$|\.ogv$|\.webm$|\.gif$|\.tif$|logo|coat_of_arms|coat of arms|seal|flag|locator|map of|_map\.(jpg|png)|-map\.|-map_|locator|\bmap\b/i;

const wanted = JSON.parse(
	readFileSync(path.join(ROOT, "scripts/media/review-wanted.json"), "utf8"),
);
const geojson = JSON.parse(
	readFileSync(path.join(ROOT, "public/data/suburbs.geojson"), "utf8"),
);
const suburbs = new Map(
	geojson.features.map((f) => [f.properties.suburbId, f.properties.name]),
);
const titles = JSON.parse(
	readFileSync(path.join(ROOT, "scripts/media/titles.json"), "utf8"),
);
mkdirSync(OUT, { recursive: true });

const ids = Object.keys(wanted).filter(
	(id) => !id.startsWith("_") && (only === null || only.has(id)),
);
// the Commons category of each suburb's article, one request per 50 suburbs
const articleTitles = ids.map((id) => titles[id] ?? `${suburbs.get(id) ?? id}, Victoria`);
// the API takes at most 50 titles or ids a request
const items = new Map();
const categories = new Map();
for (let i = 0; i < articleTitles.length; i += 50) {
	const batch = articleTitles.slice(i, i + 50);
	for (const [title, item] of await wikibaseItems(batch)) items.set(title, item);
	for (const [item, category] of await commonsCategories(batch.map((t) => items.get(t)).filter(Boolean)))
		categories.set(item, category);
}
const categoryOf = (id) => {
	const title = titles[id] ?? `${suburbs.get(id) ?? id}, Victoria`;
	const item = items.get(title);
	return item ? categories.get(item) : null;
};

const out = {};
for (const suburbId of ids) {
	const want = wanted[suburbId];
	const name = suburbs.get(suburbId) ?? suburbId;
	const explicit = want.categories !== undefined;
	const found = categoryOf(suburbId);
	const list = (
		explicit
			? want.categories
			: [...new Set([found, `${name}, Victoria`].filter(Boolean))]
	).map((c) => (c.startsWith("Category:") ? c : `Category:${c}`));
	const seen = new Set();
	const names = [];
	for (const category of list) {
		const { files, error } = await categoryFiles(category, { limit: 500 });
		if (error) log(`${suburbId}: category ${category}: ${JSON.stringify(error)}`);
		else log(`${suburbId}: ${category}: ${files.length} files`);
		for (const file of files) {
			if (seen.has(file) || GRAPHIC.test(file)) continue;
			const pattern = new RegExp(want.pattern ?? ".", "i");
			if (!pattern.test(file) && !want.patternAll) continue;
			seen.add(file);
			names.push(file);
		}
	}
	// no photo in the categories: a full-text search for the place, kept when the name is in the file name or description
	let searched = false;
	if ((names.length === 0 || want.search === true) && !explicit) {
		searched = true;
		// "<Name> Melbourne" finds files described with the city; "<Name> Victoria" the rest
		for (const term of [`${name} Melbourne`, `${name} Victoria`]) {
			const { files, error } = await commonsSearch(term);
			if (error) log(`${suburbId}: search "${term}": ${JSON.stringify(error)}`);
			else {
				log(`${suburbId}: search "${term}": ${files.length} files`);
				for (const file of files) {
					if (!seen.has(file) && !GRAPHIC.test(file)) {
						seen.add(file);
						names.push(file);
					}
				}
			}
		}
	}
	// one imageinfo request per 50 names: licence, size, type
	const infos = new Map();
	for (let i = 0; i < names.length; i += 50)
		for (const [file, meta] of await imageInfo(names.slice(i, i + 50), 500))
			infos.set(file, meta);
	const nameWords = name.toLowerCase().replace(/\s*\(.*\)\s*$/, "").split(/\s+/);
	const usable = [];
	for (const file of names) {
		const meta = infos.get(file);
		if (!meta?.thumburl) continue;
		if (!/^image\/(jpeg|png|webp)$/.test(meta.mime ?? "")) continue;
		const licence = classifyLicence(meta.extmetadata ?? {});
		if (!licence.ok) continue;
		const lower = file.toLowerCase();
		const description = stripHtml(meta.extmetadata.ImageDescription ?? "").toLowerCase();
		const nameMatch = nameWords.every((word) => lower.includes(word))
			? 1
			: nameWords.every((word) => description.includes(word))
				? 1
				: 0;
		// from the search, a file must name the place somewhere
		if (searched && nameMatch === 0) continue;
		const width = Number(meta.width);
		const height = Number(meta.height);
		const score =
			nameMatch * 4 +
			(width >= 960 ? 2 : width >= 640 ? 1 : 0) +
			(width >= height ? 1 : 0) +
			Math.min(width, 4000) / 4000;
		usable.push({ file, meta, licence, score, width, height });
	}
	usable.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
	const picked = usable.slice(0, per);
	const candidates = [];
	for (const { file, meta, licence, width, height } of picked) {
		const safe = `${suburbId}-${candidates.length + 1}.jpg`;
		const rel = path.join(OUT, safe);
		const result = await politeFetch(cleanUrl(thumbAt(meta, 500)), {
			headers: { Accept: "image/*" },
		});
		if (result.status !== 200) continue;
		writeFileSync(rel, Buffer.from(await result.arrayBuffer()));
		candidates.push({
			file,
			page: meta.descriptionurl,
			licence: licence.licence,
			licenceUrl: licence.licenceUrl,
			artist: stripHtml(meta.extmetadata.Artist ?? ""),
			description: stripHtml(meta.extmetadata.ImageDescription ?? "").slice(0, 140),
			width,
			height,
			thumb: rel,
		});
	}
	out[suburbId] = {
		name,
		categories: list,
		searched,
		seen: names.length,
		usable: usable.length,
		candidates,
	};
	log(
		`${suburbId}: ${candidates.length} candidates of ${names.length} matching names (${usable.length} usable)`,
	);
}
writeFileSync(path.join(OUT, "candidates.json"), JSON.stringify(out, null, 2));
console.log(`wrote ${path.join(OUT, "candidates.json")}`);
