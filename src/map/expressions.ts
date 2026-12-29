/**
 * Small style-expression helpers shared by the map-detail layer modules
 * (src/layers/detail, src/layers/transit, src/layers/shopping). They build
 * plain JSON values the way the existing street layers do (cast to the
 * paint property type), so no new runtime dependency appears.
 */

/**
 * `["interpolate", ["linear"], ["zoom"], z0, v0, z1, v1]` — a line's width
 * or a fill's opacity growing linearly with the camera zoom. Flat below z0
 * (interpolate holds v0) and extrapolating above z1 (zoom 16 overzooms the
 * zoom-15 tiles, where the widths keep growing — the contract's "5–9 px"
 * style ranges read as this interpolation).
 */
export const zoomInterp = (
	z0: number,
	v0: number,
	z1: number,
	v1: number,
) =>
	[
		"interpolate",
		["linear"],
		["zoom"],
		z0,
		v0,
		z1,
		v1,
	] as unknown as number;

/** The project's font stack as MapLibre `text-font` (CONTRACTS-DETAIL §7). */
export const FONT_STACK = [
	"-apple-system",
	"BlinkMacSystemFont",
	"Inter",
	"sans-serif",
] as const;

/**
 * The bold face of the stack (station labels are 12 px bold, §7): MapLibre's
 * local rasterizer sniffs the weight out of the FIRST family name
 * (glyph_manager.ts `_fontWeight`), so the family list leads with "Inter
 * bold"; a browser without Inter falls through to -apple-system/sans-serif
 * at the sniffed weight, which still draws bold.
 */
export const FONT_STACK_BOLD = [
	"Inter bold",
	"-apple-system",
	"BlinkMacSystemFont",
	"Inter",
	"sans-serif",
] as const;
