import { useCallback, useEffect, useState } from "react";
import { loadSuburbIndex, type SuburbMeta } from "./suburbs";

/** The map shell MapView renders (src/map/MapView.tsx). */
const MAP_SHELL = ".map-shell";

/**
 * Whether the map has settled. MapCanvas's `load` handler sets
 * `data-map-ready="true"` on the shell; a canvas chunk or map that fails
 * leaves the attribute false and turns the loading overlay into
 * `role="alert"` (MapView's MapLoading).
 */
const mapSettled = (shell: Element): boolean =>
	shell.getAttribute("data-map-ready") === "true" ||
	shell.querySelector('[role="alert"]') !== null;

/**
 * Home's suburb index: the search box's suburb list, the panel's count
 * line and the suburb lookups behind the previews.
 *
 * Requested once the map is ready — never at mount. Requested at mount,
 * the 168 KB (gzip) suburbs.geojson went onto the wire while the entry
 * script was still streaming, ahead of the canvas chunk, and the map's own
 * phase-2 request (src/map/MapView.tsx) then hit the shared cache, so the
 * canvas gate on that phase protected nothing. Behind the map's `load`
 * event the file arrives after the council labels and the CBD callout —
 * the main content (tests/e2e/budget.e2e.ts) — and whichever of the map
 * and this index asks first starts the one download (src/core/loader.ts,
 * REQUEST C-2).
 *
 * The request is released by the first of:
 *  - the map settling, ready or failed — a failed map must not take the
 *    search down with it, which it never did;
 *  - the visitor reaching for search: `request()` is called on the search
 *    input's first focus and first change, the moment the search index is
 *    requested too, so nobody waits on the map to search (scope.ts's rule
 *    that a curious visitor never waits for the timer);
 *  - there being no map shell on the page: nothing to wait for.
 *
 * `loadSuburbIndex` never rejects; an unmounted Home ignores the result.
 */
export function useSuburbIndex(): [SuburbMeta[], () => void] {
	const [suburbs, setSuburbs] = useState<SuburbMeta[]>([]);
	/** flips once any trigger releases the request */
	const [requested, setRequested] = useState(false);
	const request = useCallback((): void => setRequested(true), []);

	useEffect(() => {
		if (!requested) return;
		let live = true;
		loadSuburbIndex().then((list) => {
			if (live) setSuburbs(list);
		});
		return () => {
			live = false;
		};
	}, [requested]);

	/* The map trigger: the shell's attributes while it loads, then nothing
	   once the request is out (requested flips, this effect re-runs and
	   returns above). */
	useEffect(() => {
		if (requested) return;
		const shell = document.querySelector(MAP_SHELL);
		if (shell === null || mapSettled(shell)) {
			setRequested(true);
			return;
		}
		const observer = new MutationObserver(() => {
			if (mapSettled(shell)) setRequested(true);
		});
		observer.observe(shell, {
			attributes: true,
			attributeFilter: ["data-map-ready", "role"],
			subtree: true,
		});
		return () => observer.disconnect();
	}, [requested]);

	return [suburbs, request];
}
