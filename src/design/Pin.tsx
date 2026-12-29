/**
 * A location pin for the "31 council areas" pill. Decorative (aria-hidden):
 * the pill's text carries the meaning; the pin only signals "a place".
 * The hole is cut with fill-rule evenodd so it stays the pill's own fill
 * colour, whatever surface the pill sits on.
 */
export function PinIcon() {
	return (
		<svg className="u-pin" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" focusable="false">
			<path
				fillRule="evenodd"
				d="M8 1.25a5 5 0 0 0-5 5c0 3.1 3.6 6.9 4.62 7.9a.55.55 0 0 0 .76 0C9.4 13.15 13 9.35 13 6.25a5 5 0 0 0-5-5zM8 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"
			/>
		</svg>
	);
}
