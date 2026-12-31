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
 *
 * Drawn with CSS alone — backgrounds, radii and one repeating gradient for
 * the footpath dash — like the coverage legend's swatches. The icon system
 * reserves inline SVG for brand and illustrative marks
 * (docs/ICON-SYSTEM-SPEC.md §5: these mirror the map's cartographic paint,
 * they are not UI icons and no Tabler glyph could draw a road casing), so
 * they stay on the same side of the guard as every other legend swatch.
 */

/** The road hierarchy in one swatch: a freeway, a street and a dashed footpath. */
export function RoadSwatch() {
	return (
		<span className="u-lswatch u-lswatch-road" aria-hidden="true">
			{/* freeway: casing plus centre line */}
			<span className="is-freeway">
				<span className="is-line" />
			</span>
			{/* street: casing plus centre line */}
			<span className="is-street">
				<span className="is-line is-line-thin" />
			</span>
			{/* footpath: dashed */}
			<span className="is-footpath" />
		</span>
	);
}

/** Public transport: a railway line, a tram line and a station dot. */
export function TransitSwatch() {
	return (
		<span className="u-lswatch u-lswatch-transit" aria-hidden="true">
			<span className="is-rail" />
			<span className="is-tram" />
			<span className="is-station">
				<span className="is-station-core" />
			</span>
		</span>
	);
}

/** A bus route: the orange line at its map opacity. */
export function BusLineSwatch() {
	return (
		<span className="u-lswatch u-lswatch-bus" aria-hidden="true">
			<span className="is-bus" />
		</span>
	);
}

/**
 * A dot swatch. `size` is the dot's diameter in px, `tone` one of the
 * contract's dot classes: `owner` (the white-ringed owner-named shopping
 * dot), `other` (the smaller class dot), `landmark`, `taxi` (the
 * yellow dot with its dark outline), `iranian` / `government` (the
 * newcomer layer's curated pins — Round 4, both the white-ringed
 * owner treatment), plus the REQUEST-1 port's kinds: the shopping
 * classes `cheapEats` / `meGrocer` / `iranianGrocer` / `printing` /
 * `bicycleShop`, the services `medical` / `bank` / `community` /
 * `gym` / `aquatic`, the facilities `bbq` / `outdoorGym` /
 * `bicycleRepair` / `picnic`, and `beach` (the sand fill).
 */
export function DotSwatch({
	size,
	tone,
}: {
	size: 8 | 10 | 12;
	tone:
		| "owner"
		| "other"
		| "landmark"
		| "taxi"
		| "iranian"
		| "government"
		| "cheapEats"
		| "meGrocer"
		| "iranianGrocer"
		| "printing"
		| "bicycleShop"
		| "medical"
		| "bank"
		| "community"
		| "gym"
		| "aquatic"
		| "bbq"
		| "outdoorGym"
		| "bicycleRepair"
		| "picnic"
		| "beach";
}) {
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

/**
 * The Landmarks row's swatch: one of the curated illustrations itself
 * (Flinders Street Station, public/landmarks/) at legend size, so the
 * row shows what it toggles. Decorative like every swatch — the row's
 * text carries the meaning. The detail landmark dots share the same
 * flag, so one row still controls both.
 */
export function LandmarkSwatch() {
	return (
		<img
			className="u-lswatch-landmark"
			src="/landmarks/flinders-street-station.webp"
			alt=""
			aria-hidden="true"
			loading="lazy"
			draggable={false}
		/>
	);
}
