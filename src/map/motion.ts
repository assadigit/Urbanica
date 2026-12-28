/**
 * Motion and breakpoint preferences the map overlays share. Read on demand
 * (not cached for the app's lifetime) so a user changing the OS setting is
 * honoured on the next move.
 */

/** True under prefers-reduced-motion: camera moves jump, fades are instant. */
export const prefersReducedMotion = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Phone breakpoint matching Agent D's bottom sheet (768 px), as in MapView. */
export const isPhone = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(max-width: 768px)").matches;
