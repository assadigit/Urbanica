/**
 * Content gate (docs/PLAN.md §4.3, Agent A): every `content/*.json` is
 * product content shipped through Agent E's lane — a file that breaks a
 * rule must fail `npm test` before it reaches the deploy. The rules, in
 * plan order:
 *
 * 1. the file parses with `suburbContent`;
 * 2. `suburbId` equals the file name;
 * 3. the suburb exists in `public/data/suburbs.geojson`;
 * 4. no two files describe the same suburb;
 * 5. no `date` is in the future;
 * 6. every `source` is an `https` URL.
 *
 * The file list mirrors the app's glob (`import.meta.glob("/content/*.json")`
 * in src/features/content.ts): one depth, `.json` only — a file the gate does
 * not see is a file the app does not serve.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TILES, suburbContent } from "../src/core/contracts";

const dir = fileURLToPath(new URL("../content", import.meta.url));

/** Only `.json` at one depth — same as the app's glob. */
const files = readdirSync(dir)
	.filter((file) => file.endsWith(".json"))
	.sort();

type Entry = { file: string; stem: string; content: unknown };

const entries: Entry[] = files.map((file) => ({
	file,
	stem: file.slice(0, -".json".length),
	// Invalid JSON is reported by the first rule; later rules skip the file.
	content: (() => {
		try {
			return JSON.parse(readFileSync(`${dir}/${file}`, "utf8")) as unknown;
		} catch {
			return null;
		}
	})(),
}));

/** The suburbs that exist, straight from the shipped boundaries. */
const suburbIds = new Set(
	(
		JSON.parse(
			readFileSync(
				fileURLToPath(new URL("../public/data/suburbs.geojson", import.meta.url)),
				"utf8",
			),
		) as { features: { properties: { suburbId: string } }[] }
	).features.map((feature) => feature.properties.suburbId),
);

/** Every rule below walks the same parsed views, so a single parse per file. */
const parsed = entries.map((entry) => ({
	...entry,
	parsed: suburbContent.safeParse(entry.content),
}));

/** Every dated field of a suburb: the guide line plus the six tiles. */
function datedFields(content: unknown) {
	const view = suburbContent.safeParse(content);
	if (!view.success) return [];
	const fields: { key: string; date: string; source: string }[] = [];
	for (const [key, field] of [
		["guideLine", view.data.guideLine],
		...TILES.map((tile) => [tile, view.data.tiles[tile]] as const),
	] as const) {
		if (field.status === "placeholder") continue;
		fields.push({ key, date: field.date, source: field.source });
	}
	return fields;
}

describe("content gate", () => {
	it("has the two MVP full-page suburbs", () => {
		expect(files, "SPEC MVP: melbourne and carlton ship as draft").toContain("melbourne.json");
		expect(files).toContain("carlton.json");
	});

	it("every file is valid JSON and parses with suburbContent", () => {
		const bad: string[] = [];
		for (const entry of entries) {
			if (entry.content === null) {
				bad.push(`${entry.file}: invalid JSON`);
				continue;
			}
			const result = suburbContent.safeParse(entry.content);
			if (!result.success) {
				bad.push(
					`${entry.file}: ${result.error.issues
						.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
						.join("; ")}`,
				);
			}
		}
		expect(bad, "files that break the suburbContent contract").toEqual([]);
	});

	it("suburbId equals the file name", () => {
		const bad: string[] = [];
		for (const entry of parsed) {
			if (!entry.parsed.success) continue;
			if (entry.parsed.data.suburbId !== entry.stem) {
				bad.push(`${entry.file}: suburbId is "${entry.parsed.data.suburbId}"`);
			}
		}
		expect(bad, "files whose suburbId differs from their name").toEqual([]);
	});

	it("every suburb exists in suburbs.geojson", () => {
		const bad: string[] = [];
		for (const entry of parsed) {
			if (!entry.parsed.success) continue;
			if (!suburbIds.has(entry.parsed.data.suburbId)) {
				bad.push(`${entry.file}: "${entry.parsed.data.suburbId}" is not in suburbs.geojson`);
			}
		}
		expect(bad, "files describing a suburb the map does not know").toEqual([]);
	});

	it("no two files describe the same suburb", () => {
		const seen = new Map<string, string>();
		const bad: string[] = [];
		for (const entry of parsed) {
			if (!entry.parsed.success) continue;
			const id = entry.parsed.data.suburbId;
			const first = seen.get(id);
			if (first) bad.push(`${first} and ${entry.file} both describe "${id}"`);
			else seen.set(id, entry.file);
		}
		expect(bad, "files that describe the same suburb twice").toEqual([]);
	});

	it("no date is in the future", () => {
		// A date is in the future only once it is tomorrow everywhere on Earth
		// (UTC+14 is the furthest-ahead zone): a file dated today in Melbourne
		// must never fail this gate just because CI runs behind the date line.
		const horizon = new Date(Date.now() + 38 * 60 * 60 * 1000).toISOString().slice(0, 10);
		const bad: string[] = [];
		for (const entry of entries) {
			for (const field of datedFields(entry.content)) {
				if (field.date > horizon) {
					bad.push(`${entry.file} ${field.key}: date ${field.date} is in the future`);
				}
			}
		}
		expect(bad, "claims dated after today").toEqual([]);
	});

	it("every source is an https URL", () => {
		const bad: string[] = [];
		for (const entry of entries) {
			for (const field of datedFields(entry.content)) {
				if (!field.source.startsWith("https://")) {
					bad.push(`${entry.file} ${field.key}: source "${field.source}" is not an https URL`);
				}
			}
		}
		expect(bad, "sources that are not https URLs").toEqual([]);
	});
});
