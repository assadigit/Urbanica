/**
 * Entry-bundle regression gate (A1 PR 1, decisions D2/D3): MapLibre stays
 * out of the entry bundle.
 *
 * `src/app/main.tsx` is the module index.html loads; its STATIC import
 * closure is the entry chunk Vite emits. `src/map/MapView.tsx` loads
 * `src/map/MapCanvas.tsx` (and through it MapLibre) through a dynamic
 * `import()` precisely so the heavy map code never blocks the first paint
 * (docs/SPEC.md "Quality gates"; the main-content budget,
 * tests/e2e/budget.e2e.ts). One static value import of `maplibre-gl`
 * anywhere in the entry closure is enough to defeat that boundary — it is
 * how MapLibre (999 kB raw, 65.6 % of the entry) got into the entry before
 * this PR — so this test walks the closure from `main.tsx` and fails on
 * any value import of the map engines from a module inside it.
 *
 * Type-only imports are allowed: they are erased at build time and pull
 * no bytes into the chunk. Asset imports of MapLibre's worker file
 * (`maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url`, the hashed URL
 * reference in `MapView.tsx`/`worker.ts`) are allowed: they carry no
 * library code either — only the URL of an asset the bundler emits.
 * Dynamic `import()` is a lazy boundary, never followed by this walk.
 *
 * The walk is static — Vite's parser, `parseAst`; no module is executed and
 * no DOM is needed — the same shape as the export-contract test
 * (src/core/exportContract.test.ts, ruling R17).
 */
import { describe, expect, it } from "vitest";

/**
 * The map engines the entry bundle must not carry as a value: the library
 * itself and the React bindings every Map construction goes through.
 * `react-map-gl/maplibre` is listed alongside the bare names so a future
 * switch between the binding styles cannot reintroduce the leak silently.
 */
const MAP_ENGINES = new Set([
	"maplibre-gl",
	"react-map-gl",
	"react-map-gl/maplibre",
	"@vis.gl/react-maplibre",
]);

type ParserLanguage = "js" | "jsx" | "ts" | "tsx" | "dts";

/**
 * The part of Vite's `parseAst` the walker uses (Rolldown's ESTree output).
 * Vite is loaded through a non-literal specifier on purpose: its type entry
 * starts with `/// <reference types="node" />`, and resolving it from `src/`
 * would add `@types/node` (present only as a transitive dependency) to the
 * whole program — which turns the `@ts-expect-error` directives above the
 * `node:fs` imports of nine existing tests into TS2578 errors.
 */
interface ViteParser {
	parseAst(
		source: string,
		options: { lang: ParserLanguage } | null,
		filename?: string,
	): unknown;
}
const viteSpecifier = "vite";
const { parseAst } = (await import(viteSpecifier)) as ViteParser;

/** A parsed node, reduced to what the walker reads (the ESTree shape oxc emits). */
interface AstNode {
	readonly type: string;
	readonly [field: string]: unknown;
}

const astNode = (value: unknown): AstNode => (value ?? {}) as AstNode;
const astNodes = (value: unknown): AstNode[] =>
	Array.isArray(value) ? (value as AstNode[]) : [];

const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const SOURCE = /\.(?:[cm]?tsx?|[cm]?jsx?)$/;

/** The parser language of a source file, by extension. */
const langOf = (file: string): ParserLanguage => {
	if (/\.d\.[cm]?ts$/.test(file)) return "dts";
	if (file.endsWith(".tsx")) return "tsx";
	if (file.endsWith(".jsx")) return "jsx";
	if (/\.[cm]?ts$/.test(file)) return "ts";
	return "js";
};

/**
 * Every non-test source file under `src/`, keyed relative to this file
 * (`../<area>/<path>`, or `./<path>` for `src/map` itself). The patterns are
 * literals: Vite resolves the glob at transform time. The ambient
 * `globals.d.ts` is excluded by the test-file filter below (a `.d.ts` has
 * no runtime edges).
 */
const globbed = import.meta.glob<string>(
	[
		"../{app,core,design,features,i18n,layers,measure,media,toolkit}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
		"./**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
	],
	{ query: "?raw", import: "default", eager: true },
);

/**
 * The glob keys carry two shapes (`../<area>/…` for the other areas, `./…`
 * for `src/map` itself); this flattens them to one `src/`-relative form
 * (`<area>/<path>`, or `map/<path>`), so resolution and reporting use a
 * single namespace.
 */
const sources: Record<string, string> = {};
for (const [key, value] of Object.entries(globbed)) {
	sources[key.startsWith("./") ? `map/${key.slice(2)}` : key.slice(3)] = value;
}

/** The extensions the bundler resolves an extensionless specifier against. */
const EXTENSIONS = ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"];

