/**
 * Cross-lane export contract — refactor/SPRINT-KIT.md §9, ruling R17.
 *
 * A1–A4 refactor inside a web of cross-folder imports (A9's plan audit counted
 * 476 static edges between ownership areas). Nothing else fails when an export
 * is renamed, moved, added or removed: the lane that changes it can update its
 * own callers in the same pull request and every check stays green. This test
 * pins the public exports of the six contract areas at the baseline, so such a
 * change is a visible, reviewable diff instead.
 *
 * What is pinned, per area (`__snapshots__/exportContract.test.ts.snap`): for
 * every non-test module that exports something, the module path (relative to
 * the area) and the sorted names it exports. Type-only exports carry a `type `
 * prefix — they are invisible at runtime but are part of what a consumer
 * imports — and the default export is listed as `default`.
 *
 * A changed snapshot fails the pull request. To change it:
 *
 *  1. have the change approved through the request protocol first (kit §8:
 *     `refactor/requests/a<N>-*.md`, answered in the board's routing table);
 *  2. regenerate the snapshot in the same pull request —
 *     `npx vitest run src/core/exportContract.test.ts -u` — and name the
 *     approved request in the pull-request body.
 *
 * The listing is static — Vite's parser, `parseAst`; no module is executed and
 * no DOM is needed — so it is deterministic and complete for types. An export
 * form the collector does not know fails the test instead of being skipped.
 */
import { describe, expect, it } from "vitest";

/** The areas of SPRINT-KIT §3 whose exports R17 pins, relative to `src/`. */
const AREAS = ["map", "layers", "features", "measure", "toolkit", "core"];

type ExportKind = "type" | "value";
type ParserLanguage = "js" | "jsx" | "ts" | "tsx" | "dts";

/**
 * The part of Vite's `parseAst` the collector uses (Rolldown's ESTree output).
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

/** A parsed node, reduced to what the collector reads (the ESTree shape oxc emits). */
interface AstNode {
	readonly type: string;
	readonly [field: string]: unknown;
}

/** Thrown for an export form the collector does not list; the test must fail, not skip. */
class UnsupportedExport extends Error {}

const astNode = (value: unknown): AstNode => (value ?? {}) as AstNode;
const astNodes = (value: unknown): AstNode[] =>
	Array.isArray(value) ? (value as AstNode[]) : [];
const exportedName = (value: unknown): string => {
	const node = astNode(value);
	return node.type === "Identifier" ? String(node.name) : String(node.value);
};
const exportKindOf = (kind: unknown): ExportKind =>
	kind === "type" ? "type" : "value";

const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

/** The parser language of a source file, by extension. */
const langOf = (file: string): ParserLanguage => {
	if (/\.d\.[cm]?ts$/.test(file)) return "dts";
	if (file.endsWith(".tsx")) return "tsx";
	if (file.endsWith(".jsx")) return "jsx";
	if (/\.[cm]?ts$/.test(file)) return "ts";
	return "js";
};

/** Every name a binding pattern binds (`export const { a, b: c } = …` included). */
const bindingNames = (pattern: AstNode): string[] => {
	switch (pattern.type) {
		case "Identifier":
			return [String(pattern.name)];
		case "ObjectPattern":
			return astNodes(pattern.properties).flatMap((property) =>
				bindingNames(
					astNode(
						property.type === "RestElement"
							? property.argument
							: property.value,
					),
				),
			);
		case "ArrayPattern":
			// an elision (`[f, , g]`) binds nothing
			return astNodes(pattern.elements).flatMap((element) =>
				element === null ? [] : bindingNames(astNode(element)),
			);
		case "AssignmentPattern":
			return bindingNames(astNode(pattern.left));
		default:
			throw new UnsupportedExport(`binding pattern ${pattern.type}`);
	}
};

/**
 * The names a module exports, sorted by name; type-only exports read `type X`.
 * `file` names the module in error messages and selects the parser language.
 */
