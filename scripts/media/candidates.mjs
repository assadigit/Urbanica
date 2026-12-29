/**
 * Candidate photos for the coordinator's visual review (Agent F). For each
 * suburb listed in `scripts/media/review-wanted.json` it lists the files of
 * the suburb's Commons category(ies), keeps the names matching the suburb's
 * keyword pattern, reads their licence/author/description, downloads 480 px
 * thumbnails to /tmp/render/candidates/ and lays them out on contact sheets
 * (one per suburb) so a person can choose. The chosen files go into
 * scripts/media/photo-overrides.json (`replace`) and are built by
 * `node scripts/media/build-photos.mjs --overrides`.
 *
 * Usage: node scripts/media/candidates.mjs [--only id,id] [--per 10]
 * Uses the shared polite client only (≤ 4 requests per second over all media
 * processes). Nothing it downloads is committed.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { categoryFiles, cleanUrl, imageInfo, lanePath, log, politeFetch, stripHtml, thumbAt } from "./lib/wiki.mjs";

const ROOT = lanePath(".");
const OUT = "/tmp/render/candidates";
const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const only = arg("only", "") ? new Set(arg("only", "").split(",")) : null;
const per = Number.parseInt(arg("per", "10"), 10);

const wanted = JSON.parse(readFileSync(path.join(ROOT, "scripts/media/review-wanted.json"), "utf8"));
const suburbs = new Map(
	JSON.parse(readFileSync(path.join(ROOT, "public/data/suburbs.geojson"), "utf8")).features.map((f) => [
		f.properties.suburbId,
		f.properties.name,
	]),
);
mkdirSync(OUT, { recursive: true });

const out = {};
for (const [suburbId, want] of Object.entries(wanted)) {
	if (suburbId.startsWith("_")) continue;
	if (only !== null && !only.has(suburbId)) continue;
	const name = suburbs.get(suburbId) ?? suburbId;
	const categories = (want.categories ?? [`${name}, Victoria`]).map((c) => (c.startsWith("Category:") ? c : `Category:${c}`));
	const seen = new Set();
	const names = [];
	for (const category of categories) {
		const { files, error } = await categoryFiles(category, { limit: 500 });
		if (error) log(`${suburbId}: category ${category}: ${JSON.stringify(error)}`);
		else log(`${suburbId}: ${category}: ${files.length} files`);
		for (const file of files) {
			const lower = file.toLowerCase();
			if (seen.has(file) || /\.svg$|\.pdf$|\.ogv$|\.webm$|\.gif$/i.test(file)) continue;
			if (/(logo|coat_of_arms|coat of arms|seal|flag|locator|map of|_map\.(jpg|png)|-map\.|-map_|locator)/i.test(lower)) continue;
			const pattern = new RegExp(want.pattern, "i");
			if (!pattern.test(file) && !want.patternAll) continue;
			seen.add(file);
			names.push(file);
		}
	}
	const picked = names.slice(0, per * 2);
	const info = await imageInfo(picked, 500);
	const candidates = [];
	for (const file of picked) {
		const meta = info.get(file);
		if (!meta?.thumburl) continue;
		if (!/^image\/(jpeg|png|webp)$/.test(meta.mime ?? "")) continue;
		const safe = file.replace(/[^\w.-]+/g, "_").slice(0, 80);
		const rel = path.join(OUT, safe);
		const result = await politeFetch(cleanUrl(thumbAt(meta, 500)), { headers: { Accept: "image/*" } });
		if (result.status !== 200) continue;
		writeFileSync(rel, Buffer.from(await result.arrayBuffer()));
		candidates.push({
			file,
			page: meta.descriptionurl,
			licence: stripHtml(meta.extmetadata.LicenseShortName ?? ""),
			licenceUrl: stripHtml(meta.extmetadata.LicenseUrl ?? ""),
			artist: stripHtml(meta.extmetadata.Artist ?? ""),
			description: stripHtml(meta.extmetadata.ImageDescription ?? "").slice(0, 140),
			width: meta.width,
			height: meta.height,
			thumb: rel,
		});
	}
	out[suburbId] = { name, categories, filesSeen: names.length, candidates };
	log(`${suburbId}: ${candidates.length} candidates of ${names.length} matching names`);
}
writeFileSync(path.join(OUT, "candidates.json"), JSON.stringify(out, null, 2));
console.log(`wrote ${path.join(OUT, "candidates.json")}`);
