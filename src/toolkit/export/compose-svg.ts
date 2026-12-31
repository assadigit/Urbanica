/**
 * The SVG composer (§4.3): the same scene as an SVG document in CSS
 * pixels — the captured PNG embedded as an <image>, the labels as <text>
 * with their fonts, the drawings as <path> with explicit stroke/fill
 * attributes, and the footer band. Pure string building, jsdom-testable.
 */
import { footerHeight, wrapText } from "./compose-png";
import type { ExportScene } from "./scene";

const escapeXml = (text: string): string =>
	text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");

const round = (n: number): number => Math.round(n * 10) / 10;

/** Compose the SVG document (an XML string; the caller downloads it as .svg). */
export function composeSvg(scene: ExportScene): string {
	const footer = footerHeight(scene);
	const width = round(scene.width);
	const height = round(scene.height + footer);
	const parts: string[] = [];

	parts.push(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
	);
	// the map itself, embedded (§4.3)
	parts.push(
		`<image href="${scene.canvas.dataUrl}" x="0" y="0" width="${width}" height="${round(scene.height)}"/>`,
	);

	// the drawings below the labels, like the overlay
	for (const fill of scene.fills) {
		parts.push(
			`<path d="${fill.d}" fill="${fill.colour}" fill-opacity="${fill.opacity}" fill-rule="evenodd"/>`,
		);
	}
	for (const stroke of scene.strokes) {
		parts.push(
			`<path d="${stroke.d}" fill="none" stroke="${stroke.colour}" stroke-width="${stroke.width}"${
				stroke.dash ? ` stroke-dasharray="${stroke.dash.join(" ")}"` : ""
			} stroke-linecap="round" stroke-linejoin="round"/>`,
		);
	}
	for (const dot of scene.dots) {
		parts.push(
			`<circle cx="${round(dot.x)}" cy="${round(dot.y)}" r="${dot.r}" fill="#ffffff" stroke="#1f7a8c" stroke-width="2"/>`,
		);
	}

	// the landmark illustrations, embedded as data URLs by
	// embedLandmarkImages so the file stands alone, below the labels
	for (const landmark of scene.landmarks) {
		parts.push(
			`<image href="${escapeXml(landmark.image)}" x="${round(landmark.x)}" y="${round(landmark.y)}" width="${round(landmark.width)}" height="${round(landmark.height)}"/>`,
		);
		if (landmark.label) {
			const label = landmark.label;
			parts.push(
				`<text x="${round(label.x + label.width / 2)}" y="${round(label.y + label.height * 0.8)}" font-family="${escapeXml(label.font)}" font-size="${label.size}" font-weight="${label.weight}" fill="${label.colour}" text-anchor="middle" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${escapeXml(label.text)}</text>`,
			);
		}
	}

	// the labels, each with its own computed font (§4.3)
	for (const label of scene.labels) {
		if (label.background) {
			parts.push(
				`<rect x="${round(label.x)}" y="${round(label.y)}" width="${round(label.width)}" height="${round(label.height)}" rx="${round(label.height / 2)}" fill="${label.background}"/>`,
			);
		}
		parts.push(
			`<text x="${round(label.x + label.width / 2)}" y="${round(label.y + label.height * 0.8)}" font-family="${escapeXml(label.font)}" font-size="${label.size}" font-weight="${label.weight}" fill="${label.colour}" text-anchor="middle">${escapeXml(label.text)}</text>`,
		);
	}

	// the drawing texts with their white halo (paint-order, like the overlay)
	for (const text of scene.texts) {
		parts.push(
			`<text x="${round(text.x)}" y="${round(text.y)}" font-family="sans-serif" font-size="${text.size}" font-weight="${text.weight}" fill="${text.colour}" text-anchor="middle" dominant-baseline="middle" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${escapeXml(text.text)}</text>`,
		);
	}

	// the footer band (§4.3)
	parts.push(
		`<rect x="0" y="${round(scene.height)}" width="${width}" height="${round(footer)}" fill="#ffffff"/>`,
		`<text x="12" y="${round(scene.height + 12 + 11)}" font-family="sans-serif" font-size="13" font-weight="700" fill="#1d1d1f">${escapeXml(
			`${scene.footer.title}  ·  ${scene.footer.date}  ·  ${scene.footer.rf}  ·  ${scene.footer.centre}`,
		)}</text>`,
	);
	let y = scene.height + 12 + 16 + 6 + 9;
	for (const line of wrapText(scene.footer.credits, scene.width - 24, 9)) {
		parts.push(
			`<text x="12" y="${round(y)}" font-family="sans-serif" font-size="9" fill="#585e6a">${escapeXml(line)}</text>`,
		);
		y += 12;
	}

	parts.push("</svg>");
	return parts.join("\n");
}
