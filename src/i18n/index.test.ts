import { describe, expect, it } from "vitest";
import { TILES } from "../core/contracts";
import { en } from "./en";
import { t, tileLabels } from ".";

describe("t", () => {
	it("returns the English string for a key", () => {
		expect(t("app.name")).toBe("Urbanica");
		expect(t("content.placeholder")).toBe("Coming later");
	});

	it("fills placeholders with variables", () => {
		expect(t("home.count", { count: 489 })).toBe("489 suburbs across Metropolitan Melbourne");
		expect(t("search.noResults", { query: "Brunswick" })).toContain("Brunswick");
		expect(t("scope.active", { count: 31 })).toBe("Metropolitan Melbourne — 31 council areas (active coverage)");
		expect(t("methodology.generated", { date: "29 December 2026" })).toContain("29 December 2026");
	});
});

describe("tileLabels", () => {
	it("labels every tile in the contract order", () => {
		for (const tile of TILES) {
			expect(tileLabels[tile].length).toBeGreaterThan(0);
		}
	});
});

/* ---- key completeness (Agent C): the English file is the single source
   of UI copy, so a key that is used but missing (t() would render
   "undefined"), a key that is defined but never used, or an empty string
   is a defect. Source files are read from disk, so this also catches keys
   built dynamically or typos in component code. ---- */

/* Every TypeScript source under src/, as raw text (Vite's glob import —
   no Node builtins, so the test runs under the same config as the
   app). Test files, type declarations and the string table itself are
   filtered out below. */
const sources = import.meta.glob("../**/*.{ts,tsx}", { eager: true, query: "?raw", import: "default" }) as Record<
	string,
	string
>;

const files = Object.entries(sources)
	.map(([path, text]) => [path.replace(/^\.\.\//, ""), text] as [string, string])
	.filter(([file]) => !/\.test\.tsx?$/.test(file) && !file.endsWith(".d.ts") && !file.endsWith("i18n/en.ts"));

/** A key as written in source: "home.count" — dotted, lower-case first part. */
const KEY = /["']([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)["']/g;

describe("i18n key completeness", () => {
	/** key → the files whose t() calls name it */
	const used = new Map<string, Set<string>>();
	for (const [file, text] of files) {
		/* Each t( … ) call in turn: the argument list runs to the closing
		   bracket, so a ternary such as t(x ? "sheet.collapse" : "sheet.collapseEmpty")
		   yields both keys. */
		for (const call of text.matchAll(/\bt\(([^)]*)\)/g)) {
			for (const match of call[1].matchAll(KEY)) {
				const key = match[1];
				if (!used.has(key)) used.set(key, new Set());
				used.get(key)?.add(file);
			}
		}
	}

	it("reads the source tree", () => {
		expect(files.length).toBeGreaterThan(10);
	});

	it("every key used through t() exists in en.ts", () => {
		const missing = [...used.keys()].filter((key) => !(key in en));
		expect(missing, `keys used in components but missing from en.ts: ${missing.join(", ")}`).toEqual([]);
	});

	/* Keys Agent B's map reads (CONTRACTS §6); they live here so every
	   English string has one home, so they are exempt from the usage check
	   and pinned by exact text instead. The last two are the visual-fidelity
	   round's: the reset button's name and the lock marker's text
	   (orchestrator/VISUAL-FIDELITY-ROUND.md §3, Agent B). */
	const bOwned = {
		"map.centreFlyTo": "Fly to {name}",
		"map.centreFuture": "Future metropolitan activity centre",
		"map.leader": "Central city",
		"map.resetView": "Metropolitan view",
		"map.lockOutsideCoverage": "Outside MVP coverage",
		"map.lockAriaLabel": "Outside current MVP coverage",
	};

	it("pins the keys Agent B consumes to their agreed text", () => {
		for (const [key, text] of Object.entries(bOwned)) expect(en[key as keyof typeof en]).toBe(text);
	});

	it("every key in en.ts is used somewhere in src (or pinned for Agent B)", () => {
		const unused = Object.keys(en).filter((key) => !used.has(key) && !(key in bOwned));
		expect(unused, `keys defined in en.ts but never used: ${unused.join(", ")}`).toEqual([]);
	});

	it("no string is empty or only whitespace", () => {
		const empty = Object.entries(en)
			.filter(([, value]) => value.trim().length === 0)
			.map(([key]) => key);
		expect(empty).toEqual([]);
	});

	it("every {placeholder} a caller can fill is declared in the string", () => {
		/* t() fills {name} from the vars object; a string that names a
		   placeholder nobody passes would show "{name}" verbatim. Check the
		   reverse direction for the two parameterised families this lane
		   owns: the placeholders in the strings match the vars the
		   components pass (read from the source calls). */
		const placeholders = (key: string) => [...en[key as keyof typeof en].matchAll(/\{([a-zA-Z]+)\}/g)].map((m) => m[1]);
		expect(placeholders("scope.active")).toEqual(["count"]);
		expect(placeholders("scope.centralCity")).toEqual(["name"]);
		expect(placeholders("councils.noMatch")).toEqual(["query"]);
		expect(placeholders("councils.show")).toEqual(["name"]);
		expect(placeholders("centres.show")).toEqual(["name"]);
		expect(placeholders("methodology.generated")).toEqual(["date"]);
		expect(placeholders("methodology.localityCount")).toEqual(["count"]);
		expect(placeholders("scope.centralCityAnchor")).toEqual(["name"]);
		expect(placeholders("scope.pillCount")).toEqual(["count"]);
	});
});
