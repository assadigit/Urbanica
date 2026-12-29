import { useEffect, useState } from "react";

/**
 * Which host surface the media block sits in. Phones (≤ 768 px, the same
 * breakpoint as the phone bottom sheet) get the full-width banner; every
 * other window gets the panel variants, whose choice is the caller's
 * (compact vs thumbnail). Safe without matchMedia (jsdom, old engines):
 * treated as a desktop window.
 */
const QUERY = "(max-width: 768px)";

export type MediaLayout = "banner" | "desktop";

/**
 * The four faces of the media block: "compact" (short desktop windows),
 * "thumb" (the desktop panel), "banner" (the phone sheet) and "page" (the
 * suburb full page).
 */
export type MediaVariant = "compact" | "thumb" | "banner" | "page";

const matchesPhone = () =>
	typeof window !== "undefined" &&
	window.matchMedia !== undefined &&
	window.matchMedia(QUERY).matches;

/** "banner" while the window is phone-sized, else "desktop". */
export function useMediaLayout(): MediaLayout {
	const [layout, setLayout] = useState<MediaLayout>(() =>
		matchesPhone() ? "banner" : "desktop",
	);

	useEffect(() => {
		if (typeof window === "undefined" || window.matchMedia === undefined)
			return;
		const mql = window.matchMedia(QUERY);
		const onChange = () => setLayout(mql.matches ? "banner" : "desktop");
		onChange();
		mql.addEventListener("change", onChange);
		return () => mql.removeEventListener("change", onChange);
	}, []);

	return layout;
}
