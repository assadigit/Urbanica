// vitest runs this file in node; @types/node is not installed (package.json
// is orchestrator-owned), so the module's shape is declared here
// @ts-expect-error — no type definitions for "node:fs" in this project
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COUNCIL_FADE_FLOOR } from "./zoomBands";
import { opacity, theme } from "./theme";

/**
 * The palette amendment (orchestrator/VISUAL-FIDELITY-ROUND.md §2) and its
 * contrast law: every label reaches WCAG AA (4.5:1) on every fill it can
 * sit on, and the DOM overlays' CSS variables never drift from the GL
 * paint tokens.
 */

const channel = (hex: string, offset: number): number =>
	Number.parseInt(hex.slice(offset, offset + 2), 16);

const parse = (colour: string): [number, number, number, number] => {
	const match = /^#([0-9a-f]{6})$/i.exec(colour);
	if (match)
		return [
			channel(match[1], 0),
			channel(match[1], 2),
			channel(match[1], 4),
			1,
		];
	const rgba = /^rgba?\(([^)]+)\)$/i.exec(colour);
	if (!rgba) throw new Error(`unsupported colour ${colour}`);
	const [r, g, b, a = 1] = rgba[1]
		.split(/[ ,/]+/)
		.filter(Boolean)
		.map(Number);
	return [r, g, b, a];
};

