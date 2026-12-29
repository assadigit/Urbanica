/**
 * Calibration of the photo pipeline's WebP quality: for a sample of
 * suburbs it downloads the 500 px and 960 px thumbnails of the shipped
 * files fresh from Commons and encodes them at several qualities, so a
 * future change to PHOTO_TARGETS / PHOTO_FLOORS (lib/images.mjs) can be
 * decided on numbers instead of guesses. The decision it produced
 * (docs/progress/F.md, session 2, 29 December 2026): on the ten most
 * detailed photos, rendered at the 740 px page width, q 20 / 25 / 30 / 40
 * are indistinguishable, so the floor is q 20; at q 25 the average was
 * 76 KB a photo (about 41 MB for 546 suburbs), at q 20 it is 71 KB.
 *
 * Usage (from the repo root):
 *   node scripts/media/calibrate.mjs [--only carlton,box-hill,melbourne] [qualities]
 *   e.g. node scripts/media/calibrate.mjs --only carlton,box-hill 20,25,30,35,40,50
 * Without --only, the ten most detailed suburbs of the calibration are used.
 * Downloads go to /tmp/urbanica-calibrate/ and are not committed. Uses the
 * shared polite client only (≤ 4 requests per second over all media
 * processes); nothing it writes is committed.
 */
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { cleanUrl, download, imageInfo, lanePath, log, readJson, thumbAt } from "./lib/wiki.mjs";

const OUT = "/tmp/urbanica-calibrate";
const args = process.argv.slice(2);
const only = args.includes("--only")
	? args[args.indexOf("--only") + 1].split(",").map((id) => id.trim().toLowerCase())
	: [
			"carlton",
			"melbourne",
			"fitzroy",
			"brighton",
			"frankston",
			"box-hill",
			"sunshine",
			"bangholme",
			"berwick",
			"point-cook",
		];
const qualities = (args.find((a) => /^\d+(,\d+)*$/.test(a)) ?? "20,25,30,35,40,50")
	.split(",")
	.map(Number);

const photos = readJson("public/media/photos.json").photos;
mkdirSync(OUT, { recursive: true });
for (const id of only) {
	const file = photos[id]?.file;
	if (!file) {
		log(`${id}: no photo in photos.json, skipped`);
		continue;
	}
	const info = (await imageInfo([file], 960)).get(file);
	if (!info) {
		log(`${id}: ${file} not on Commons, skipped`);
		continue;
	}
	const row = { id, file, qualities: {} };
	for (const width of [500, 960]) {
		const url = Number(info.width) <= width ? cleanUrl(info.url) : thumbAt(info, width);
		const raw = path.join(OUT, `${id}-${width}.jpg`);
		const result = await download(url, path.relative(lanePath("."), raw));
		if (!result.ok) {
			row.qualities[`${width}px`] = `HTTP ${result.status}`;
			continue;
		}
		/* what the browser shows at each quality, encoded exactly as
		   build-photos.mjs encodes (lib/images.mjs toWebp) */
		for (const q of qualities) {
			const out = path.join(OUT, `${id}-${width}-q${q}.webp`);
			await sharp(raw)
				.webp({ quality: q, preset: "photo", effort: 6 })
				.toFile(out);
			row.qualities[`${width}px q${q}`] = Math.round(statSync(out).size / 1024);
		}
	}
	log(`${id}: ${JSON.stringify(row.qualities)}`);
}
log(`calibration done: ${only.length} suburb(s) × ${qualities.length} qualit(y|ies); files in ${OUT}`);
