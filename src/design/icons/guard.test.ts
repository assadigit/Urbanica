import { describe, expect, it } from "vitest";

/* Icon-system boundary (docs/ICON-SYSTEM-SPEC.md §3, §9). Source files are
   read as raw text through Vite's glob import, like src/i18n/index.test.ts.
   Vite reports glob paths relative to this file and collapses
   `../../design/icons/x` to `./x`, so each key is resolved against this
   directory (src/design/icons) before use. ---- */

const HERE = ["src", "design", "icons"];

/** Glob key → repository path, e.g. "../../app/App.tsx" → "src/app/App.tsx". */
function toRepoPath(key: string): string {
	const parts = [...HERE];
	for (const segment of key.replace(/^\.\//, "").split("/")) {
		if (segment === "..") parts.pop();
		else if (segment !== "." && segment !== "") parts.push(segment);
	}
	return parts.join("/");
}

const sources = import.meta.glob("../../**/*.{ts,tsx}", {
	eager: true,
	query: "?raw",
	import: "default",
}) as Record<string, string>;

/** Repository path → source for every non-test TypeScript file under src/. */
const files = Object.entries(sources)
	.map(([key, text]) => [toRepoPath(key), text] as [string, string])
	.filter(([file]) => file.startsWith("src/") && !/\.test\.tsx?$/.test(file) && !file.endsWith(".d.ts"));
const sourceOf = (file: string): string => files.find(([f]) => f === file)?.[1] ?? "";

const REGISTRY = "src/design/icons/registry.ts";

/** Brand and illustrative marks that stay hand-drawn (spec §5, §10). */
const CUSTOM_SVG_ALLOWLIST = new Set([
	"src/design/LogoMark.tsx",
	"src/design/Pin.tsx",
	"src/design/Skyline.tsx",
]);

/** Tabler exports are `Icon` + PascalCase; the wrapper's own types are excluded. */
const TABLER_COMPONENT = /\bIcon(?!Name\b|Size\b|Tone\b|Props\b)[A-Z][A-Za-z0-9]*\b/;

describe("icon system boundary", () => {
	it("sees the source tree (the guard is not vacuous)", () => {
		expect(files.length).toBeGreaterThan(50);
		expect(files.map(([f]) => f)).toContain(REGISTRY);
	});

	it("@tabler/icons-react is imported only by the registry, as static named imports", () => {
		const importers = files.filter(([, text]) => text.includes("@tabler/icons-react")).map(([f]) => f);
		expect(importers).toEqual([REGISTRY]);
		const registry = sourceOf(REGISTRY);
		expect(registry).toMatch(/import \{[^}]*\} from "@tabler\/icons-react"/);
		for (const forbidden of ["import * as", "icons-list", "dynamic-imports", "icons.", "iconsList"]) {
			expect(registry.includes(forbidden)).toBe(false);
		}
	});

	it("ships no filled variant unless a selected state needs one", () => {
		expect(sourceOf(REGISTRY).match(/\bIcon[A-Za-z0-9]+Filled\b/g) ?? []).toEqual([]);
	});

	it("UI code has no hand-drawn inline svg outside the brand allowlist", () => {
		const offenders = files
			.filter(([file, text]) => /^src\/(design|features|app)\//.test(file) && /<svg[\s>]/.test(text))
			.map(([file]) => file)
			.filter((file) => !CUSTOM_SVG_ALLOWLIST.has(file));
		expect(offenders).toEqual([]);
	});

	it("no module names a Tabler component directly: usages go through Icon or Chevron", () => {
		const direct = files.filter(([file, text]) => file !== REGISTRY && TABLER_COMPONENT.test(text)).map(
			([file]) => file,
		);
		expect(direct).toEqual([]);
	});
});