const luminance = ([r, g, b]: [number, number, number, number]): number => {
	const lin = [r, g, b].map((v) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
};

/** WCAG 2.x contrast ratio between two colours; an alpha foreground is flattened onto the background first. */
const contrast = (
	foreground: string,
	background: string,
	alpha = 1,
): number => {
	const f = parse(foreground);
	const b = parse(background);
	const flat: [number, number, number, number] = [
		f[0] * alpha + b[0] * (1 - alpha),
		f[1] * alpha + b[1] * (1 - alpha),
		f[2] * alpha + b[2] * (1 - alpha),
		1,
	];
	const l1 = luminance(flat);
	const l2 = luminance(b);
	return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

/** The flat colour of a translucent tint over the land tone. */
const over = (tint: string, land: string): string => {
	const t = parse(tint);
	const b = parse(land);
	return `#${[0, 1, 2]
		.map((i) =>
			Math.round(t[i] * t[3] + b[i] * (1 - t[3]))
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
};

/** Every fill a label can sit on: the five map surfaces plus the selection tints. */
const fills = {
	canvas: theme.canvas,
	land: theme.land,
	water: theme.water,
	park: theme.park,
	regional: theme.regionalLand,
	selectionTint: over(`rgba(26, 92, 255, 0.16)`, theme.land),
	hoverTint: over(`rgba(26, 92, 255, 0.07)`, theme.land),
	centralCityTint: over(theme.centralCityFill, theme.land),
	precinctTint: over(theme.precinctFill, theme.land),
};

const worst = (label: string, alpha = 1): { fill: string; ratio: number } => {
	let result = { fill: "", ratio: Number.POSITIVE_INFINITY };
	for (const [fill, colour] of Object.entries(fills)) {
		const ratio = contrast(label, colour, alpha);
		if (ratio < result.ratio) result = { fill, ratio };
	}
	return result;
};

describe("the palette amendment (round 2)", () => {
	it("sets the amended values under the contract names", () => {
		expect(theme.canvas).toBe("#ffffff");
		expect(theme.land).toBe("#f5f4ec");
		expect(theme.water).toBe("#cfe2f5");
		expect(theme.waterLine).toBe("#a9c9e8");
		expect(theme.park).toBe("#cfe6c4");
		expect(theme.regionalLand).toBe("#eef0f3");
		expect(theme.regionalOutline).toBe("#dde2e7");
		expect(theme.perimeter).toBe("#1f7a8c");
		expect(theme.councilLabel).toBe("#1d2f4e");
		// #5c6270 in the amendment measured 4.43:1 on the selection tint; the
		// locality tone is a hair darker so every fill clears 4.5:1
		expect(theme.label).toBe("#585e6a");
		expect(theme.centralCity).toBe("#1f3a5f");
		expect(theme.centralCityInk).toBe("#1f3a5f");
		expect(theme.centreDot).toBe("#1f3a5f");
		// #6b7280 in the amendment measured 4.23:1 on the regional fill; the
		// caption is a hair darker so it clears 4.5:1 there as well
		expect(theme.lockLabel).toBe("#5c6270");
		expect(theme.accentTeal).toBe(theme.perimeter);
		// the active land reads distinctly from the white canvas at every zoom
		expect(contrast(theme.land, theme.canvas)).toBeGreaterThan(1.08);
	});
});

describe("label contrast on every fill (WCAG 2.2 AA, spec §10)", () => {
	const labels: [string, string][] = [
		["councilLabel", theme.councilLabel],
		["label", theme.label],
		["centreLabel", theme.centreLabel],
		["centreLabelFuture", theme.centreLabelFuture],
		["waterLabel", theme.waterLabel],
		["parkLabel", theme.parkLabel],
		["streetLabel", theme.streetLabel],
		["precinctLabel", theme.precinctLabel],
		["stationLabel (theme.text)", theme.text],
		["accentText (hovered locality)", theme.accentText],
	];

	it.each(labels)("%s reaches 4.5:1 on every fill", (_name, colour) => {
		const low = worst(colour);
		expect(low.ratio, `lowest on ${low.fill}`).toBeGreaterThanOrEqual(4.5);
	});

	it("keeps the dimmed council name above 4.5:1 at the transition floor", () => {
		const low = worst(theme.councilLabel, COUNCIL_FADE_FLOOR);
		expect(
			low.ratio,
			`lowest on ${low.fill} at opacity ${COUNCIL_FADE_FLOOR}`,
		).toBeGreaterThanOrEqual(4.5);
	});

	it("the lock caption and the central-city pill reach 4.5:1 on their own grounds", () => {
		expect(contrast(theme.lockLabel, "#ffffff")).toBeGreaterThanOrEqual(4.5);
		expect(contrast(theme.lockLabel, theme.regionalLand)).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#ffffff", theme.centralCityInk)).toBeGreaterThanOrEqual(
			4.5,
		);
	});

	it("the perimeter stays a visible graphical line on every fill (3:1)", () => {
		for (const [fill, colour] of Object.entries(fills))
			expect(contrast(theme.perimeter, colour), fill).toBeGreaterThanOrEqual(3);
	});
});

describe("the DOM overlays mirror the GL tokens", () => {
	const css = readFileSync(
		new URL("./MapView.css", import.meta.url),
		"utf8",
	) as string;
	const variable = (name: string): string => {
		const match = new RegExp(`--u-${name}:\\s*([^;]+);`).exec(css);
		if (!match) throw new Error(`--u-${name} is not defined in MapView.css`);
		return match[1].trim();
	};
	const rgba = (colour: string): string => {
		const [r, g, b, a] = parse(colour);
		return `rgba(${r}, ${g}, ${b}, ${a})`;
	};

	it.each([
		["text", theme.text],
		["accent", theme.accent],
		["accent-text", theme.accentText],
		["accent-teal", theme.accentTeal],
		["label", theme.label],
		["canvas", theme.canvas],
		["land", theme.land],
		["water-fill", theme.water],
		["park-fill", theme.park],
		["regional-land", theme.regionalLand],
		["regional-outline", theme.regionalOutline],
		["perimeter", theme.perimeter],
		["council-label", theme.councilLabel],
		["central-city", theme.centralCity],
		["central-city-ink", theme.centralCityInk],
		["centre-dot", theme.centreDot],
		["centre-future", theme.centreFuture],
		["centre-label", theme.centreLabel],
		["centre-label-future", theme.centreLabelFuture],
		["precinct-outline", theme.precinctOutline],
		["precinct-label", theme.precinctLabel],
		["water", theme.waterLabel],
		["park-label", theme.parkLabel],
		["street-label", theme.streetLabel],
		["lock-label", theme.lockLabel],
	])("--u-%s equals theme", (name, value) => {
		expect(variable(name)).toBe(value.startsWith("rgba") ? rgba(value) : value);
	});
});

describe("the selected council's wash (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §4.2)", () => {
	it("is translucent inside the spec's 0.16–0.24 band and distinct from the suburb tints", () => {
		expect(opacity.councilSelected).toBeGreaterThanOrEqual(0.16);
		expect(opacity.councilSelected).toBeLessThanOrEqual(0.24);
		expect(opacity.councilSelected).toBeGreaterThan(opacity.hover);
	});
});
