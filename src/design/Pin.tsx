import type { CSSProperties } from "react";

/**
 * A location pin — the "31 council areas" pill's marker, and the legend's
 * swatch for the map's pinned places (markets, discount stores, op shops,
 * chemists). Decorative (aria-hidden): the text beside it carries the
 * meaning; the pin only signals "a place". The hole is cut with fill-rule
 * evenodd so it stays the surface's own colour, whatever surface the pin
 * sits on. `className` picks the fill: the pill's `.u-pin` fills with
 * currentColor, the legend's `.u-swatch-pin` with its swatch colour.
 */
export function PinIcon({
	className = "u-pin",
	size = 14,
	style,
}: { className?: string; size?: number; style?: CSSProperties } = {}) {
	return (
		<svg className={className} style={style} aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" focusable="false">
			<path
				fillRule="evenodd"
				d="M8 1.25a5 5 0 0 0-5 5c0 3.1 3.6 6.9 4.62 7.9a.55.55 0 0 0 .76 0C9.4 13.15 13 9.35 13 6.25a5 5 0 0 0-5-5zM8 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"
			/>
		</svg>
	);
}
