// @vitest-environment jsdom
/**
 * Tests for the export scene (§4.3): collectScene gathers the visible
 * overlay labels with their computed styles, rebuilds the drawings from
 * the stores, and builds the footer; composeSvg writes the same scene as
 * an SVG document. The map is the measure fakeMap shape; label elements
 * are planted in the jsdom document with stubbed rects.
 */
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useSelection } from "../../core/store";
import { createFakeMap, type FakeMap } from "../../measure/fakeMap";
import { useMeasure } from "../../measure/store";
import { collectScene, sceneTitle } from "./scene";
import { composeSvg } from "./compose-svg";
import { exportFilename } from "../ToolkitBar";
import { useToolkit } from "../store";

const reset = (): void => {
	useToolkit.setState({
		activeTool: null,
		coordinateFormat: "dd",
		corridor: null,
		profile: null,
		exportOpen: false,
		announcement: null,
	});
	useMeasure.setState({
		activeTool: null,
		distance: null,
		area: null,
		circles: null,
		announcement: null,
	});
	useSelection.setState({ hoveredId: null, selectedId: null });
};

const suburbs = {
	type: "FeatureCollection" as const,
	features: [
		{
			type: "Feature" as const,
			properties: { suburbId: "carlton", name: "Carlton" },
			geometry: {
				type: "Polygon" as const,
				coordinates: [
					[
						[0.49, -0.51],
						[0.51, -0.51],
						[0.51, -0.49],
						[0.49, -0.49],
						[0.49, -0.51],
					],
				],
			},
		},
	],
};

/** A planted overlay label with a stubbed rect and inline styles. */
const plantLabel = (
	className: string,
	text: string,
	rect: { x: number; y: number; w: number; h: number },
	style: Partial<CSSStyleDeclaration> = {},
): HTMLElement => {
	const element = document.createElement("div");
	element.dataset.planted = "true";
	element.className = className;
	element.textContent = text;
	Object.assign(element.style, {
		fontFamily: "Inter",
		fontSize: "13px",
		fontWeight: "600",
		color: "rgb(29, 47, 78)",
		...style,
	});
	element.getBoundingClientRect = () =>
		({
			left: rect.x,
			top: rect.y,
			right: rect.x + rect.w,
			bottom: rect.y + rect.h,
			width: rect.w,
			height: rect.h,
			x: rect.x,
			y: rect.y,
			toJSON: () => ({}),
		}) as DOMRect;
	document.body.appendChild(element);
	return element;
};

let map: FakeMap;

beforeEach(() => {
	reset();
	map = createFakeMap();
	// the canvas sits at the origin so label rects read relative to it
	map.getCanvas().getBoundingClientRect = () =>
		({
			left: 0,
			top: 0,
			right: 800,
			bottom: 600,
			width: 800,
			height: 600,
			x: 0,
			y: 0,
			toJSON: () => ({}),
		}) as DOMRect;
});

afterEach(() => {
	cleanup();
	for (const element of [...document.querySelectorAll("[data-planted]")])
		element.remove();
});

const gather = (canvasDataUrl = "data:image/png;base64,AAA") =>
	collectScene({
		map,
		canvasDataUrl,
		credits: "Test credits & more",
		suburbs,
		format: "dd",
		now: new Date(2026, 11, 30),
	});

describe("collectScene — the labels (§4.3)", () => {
	it("gathers every visible overlay label with its box, font and text", () => {
		plantLabel("lga-label", "Melbourne", { x: 100, y: 50, w: 80, h: 16 });
		plantLabel("suburb-label", "Carlton", { x: 300, y: 200, w: 60, h: 14 });
		const scene = gather();
		expect(scene.labels).toHaveLength(2);
		const lga = scene.labels.find((label) => label.text === "Melbourne");
		expect(lga).toMatchObject({
			x: 100,
			y: 50,
			width: 80,
			size: 13,
			weight: 600,
			text: "Melbourne",
		});
		expect(lga?.colour).toBe("rgb(29, 47, 78)");
	});

	it("skips hidden labels (display none, transparent, empty box)", () => {
		plantLabel("water-label", "Hobsons Bay", { x: 0, y: 0, w: 60, h: 14 });
		plantLabel(
			"park-label",
			"Royal Park",
			{ x: 0, y: 0, w: 60, h: 14 },
			{ display: "none" },
		);
		const transparent = plantLabel(
			"street-label",
			"Lygon Street",
			{ x: 0, y: 0, w: 60, h: 14 },
			{ opacity: "0" },
		);
		plantLabel("station-label", "No box", { x: 0, y: 0, w: 0, h: 0 });
		// jsdom reports opacity from the inline style
		transparent.style.opacity = "0";
		const scene = gather();
		expect(scene.labels.map((label) => label.text)).toEqual(["Hobsons Bay"]);
	});

	it("collects from every selector in the OVERLAY_LABELS set", () => {
		const names = [
			"lga-label",
			"suburb-label",
			"centre-label",
			"precinct-label",
			"cbd-callout",
			"park-label",
			"water-label",
			"station-label",
			"landmark-label",
			"shopping-label",
			"street-label",
		];
		for (const [i, name] of names.entries())
			plantLabel(name, `L${i}`, { x: 10 * i, y: 20, w: 30, h: 14 });
		const scene = gather();
		expect(scene.labels).toHaveLength(names.length);
	});
});

