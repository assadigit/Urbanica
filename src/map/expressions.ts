/**
 * Style-expression helpers shared by the layer modules.
 */
import type { ExpressionSpecification } from "maplibre-gl";

/**
 * `["interpolate", ["linear"], ["zoom"], z1, v1, z2, v2]` — a value that
 * grows linearly with zoom from v1 at z1 to v2 at z2 and stays flat beyond
 * both. Every width of CONTRACTS-DETAIL §7.2 / §7.1 is written this way.
 */
export const zoomInterp = (
	z1: number,
	v1: number,
	z2: number,
	v2: number,
): ExpressionSpecification => [
	"interpolate",
	["linear"],
	["zoom"],
	z1,
	v1,
	z2,
	v2,
];

/**
 * Evaluates a `zoomInterp` expression (or a plain number) at a zoom the way
 * MapLibre does: linear between the two stops, clamped outside them. Tests
 * use it to compare the widths of two layers at one zoom — the road
 * hierarchy gate of CONTRACTS-DETAIL §7.2. NaN for any other expression.
 */
export function evalZoomInterp(
	expression: ExpressionSpecification | number,
	zoom: number,
): number {
	if (typeof expression === "number") return expression;
	if (expression[0] !== "interpolate") return Number.NaN;
	const [z1, v1, z2, v2] = expression.slice(3) as number[];
	const t = Math.min(1, Math.max(0, (zoom - z1) / (z2 - z1)));
	return v1 + (v2 - v1) * t;
}
