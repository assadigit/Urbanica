import type { CSSProperties } from "react";

/**
 * A legend swatch (decorative: the entry's text carries the meaning, so
 * the swatch is aria-hidden). The colour always comes from the map theme
 * object (orchestrator/CONTRACTS.md §5.6) through a custom property —
 * never a literal — so the legend and the map cannot drift apart. Shape
 * and weight differ per kind as well, so nothing depends on colour alone.
 *
 * Lives in src/design since the map-interaction round: the floating map
 * legend (features/MapLegend.tsx) and the key-centres list both draw it.
 */
export function Swatch({
	kind,
	color,
	second,
}: {
	kind: "perimeter" | "regional" | "central-city" | "centre" | "centre-future";
	color: string;
	/** A second theme colour (fill or outline) for the two-tone kinds. */
	second?: string;
}) {
	const style = { "--u-swatch": color, ...(second !== undefined ? { "--u-swatch-2": second } : {}) } as CSSProperties;
	return <span className={`u-swatch u-swatch-${kind}`} style={style} aria-hidden="true" />;
}