/** Normalizes `../map/./x/../y` style relative paths with string ops only. */
const normalize = (path: string): string => {
	const parts = path.split("/");
	const stack: string[] = [];
	for (const part of parts) {
		if (part === "" || part === ".") continue;
		if (part === ".." && stack.length > 0 && stack.at(-1) !== "..") stack.pop();
		else stack.push(part);
	}
	return stack.join("/");
};

/**
 * Resolves a relative specifier (`./x`, `../y/z`) from a module to its key
 * in `sources`, or null when it is not a source file (CSS, `?raw`, `?url` —
 * module types with no runtime imports of their own).
 */
const resolveSource = (from: string, specifier: string): string | null => {
	if (!specifier.startsWith(".")) return null;
	const directory = from.slice(0, from.lastIndexOf("/"));
	const base = normalize(`${directory}/${specifier}`);
	// the query forms (?raw, ?worker&url…) are stripped: the glob only
	// carries source files, so a CSS or asset import resolves to null
	const plain = base.split("?")[0];
	if (plain === "" || TEST.test(plain)) return null;
	if (SOURCE.test(plain) && sources[plain] !== undefined) return plain;
	for (const extension of EXTENSIONS) {
		if (sources[`${plain}.${extension}`] !== undefined)
			return `${plain}.${extension}`;
		if (sources[`${plain}/index.${extension}`] !== undefined)
			return `${plain}/index.${extension}`;
	}
	return null;
};

/** True when the import statement carries a runtime value (not types only). */
const carriesValue = (declaration: AstNode): boolean => {
	if (declaration.importKind === "type") return false;
	const specifiers = astNodes(declaration.specifiers);
	if (specifiers.length === 0) return true; // a side-effect import still runs the module
	return specifiers.some((specifier) => specifier.importKind !== "type");
};

/** True when a re-export statement (`export … from`) carries a runtime value. */
const exportCarriesValue = (statement: AstNode): boolean => {
	if (statement.exportKind === "type") return false;
	const specifiers = astNodes(statement.specifiers);
	if (specifiers.length === 0) return true; // export * from: value unless marked type
	return specifiers.some((specifier) => specifier.exportKind !== "type");
};

/**
 * The static import edges of one module: `[{ from, to }]` for relative
 * specifiers that resolve to a source file, plus the bare-specifier value
 * imports (the engines this gate is about, or any other package).
 */
interface ImportEdge {
	readonly from: string;
	readonly to: string;
}
interface EngineImport {
	readonly file: string;
	readonly specifier: string;
}

const walkModule = (
	file: string,
): { edges: ImportEdge[]; engines: EngineImport[] } => {
	const edges: ImportEdge[] = [];
	const engines: EngineImport[] = [];
	const program = astNode(
		parseAst(sources[file], { lang: langOf(file) }, file),
	);
	for (const statement of astNodes(program.body)) {
		const carries =
			statement.type === "ImportDeclaration"
				? carriesValue(statement)
				: statement.type === "ExportNamedDeclaration" ||
						statement.type === "ExportAllDeclaration"
					? exportCarriesValue(statement)
					: false;
		const source = carries ? astNode(statement.source).value : null;
		// a dynamic import() is the lazy boundary — never followed; a
		// type-only import is erased — never an edge either
		if (typeof source !== "string") continue;
		const to = resolveSource(file, source);
		if (to !== null) {
			edges.push({ from: file, to });
			continue;
		}
		if (MAP_ENGINES.has(source)) {
			engines.push({ file, specifier: source });
		}
	}
	return { edges, engines };
};

describe("the entry bundle (A1 PR 1, decisions D2/D3)", () => {
	const root = "app/main.tsx";
	const seen = new Set<string>([root]);
	const queue = [root];
	const engineImports: EngineImport[] = [];
	while (queue.length > 0) {
		const file = queue.shift() as string;
		const { edges, engines } = walkModule(file);
		engineImports.push(...engines);
		for (const edge of edges) {
			if (!seen.has(edge.to)) {
				seen.add(edge.to);
				queue.push(edge.to);
			}
		}
	}

	it("walks a real graph (the entry closure of main.tsx)", () => {
		// the walk must reach deep into src/, or it is silently broken
		expect(seen.size).toBeGreaterThan(40);
		expect([...seen].join("\n")).toContain("map/MapView");
		expect([...seen].join("\n")).toContain("map/data");
		expect([...seen].join("\n")).toContain("core/store");
	});

	it("keeps the map engines out of the entry closure", () => {
		const offenders = engineImports
			.map(
				({ file, specifier }) =>
					`${file}: value import of ${specifier} — the entry chunk would carry the map engine`,
			)
			.sort();
		expect(
			offenders,
			"static value imports of maplibre-gl / react-map-gl found in the entry graph — move them behind the MapCanvas dynamic import()",
		).toEqual([]);
	});
});
