/**
 * Melbourne boundary overlay (the boundary-toggle feature): two
 * off-by-default overlays that set the City of Melbourne and Greater
 * Melbourne apart on the map —
 *
 *  - the City of Melbourne (council `lga-343`, the municipality on
 *    maps.melbourne.vic.gov.au): its official municipal boundary is
 *    drawn as the strongest council-coloured outline with a white
 *    casing and a pale navy tint, so the municipality reads clearly
 *    against its neighbouring councils (Moonee Valley, Merri-bek,
 *    Maribyrnong, Yarra, Port Phillip, Stonnington), which keep their
 *    quiet internal edges (lgas-outline). The real geometry is the
 *    Vicmap Admin LGA polygon the map already ships — no approximation.
 *  - Greater Melbourne: the derived metropolitan perimeter is emphasised
 *    with a heavier teal line over the always-drawn perimeter, and the
 *    whole metropolitan area takes a pale teal tint, so the extent of
 *    the 31 councils reads at a glance — the same idea as the Greater
 *    Melbourne switch on the reference map.
 *
 * Both draw only while their legend switch is on (the `melbourneCity`
 * and `greaterMelbourne` flags of the overlay store, persisted per
 * device like every other overlay group); the layers stay in the style
 * with `visibility: none` while off, so the diffed style keeps one
 * source of truth (src/map/overlayGroups.ts). The picked council's
 * blue highlight stays the strongest geographic outline on the map;
 * these layers sit just beneath it.
 */
import type { FilterSpecification, LayerSpecification } from "maplibre-gl";
import { lgasSourceId } from "../lgas";
import { metroSourceId } from "../metro";
import { theme } from "../../map/theme";

/** The City of Melbourne council (Vicmap LGA_POLYGON code 343) — the
 * municipality the melbourneCity overlay outlines. Tests pin the id
 * against the shipped data (tests/geography.test.ts "Melbourne is
 * lga-343"). */
export const MELBOURNE_LGA_ID = "lga-343";

/** Only the City of Melbourne feature of the lgas source. */
const melbourneFilter: FilterSpecification = [
	"==",
	["get", "lgaId"],
	MELBOURNE_LGA_ID,
];

/* ---- the City of Melbourne (the melbourneCity switch) ---- */

export const melbourneFillLayerId = "melbourne-boundary-fill" as const;
export const melbourneCasingLayerId = "melbourne-boundary-casing" as const;
export const melbourneOutlineLayerId = "melbourne-boundary-outline" as const;

/** The municipality's pale navy tint over the land tone. */
export const melbourneFillLayer: LayerSpecification = {
	id: melbourneFillLayerId,
	type: "fill",
	source: lgasSourceId,
	filter: melbourneFilter,
	paint: { "fill-color": theme.melbourneBoundaryFill },
};

/** The boundary's light casing (a white halo each side): keeps the
 * municipal edge legible where it crosses water, parks or busy detail,
 * the same treatment the picked council's outline gets. */
export const melbourneCasingLayer = (phone: boolean): LayerSpecification => ({
	id: melbourneCasingLayerId,
	type: "line",
	source: lgasSourceId,
	filter: melbourneFilter,
	layout: { "line-join": "round", "line-cap": "round" },
	paint: {
		"line-color": theme.selectionCasing,
		"line-width": phone ? 4.5 : 5.5,
	},
});

/** The municipality's boundary: the council navy, one step quieter than
 * the picked council's blue so an active selection always reads first. */
export const melbourneOutlineLayer = (phone: boolean): LayerSpecification => ({
	id: melbourneOutlineLayerId,
	type: "line",
	source: lgasSourceId,
	filter: melbourneFilter,
	layout: { "line-join": "round", "line-cap": "round" },
	paint: {
		"line-color": theme.melbourneBoundary,
		"line-width": phone ? 2.5 : 3,
	},
});

/* ---- Greater Melbourne (the greaterMelbourne switch) ---- */

export const metroEmphasisFillLayerId = "metro-emphasis-fill" as const;
export const metroEmphasisOutlineLayerId = "metro-emphasis-outline" as const;

/** The metropolitan tint: the whole 31-council area washed pale teal, so
 * the extent reads at a glance wherever the surroundings dissolve to
 * white. Sits above the locality fills, below the scenery (water and
 * parks stay their own colours). */
export const metroEmphasisFillLayer: LayerSpecification = {
	id: metroEmphasisFillLayerId,
	type: "fill",
	source: metroSourceId,
	paint: { "fill-color": theme.metroEmphasisFill },
};

/** The emphasised perimeter: the same teal as the always-drawn
 * metropolitan perimeter, heavier while the overlay is on. No casing —
 * the amendment allows one shadow and the base perimeter already sits
 * under it. */
export const metroEmphasisOutlineLayer: LayerSpecification = {
	id: metroEmphasisOutlineLayerId,
	type: "line",
	source: metroSourceId,
	layout: { "line-join": "round", "line-cap": "round" },
	paint: {
		"line-color": theme.perimeter,
		"line-width": ["interpolate", ["linear"], ["zoom"], 7, 3, 10, 3.5, 13, 4],
	},
};
