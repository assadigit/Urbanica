import { useEffect, useState } from "react";

/**
 * Short desktop windows cannot fit the full preview panel, so the panel
 * switches to the compact variant. Measured with real draft content
 * (session 4): the full preview needs ~832–856px of panel, so its guide
 * button only stays above the fold from ~880px-tall viewports; below that
 * the compact variant (575–596px of panel) keeps title, guide, six tiles
 * and the guide button visible down to ~600px-tall windows. Phone windows
 * are excluded: the panel is hidden there (≤768px shows the bottom sheet,
 * which keeps the full credits reachable) and matchMedia never fires for
 * them.
 */
const QUERY = "(min-width: 769px) and (max-height: 880px)";

/** True while the floating preview panel must use the compact variant. */
export function useCompactPanel(): boolean {
	const [compact, setCompact] = useState(() =>
		typeof window === "undefined" || window.matchMedia === undefined
			? false
			: window.matchMedia(QUERY).matches,
	);

	useEffect(() => {
		if (window.matchMedia === undefined) return;
		const mql = window.matchMedia(QUERY);
		const onChange = () => setCompact(mql.matches);
		onChange();
		mql.addEventListener("change", onChange);
		return () => mql.removeEventListener("change", onChange);
	}, []);

	return compact;
}