const exportedNames = (source: string, file: string): string[] => {
	const found = new Map<string, ExportKind>();
	const add = (name: string, kind: ExportKind) => {
		// a name exported both ways is a value export
		if (found.get(name) !== "value") found.set(name, kind);
	};

	const program = astNode(parseAst(source, { lang: langOf(file) }, file));
	for (const statement of astNodes(program.body)) {
		if (statement.type === "ExportDefaultDeclaration") {
			add("default", "value");
			continue;
		}
		if (!statement.type.includes("Export")) continue;
		if (statement.type !== "ExportNamedDeclaration") {
			throw new UnsupportedExport(`${file}: ${statement.type} is not listed`);
		}
		const declared = exportKindOf(statement.exportKind);
		if (statement.declaration) {
			const declaration = astNode(statement.declaration);
			if (declaration.type === "VariableDeclaration") {
				for (const declarator of astNodes(declaration.declarations)) {
					for (const name of bindingNames(astNode(declarator.id)))
						add(name, declared);
				}
			} else if (astNode(declaration.id).type === "Identifier") {
				add(String(astNode(declaration.id).name), declared);
			} else {
				throw new UnsupportedExport(
					`${file}: export ${declaration.type} is not listed`,
				);
			}
		}
		for (const specifier of astNodes(statement.specifiers)) {
			const kind =
				exportKindOf(specifier.exportKind) === "type" || declared === "type"
					? "type"
					: "value";
			add(exportedName(specifier.exported), kind);
		}
	}

	return [...found]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)) // code-unit order: no locale dependence
		.map(([name, kind]) => (kind === "type" ? `type ${name}` : name));
};

/**
 * The source text of every file under the contract areas, keyed relative to
 * this file: `../<area>/<path>`, or `./<path>` for `src/core` itself. The
 * patterns are literals: Vite resolves the glob at transform time.
 */
const sources = import.meta.glob<string>(
	[
		"../map/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
		"../layers/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
		"../features/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
		"../measure/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
		"../toolkit/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
		"./**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
	],
	{ query: "?raw", import: "default", eager: true },
);

/** The contract of one area: module path → exported names, for modules that export something. */
const areaExports = (area: string): Record<string, string[]> => {
	const prefix = area === "core" ? "./" : `../${area}/`;
	const modules: Record<string, string[]> = {};
	for (const file of Object.keys(sources).sort()) {
		if (!file.startsWith(prefix) || TEST.test(file)) continue;
		const names = exportedNames(sources[file], file.slice(prefix.length));
		if (names.length > 0) modules[file.slice(prefix.length)] = names;
	}
	return modules;
};

describe("export collector", () => {
	it("lists declared exports in name order, type-only exports with a prefix", () => {
		expect(
			exportedNames(
				"export const a = 1;\nexport type B = string;\nexport function c() {}\n" +
					"export interface D {}\nexport enum E { X }\nexport declare const f: number;\n",
				"probe.ts",
			),
		).toEqual(["type B", "type D", "E", "a", "c", "type f"]);
	});

	it("lists every declarator, binding patterns and the default export", () => {
		expect(
			exportedNames(
				"export let a = 1, b = 2;\nexport const { c, d: e, ...rest } = o;\n" +
					"export const [f, , g = 1] = arr;\nexport default function Component() {}\n",
				"probe.tsx",
			),
		).toEqual(["a", "b", "c", "default", "e", "f", "g", "rest"]);
	});

	it("lists local export lists and re-exports by their exported names", () => {
		expect(
			exportedNames(
				"type T = string;\nconst value = 1;\nexport { value as v };\nexport type { T };\n" +
					'export { w } from "./other";\nexport type { U } from "./other";\n',
				"probe.ts",
			),
		).toEqual(["type T", "type U", "v", "w"]);
	});

	it("fails closed on export forms it does not list", () => {
		expect(() => exportedNames('export * from "./y";\n', "probe.ts")).toThrow(
			UnsupportedExport,
		);
		expect(() => exportedNames("export = {};\n", "probe.ts")).toThrow(
			UnsupportedExport,
		);
		expect(() => exportedNames("export as namespace N;\n", "probe.ts")).toThrow(
			UnsupportedExport,
		);
	});
});

describe("cross-lane export contract (ruling R17)", () => {
	for (const area of AREAS) {
		it(`pins the public exports of src/${area}`, () => {
			const modules = areaExports(area);
			// an empty area would pin nothing: the glob above must keep resolving
			expect(Object.keys(modules).length).toBeGreaterThan(0);
			expect(modules).toMatchSnapshot();
		});
	}
});
