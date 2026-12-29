import type { CSSProperties } from "react";

/**
 * Swatches for the overlay layer control's rows (map-detail round,
 * orchestrator/CONTRACTS-DETAIL.md §7 and §9). Every colour comes from the
 * detail tokens in src/design/tokens.css through the classes in ui.css —
 * never a literal — so the legend and Agent B's map layers read one source
 * and cannot drift apart. Like the coverage legend's swatches these are
 * decorative: the row's text carries the meaning, so they are aria-hidden,
 * and shape and weight differ per kind so nothing depends on colour alone.
 *
 * The swatches draw at roughly twice the map's paint size: a 4 px map dot
 * becomes 10 px here, a 1.5–2.5 px line 2–3 px, so each symbol is legible
 * inside a 44 px row while keeping the map's proportions (the freeway is
 * wider than the street, the owner-named dot bigger than the class dot).
 */

/** The road hierarchy in one swatch: a freeway, a street and a dashed footpath. */
export function RoadSwatch() {
	return (
		<svg className="u-lswatch u-lswatch-road" viewBox="0 0 28 16" aria-hidden="true" focusable="false">
			{/* freeway: casing plus centre line */}
			<line className="is-freeway-casing" x1="1" y1="3.5" x2="27" y2="3.5" />
			<line className="is-road-line" x1="1" y1="3.5" x2="27" y2="3.5" />
			{/* street: casing plus centre line */}
			<line className="is-street-casing" x1="1" y1="10" x2="27" y2="10" />
			<line className="is-road-line is-road-line-thin" x1="1" y1="10" x2="27" y2="10" />
			{/* footpath: dashed */}
			<line className="is-footpath" x1="1" y1="14.6" x2="27" y2="14.6" />
		</svg>
	);
}

/** Public transport: a railway line, a tram line and a station dot. */
export function TransitSwatch() {
	return (
		<svg className="u-lswatch u-lswatch-transit" viewBox="0 0 28 16" aria-hidden="true" focusable="false">
			<line className="is-rail" x1="1" y1="4" x2="27" y2="4" />
			<line className="is-tram" x1="1" y1="11" x2="27" y2="11" />
			<circle className="is-station-ring" cx="6" cy="4" r="3" />
			<circle className="is-station" cx="6" cy="4" r="2.2" />
		</svg>
	);
}

/** A bus route: the orange line at its map opacity. */
export function BusLineSwatch() {
	return (
		<svg className="u-lswatch u-lswatch-bus" viewBox="0 0 28 16" aria-hidden="true" focusable="false">
			<line className="is-bus" x1="1" y1="8" x2="27" y2="8" />
		</svg>
	);
}

/**
 * A dot swatch. `size` is the dot's diameter in px, `tone` one of the
 * contract's dot classes: `owner` (the white-ringed owner-named shopping
 * dot), `other` (the smaller class dot), `landmark`, or `taxi` (the
 * yellow dot with its dark outline).
 */
export function DotSwatch({ size, tone }: { size: 8 | 10 | 12; tone: "owner" | "other" | "landmark" | "taxi" }) {
	const style = { "--u-dot-size": `${size}px` } as CSSProperties;
	return <span className={`u-lswatch-dot is-${tone}`} style={style} aria-hidden="true" />;
}

/**
 * The stand-in for a chain's brand logo (owner decision, 29 December 2026:
 * supermarket and chain branches draw with the chain's own logo, never a
 * text label "affordable"). A rounded tile in the owner-named shopping
 * purple — the real logos are map sprites Agent A builds into
 * public/sprites/shopping.*; the row's text explains what the tile stands
 * for.
 */
export function LogoTileSwatch() {
	return (
		<span className="u-lswatch-logo" aria-hidden="true">
			<span className="u-lswatch-logo-mark" />
		</span>
	);
}

/** A small park: the lighter green the detail set draws parks in. */
export function ParkSwatch() {
	return <span className="u-lswatch-park" aria-hidden="true" />;
}
