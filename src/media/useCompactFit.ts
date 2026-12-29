import { useLayoutEffect, useRef, useState } from "react";

/**
 * How much of the compact face is shown: 0 = the facts line as designed
 * (up to two lines), 1 = the one-line facts (COMPACT_LINE_BUDGET), 2 = nothing.
 */
export type CompactStep = 0 | 1 | 2;
export const COMPACT_STEPS = 3;

/** Half a pixel of tolerance: getBoundingClientRect is fractional. */
const TOLERANCE = 0.5;
const PANEL = '[data-testid="preview-panel"]';

/**
 * Whether D's "Read the full guide" button (src/features/SuburbPreview.tsx,
 * shown for the two suburbs with a full page) is still inside the visible
 * preview panel. null when the block is not in a panel or the panel has no
 * such button (the phone sheet, a suburb without a full page): nothing to
 * protect, the block stays as designed.
 */
export function guideButtonInsidePanel(block: HTMLElement): boolean | null {
	const panel = block.closest<HTMLElement>(PANEL);
	const button = panel?.querySelector<HTMLElement>(".u-preview-more");
	if (!panel || !button) return null;
	return (
		button.getBoundingClientRect().bottom <=
		panel.getBoundingClientRect().bottom + TOLERANCE
	);
}

/**
 * The compact face steps down until D's layout is intact again.
 *
 * Measured 29 December 2026 (session 2): with the official rent tile's year
 * line on main (4c9a672), the compact panel (620–880 px windows) has 8 px
 * of slack above the button for Carlton at 620 px and 28 px at 640 px — the
 * two-line facts block takes 29 px, so it pushed the button out. The block
 * is rendered, measured in a layout effect (before the browser paints, so
 * nothing flashes) and, when the button is no longer inside the panel,
 * re-rendered with less: one line, then nothing (an empty, hidden root, so
 * the panel can still be found). A suburb change starts again from the
 * full block; so does a panel that grows taller (ResizeObserver), so a
 * window grown taller gets the facts back. A panel that shrinks is not a
 * reset — it may be the block's own doing.
 *
 * `active`: the block is in the compact face (the hook must run every
 * render, so it is called before the block's own early returns).
 * `key`: what identifies the content — a new key measures afresh.
 * Resolves { ref, step }: the ref goes on the block's root element.
 */
export function useCompactFit(active: boolean, key: string) {
	const ref = useRef<HTMLDivElement>(null);
	const [state, setState] = useState<{ key: string; step: CompactStep }>({
		key: "",
		step: 0,
	});
	const step: CompactStep = active && state.key === key ? state.step : 0;

	useLayoutEffect(() => {
		if (!active) return;
		const el = ref.current;
		if (!el) return;
		if (
			step < COMPACT_STEPS - 1 &&
			guideButtonInsidePanel(el) === false
		) {
			setState({ key, step: (step + 1) as CompactStep });
			return;
		}
		const panel = el.closest<HTMLElement>(PANEL);
		if (!panel || typeof ResizeObserver === "undefined") return;
		let lastWidth = panel.clientWidth;
		let lastHeight = panel.clientHeight;
		const observer = new ResizeObserver(() => {
			const width = panel.clientWidth;
			const height = panel.clientHeight;
			if (width === lastWidth && height <= lastHeight) return;
			lastWidth = width;
			lastHeight = height;
			setState({ key, step: 0 });
		});
		observer.observe(panel);
		return () => observer.disconnect();
	}, [active, key, step]);

	return { ref, step };
}
