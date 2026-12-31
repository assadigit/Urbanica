/**
 * The PNG composer (§4.3): the collected scene drawn onto an offscreen
 * canvas at device-pixel resolution — the captured map, every label with
 * its own font, the drawings as vectors, and the white footer band with
 * title, date, representative fraction, view centre and the credits.
 *
 * Browser-only (canvas 2D): exercised by the e2e gate, not by jsdom.
 */
import type { ExportScene } from "./scene";

/** The footer band's minimum height (§4.3: ~56 px; it grows with the credits). */
export const FOOTER_MIN_PX = 56;
const PAD = 12;

/** Wrap `text` into lines no wider than `maxPx` at ~0.5·size px per char. */
export function wrapText(text: string, maxPx: number, size: number): string[] {
	const perChar = size * 0.5;
	const maxChars = Math.max(24, Math.floor(maxPx / perChar));
	const words = text.split(/\s+/);
	const lines: string[] = [];
	let line = "";
	for (const word of words) {
		const candidate = line ? `${line} ${word}` : word;
		if (candidate.length > maxChars && line) {
			lines.push(line);
			line = word;
		} else {
			line = candidate;
		}
	}
	if (line) lines.push(line);
	return lines;
}

/** The footer's total height for the scene's width (the credits wrap). */
export function footerHeight(scene: ExportScene): number {
	const line = scene.footer.credits.length > 0;
	if (!line) return FOOTER_MIN_PX;
	const rows = wrapText(scene.footer.credits, scene.width - 2 * PAD, 9).length;
	// title row (16) + gap + credits rows (12 px each) + padding, ≥ 56
	return Math.max(FOOTER_MIN_PX, 16 + 6 + rows * 12 + 2 * PAD);
}

/**
 * Compose the PNG. The labels' rect positions are scaled by `dpr`; the
 * drawings are stroked at CSS-pixel sizes scaled up to keep their on-screen
 * weight. Returns the canvas — the caller turns it into a Blob.
 */
export async function composePng(
	scene: ExportScene,
	dpr: number,
): Promise<HTMLCanvasElement> {
	const footer = footerHeight(scene);
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(scene.width * dpr);
	canvas.height = Math.round((scene.height + footer) * dpr);
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("canvas 2d unavailable");

	// the map itself
	const image = new Image();
	image.src = scene.canvas.dataUrl;
	await image.decode();
	ctx.drawImage(image, 0, 0, canvas.width, Math.round(scene.height * dpr));

	const scale = (n: number): number => n * dpr;

	// the drawings below the labels, like the overlay. Path data is in
	// CSS pixels, so draw it under a dpr transform — without this the
	// paths landed at CSS coordinates on a device-pixel canvas (half
	// size, top-left, on a retina screen: effectively missing).
	ctx.save();
	ctx.scale(dpr, dpr);
	for (const fill of scene.fills) {
		ctx.globalAlpha = fill.opacity;
		ctx.fillStyle = fill.colour;
		ctx.fill(new Path2D(fill.d));
		ctx.globalAlpha = 1;
	}
	for (const stroke of scene.strokes) {
		ctx.strokeStyle = stroke.colour;
		ctx.lineWidth = stroke.width;
		ctx.setLineDash(stroke.dash ?? []);
		ctx.stroke(new Path2D(stroke.d));
		ctx.setLineDash([]);
	}
	ctx.restore();
	for (const dot of scene.dots) {
		ctx.beginPath();
		ctx.arc(scale(dot.x), scale(dot.y), scale(dot.r), 0, Math.PI * 2);
		ctx.fillStyle = "#ffffff";
		ctx.strokeStyle = dot.r >= 5 ? "#1f7a8c" : "#1f7a8c";
		ctx.lineWidth = scale(2);
		ctx.fill();
		ctx.stroke();
	}

	// the landmark illustrations (DOM <img> markers gathered into the
	// scene), below the name labels like on screen; a picture that
	// fails to load is skipped, never the whole export
	for (const landmark of scene.landmarks) {
		try {
			const picture = new Image();
			picture.src = landmark.image;
			await picture.decode();
			ctx.drawImage(
				picture,
				scale(landmark.x),
				scale(landmark.y),
				scale(landmark.width),
				scale(landmark.height),
			);
		} catch {
			continue;
		}
		if (landmark.label) {
			const label = landmark.label;
			ctx.font = `${label.weight} ${scale(label.size)}px ${label.font}`;
			ctx.textBaseline = "top";
			ctx.textAlign = "center";
			ctx.strokeStyle = "#ffffff";
			ctx.lineWidth = scale(3);
			ctx.lineJoin = "round";
			const cx = scale(label.x + label.width / 2);
			ctx.strokeText(label.text, cx, scale(label.y));
			ctx.fillStyle = label.colour;
			ctx.fillText(label.text, cx, scale(label.y));
		}
	}

	// the labels, each with its own computed font
	for (const label of scene.labels) {
		if (label.background) {
			ctx.fillStyle = label.background;
			ctx.beginPath();
			ctx.roundRect(
				scale(label.x),
				scale(label.y),
				scale(label.width),
				scale(label.height),
				scale(label.height / 2),
			);
			ctx.fill();
		}
		ctx.font = `${label.weight} ${scale(label.size)}px ${label.font}`;
		ctx.textBaseline = "top";
		ctx.textAlign = "center";
		ctx.fillStyle = label.colour;
		ctx.fillText(label.text, scale(label.x + label.width / 2), scale(label.y));
	}

	// the drawing texts (totals, segment pills) with their white halo
	for (const text of scene.texts) {
		ctx.font = `${text.weight} ${scale(text.size)}px sans-serif`;
		ctx.textBaseline = "middle";
		ctx.textAlign = "center";
		if (text.halo) {
			ctx.strokeStyle = "#ffffff";
			ctx.lineWidth = scale(3);
			ctx.lineJoin = "round";
			ctx.strokeText(text.text, scale(text.x), scale(text.y));
		}
		ctx.fillStyle = text.colour;
		ctx.fillText(text.text, scale(text.x), scale(text.y));
	}

	// the footer band (§4.3)
	const top = Math.round(scene.height * dpr);
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, top, canvas.width, canvas.height - top);
	const base = top + scale(PAD);
	ctx.textBaseline = "top";
	ctx.textAlign = "left";
	ctx.fillStyle = "#1d1d1f";
	ctx.font = `700 ${scale(13)}px sans-serif`;
	ctx.fillText(
		`${scene.footer.title}  ·  ${scene.footer.date}  ·  ${scene.footer.rf}  ·  ${scene.footer.centre}`,
		scale(PAD),
		base,
	);
	ctx.fillStyle = "#585e6a";
	ctx.font = `400 ${scale(9)}px sans-serif`;
	let y = base + scale(16 + 6);
	for (const line of wrapText(scene.footer.credits, scene.width - 2 * PAD, 9)) {
		ctx.fillText(line, scale(PAD), y);
		y += scale(12);
	}

	return canvas;
}
