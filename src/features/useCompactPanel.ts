import { useEffect, useState } from "react";

/**
 * Short desktop windows cannot fit the full preview panel (the six tiles,
 * the guide link and credits need ~870px of panel height), so the panel
 * switches to the compact variant. Phone windows are excluded: the panel
 * is hidden there (≤768px shows the bottom sheet, which keeps the full
 * credits reachable) and matchMedia never fires for them.
 */
const QUERY = "(min-width: 769px) and (max-height: 820px)";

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
