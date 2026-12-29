// @ts-expect-error — no type definitions for "node:fs" in this project (as src/map/theme.test.ts)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* Token contract for the icon system (docs/ICON-SYSTEM-SPEC.md §8): one size
   scale, one stroke, and no colour that is not an alias of an existing
   token. Read from disk because jsdom does not compute CSS. ---- */

const css = readFileSync(new URL("./icons.css", import.meta.url), "utf8") as string;

describe("icons.css tokens", () => {
	it.each([
		["--u-icon-size-xs", "14px"],
		["--u-icon-size-sm", "16px"],
		["--u-icon-size-md", "18px"],
		["--u-icon-size-lg", "20px"],
		["--u-icon-size-xl", "24px"],
		["--u-icon-size-2xl", "32px"],
	])("%s is %s", (token, value) => {
		expect(css).toContain(`${token}: ${value};`);
	});

	it("sets the stroke exactly once, for every size", () => {
		expect(css.match(/--u-icon-stroke:/g)).toHaveLength(1);
		expect(css).toMatch(/--u-icon-stroke: [\d.]+;/);
	});

	it("defines no colour of its own: tones alias the existing tokens", () => {
		expect(css.includes("#")).toBe(false);
		expect(css).toContain(".u-icon-muted {\n\tcolor: var(--u-text-muted);");
		expect(css).toContain(".u-icon-normal {\n\tcolor: var(--u-text);");
		expect(css).toContain(".u-icon-accent {\n\tcolor: var(--u-accent);");
	});

	it("sizes come from the tokens, not from fixed pixels on the element", () => {
		expect(css).toContain("inline-size: var(--u-icon-size, var(--u-icon-size-md));");
		expect(css).toContain("block-size: var(--u-icon-size, var(--u-icon-size-md));");
		expect(css).toContain("stroke-width: var(--u-icon-stroke);");
	});
});