describe("collectScene — the drawings from the stores (§4.3)", () => {
	it("rebuilds the measure line, dots and pills as vectors", () => {
		useMeasure.setState({
			activeTool: "distance",
			distance: {
				points: [
					[0.3, -0.3],
					[0.4, -0.3],
				],
				finished: false,
			},
		});
		const scene = gather();
		// the centerline stroke + two dots + one segment pill
		expect(
			scene.strokes.some(
				(stroke) => stroke.colour === "#1f7a8c" && stroke.width === 2,
			),
		).toBe(true);
		expect(scene.dots).toHaveLength(2);
		expect(scene.texts.some((text) => /· \d+° /.test(text.text))).toBe(true);
	});

	it("rebuilds the corridor ring as a fill with the dashed centerline", () => {
		useToolkit.setState({
			activeTool: "corridor",
			corridor: {
				points: [
					[0.3, -0.3],
					[0.4, -0.3],
				],
				finished: false,
				width: 100,
			},
		});
		const scene = gather();
		expect(scene.fills).toHaveLength(1);
		expect(scene.fills[0].colour).toBe("#1f7a8c");
		expect(scene.fills[0].opacity).toBe(0.12);
		const dash = scene.strokes.find((stroke) => stroke.dash);
		expect(dash?.colour).toBe("#4a5f73");
		expect(dash?.dash).toEqual([6, 4]);
	});
});

describe("collectScene — the footer (§4.3)", () => {
	it("carries the selected suburb's name, the date, the RF, the centre and the credits verbatim", () => {
		useSelection.setState({ selectedId: "carlton" });
		const scene = gather();
		expect(scene.footer.title).toBe("Carlton");
		expect(scene.footer.date).toBe("30 December 2026");
		expect(scene.footer.rf).toMatch(/^≈ 1:\d[\d,]*$/);
		// the fake map's centre at (0.4, -0.3) in DD
		expect(scene.footer.centre).toBe("0.3000°S 0.4000°E");
		expect(scene.footer.credits).toBe(
			"Test credits & more · Map data © OpenStreetMap contributors",
		);
	});

	it("falls back to Metropolitan Melbourne with nothing selected", () => {
		expect(sceneTitle(suburbs, null)).toBe("Metropolitan Melbourne");
		expect(sceneTitle(suburbs, "carlton")).toBe("Carlton");
		expect(sceneTitle(null, "carlton")).toBe("Metropolitan Melbourne");
		expect(gather().footer.title).toBe("Metropolitan Melbourne");
	});

	it("the RF comes from the projection honestly", () => {
		const scene = gather();
		// the fake map: 100 px = 0.1° ≈ 11 119.5 m → m/px ≈ 111.2 → ≈ 1:420,000
		expect(scene.footer.rf).toBe("≈ 1:420,000");
	});
});

describe("composeSvg (§4.3)", () => {
	it("embeds the PNG, the labels as text, the drawings as paths, and the footer", () => {
		plantLabel("lga-label", "Melbourne & <Inner>", {
			x: 100,
			y: 50,
			w: 90,
			h: 16,
		});
		useToolkit.setState({
			activeTool: "corridor",
			corridor: {
				points: [
					[0.3, -0.3],
					[0.4, -0.3],
				],
				finished: false,
				width: 100,
			},
		});
		const scene = gather("data:image/png;base64,QUJD");
		const svg = composeSvg(scene);
		expect(svg.startsWith("<svg xmlns=")).toBe(true);
		expect(svg).toContain('<image href="data:image/png;base64,QUJD"');
		// the label as <text> with its font, XML-escaped
		expect(svg).toContain("Melbourne &amp; &lt;Inner&gt;");
		expect(svg).toContain('font-family="Inter"');
		// the drawings with explicit attributes
		expect(svg).toMatch(/<path d="M[^"]+" fill="#1f7a8c" fill-opacity="0.12"/);
		expect(svg).toContain('stroke-dasharray="6 4"');
		// the footer band and its text
		expect(svg).toContain("<rect");
		expect(svg).toContain("Metropolitan Melbourne");
		expect(svg).toContain("Test credits &amp; more");
		expect(svg.endsWith("</svg>")).toBe(true);
	});

	it("sizes the document to the map plus the footer band", () => {
		const scene = gather();
		const svg = composeSvg(scene);
		const height = Number(svg.match(/height="(\d+)"/)?.[1]);
		expect(height).toBeGreaterThan(scene.height);
	});
});

describe("exportFilename (§4.3)", () => {
	it("names files urbanica-<suburb|map>-YYYYMMDD.ext", () => {
		expect(exportFilename("Carlton", "png")).toMatch(
			/^urbanica-carlton-\d{8}\.png$/,
		);
		expect(exportFilename("St Kilda East", "svg")).toMatch(
			/^urbanica-st-kilda-east-\d{8}\.svg$/,
		);
		expect(exportFilename("", "png")).toMatch(/^urbanica-map-\d{8}\.png$/);
	});
});
