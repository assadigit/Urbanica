/**
 * Contact sheets of the candidates for the visual review (Agent F):
 * reads /tmp/render/candidates/candidates.json (written by
 * scripts/media/candidates.mjs) and renders one PNG per group of suburbs
 * — each suburb a header (name, id, categories) and a grid of its
 * candidates, numbered, with file name, licence and original size — with
 * headless Chromium (Playwright, a devDependency). The numbers noted on
 * the sheets go into scripts/media/photo-overrides.json.
 *
 * Usage: node scripts/media/sheets.mjs [--per-sheet 3] [--per-suburb 6]
 *        [--in /tmp/render/candidates/candidates.json] [--out /tmp/render/candidates]
 * Nothing it writes is committed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i !== -1 ? args[i + 1] : fallback;
};
const perSheet = Number.parseInt(arg("per-sheet", "3"), 10);
const perSuburb = Number.parseInt(arg("per-suburb", "6"), 10);
const input = arg("in", "/tmp/render/candidates/candidates.json");
const outDir = arg("out", "/tmp/render/candidates");

const candidates = JSON.parse(readFileSync(input, "utf8"));
const withCandidates = Object.entries(candidates).filter(
	([, value]) => value.candidates.length > 0,
);
const esc = (text) =>
	String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const html = (group) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
	body { margin: 0; width: 840px; background: #fff; font: 13px/1.25 -apple-system, BlinkMacSystemFont, "DejaVu Sans", sans-serif; color: #1d1d1f; }
	section { padding: 8px 10px 6px; border-bottom: 3px solid #1a5cff; break-inside: avoid; }
	h2 { margin: 0 0 6px; font-size: 16px; }
	h2 small { font-weight: 400; color: #6e6e73; margin-left: 8px; font-size: 12px; }
	.grid { display: grid; grid-template-columns: repeat(3, 280px); gap: 6px; }
	figure { margin: 0; }
	.tile { width: 280px; height: 187px; object-fit: cover; display: block; background: #eef2f8; border-radius: 6px; }
	figcaption { margin-top: 2px; font-size: 11.5px; line-height: 1.25; color: #1d1d1f; height: 30px; overflow: hidden; }
	figcaption b { color: #1a5cff; }
	figcaption span { color: #6e6e73; }
</style></head><body>${group
	.map(
		([id, value]) => `<section><h2>${esc(value.name)}<small>${esc(id)} · ${esc(value.categories.join(" + "))}${value.searched ? " · search" : ""} · ${value.usable} usable</small></h2>
		<div class="grid">${value.candidates
			.slice(0, perSuburb)
			.map(
				(c, i) =>
					`<figure><img class="tile" src="file://${esc(c.thumb)}" alt=""><figcaption><b>#${i + 1}</b> ${esc(c.file.length > 52 ? `${c.file.slice(0, 51)}…` : c.file)}<br><span>${esc(c.licence)} · ${c.width}×${c.height}${c.width < 960 ? " · small" : ""}</span></figcaption></figure>`,
			)
			.join("")}</div></section>`,
	)
	.join("")}</body></html>`;

const { chromium } = await import("@playwright/test");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 840, height: 600 }, deviceScaleFactor: 1 });
const sheets = [];
for (let i = 0; i < withCandidates.length; i += perSheet) {
	const group = withCandidates.slice(i, i + perSheet);
	const file = path.join(outDir, `sheet-${String(sheets.length + 1).padStart(2, "0")}.png`);
	const htmlFile = file.replace(/\.png$/, ".html");
	writeFileSync(htmlFile, html(group));
	await page.goto(`file://${htmlFile}`);
	await page.waitForFunction(() =>
		[...document.images].every((img) => img.complete && img.naturalWidth > 0),
	);
	await page.screenshot({ path: file, fullPage: true });
	sheets.push({ file, suburbs: group.map(([id]) => id) });
}
await browser.close();
writeFileSync(path.join(outDir, "sheets.json"), JSON.stringify(sheets, null, 2));
console.log(`${sheets.length} sheets in ${outDir} for ${withCandidates.length} suburbs`);
