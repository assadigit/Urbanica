/**
 * Affordable-shopping layers (orchestrator/CONTRACTS-DETAIL.md §2, §4, §7,
 * §9): the stores of `public/data/shopping.json` as one GeoJSON source,
 * drawn as a class dot with the place's name — and, for chains, the
 * chain's own logo from the `shopping` sprite (owner decision, 29
 * December 2026: never a text label "affordable", always the brand logo
 * at its real locations, only while the shopping overlay is on).
 *
 * Classes and thresholds (contract §2):
 *
 *   owner-named   Costco, Panda Mart, the pinned markets   dot 14.6  label 15.0
 *   market        every marketplace point of interest      dot 14.6  label 15.0
 *   fruit & veg   greengrocers and farm shops             dot 15.0  label 15.6
 *   discount      Aldi, Kmart, Big W, Target, …           dot 15.0  label 15.6
 *   supermarket   Woolworths, Coles, IGA, independents    dot 15.6  label 15.6
 *   op shop       second-hand and charity shops           dot 15.6  label 15.6
 *
 * The class is derived here from the store's `category` and `chain`
 * (shopping.json carries no class of its own). The owner-named set is the
 * contract's named chains plus the pinned markets; the pinned flag is not
 * in the published shopping.json yet, so the market names are listed here
 * (REQUEST in docs/progress/B-MAP-LAYERS.md: expose `pinned` per store).
 *
 * Sprite: chains draw `shopping:<chain-slug>` (sprite id `shopping`, icon
 * name = chain slug — lower-cased chain name, non-alphanumerics →
 * hyphens). A chain whose logo file is absent from the sprite falls back
 * to the class dot: the dot layer draws under every store, so the logo
 * covers it where one exists and the dot shows through where one does
 * not. The sprite reaches the style only when the shopping data does
 * (src/map/style.ts), so the opening view loads neither.
 */
import type { FeatureCollection } from "geojson";
import type {
	ExpressionSpecification,
	FilterSpecification,
	LayerSpecification,
	SourceSpecification,
} from "maplibre-gl";
import type { ShoppingIndex } from "../../core/contracts";
import { DATA } from "../../core/contracts";
import { DETAIL_FONT_STACK } from "../detail";
import { theme } from "../../map/theme";

/** Source id (contract §4). */
export const shoppingSourceId = "shopping" as const;

/** The sprite id the icon names are namespaced under (style.ts declares it). */
export const SHOPPING_SPRITE_ID = "shopping" as const;

/** The sprite base URL (src/core/contracts.ts DATA.shoppingSprite). */
export const shoppingSprite = DATA.shoppingSprite;

/** One GeoJSON source; the data arrived already validated. */
export const shoppingSource = (
	data: FeatureCollection,
): SourceSpecification => ({ type: "geojson", data });

/** The contract's shopping classes, in draw-priority order. */
export type ShoppingClass =
	| "owner"
	| "market"
	| "fruitVeg"
	| "discount"
	| "supermarket"
	| "opShop";

/**
 * The owner-named chains (contract §2). Everything else named falls to
 * its category's class.
 */
export const OWNER_NAMED_CHAINS = ["Costco", "Panda Mart"] as const;

/**
 * The pinned markets by name (contract §2: Footscray Market, Prahran
 * Market, "any the owner adds" — config/city.json → shopping.pinned,
 * which the published shopping.json does not yet surface per store).
 */
export const PINNED_MARKET_NAMES = [
	"Footscray Market",
	"Prahran Market",
] as const;

/** The discount chains of contract §2 (Savers is a chain, not an op shop). */
const DISCOUNT_CHAINS = [
	"Aldi",
	"Kmart",
	"Big W",
	"Target",
	"The Reject Shop",
	"Daiso",
	"Savers",
	"Chemist Warehouse",
] as const;

/** The categories of each remaining class (config/city.json → shopping). */
const MARKET_CATEGORIES = ["market"] as const;
const FRUIT_VEG_CATEGORIES = ["fruit and vegetable shop"] as const;
const SUPERMARKET_CATEGORIES = [
	"major supermarket",
	"discount supermarket",
	"other supermarket",
	"other supermarket chain",
	"ethnic supermarket",
	"wholesale club",
] as const;
const OP_SHOP_CATEGORIES = ["op shop / second-hand"] as const;

/** chain slug: lower-cased chain name, non-alphanumerics → hyphens. */
export const chainSlug = (chain: string): string =>
	chain
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

/**
 * The contract class of one store (§2). Chains listed by name first —
 * Aldi is a discount chain at 15.0 although its category says
 * supermarket, Savers a discount chain although its category says op
 * shop — then the category.
 */
export const shoppingClass = (store: {
	category: string;
	chain: string | null;
	name: string;
}): ShoppingClass => {
	if ((OWNER_NAMED_CHAINS as readonly string[]).includes(store.chain ?? ""))
		return "owner";
	if ((PINNED_MARKET_NAMES as readonly string[]).includes(store.name))
		return "owner";
	if ((DISCOUNT_CHAINS as readonly string[]).includes(store.chain ?? ""))
		return "discount";
	if ((MARKET_CATEGORIES as readonly string[]).includes(store.category))
		return "market";
	if ((FRUIT_VEG_CATEGORIES as readonly string[]).includes(store.category))
		return "fruitVeg";
	if ((OP_SHOP_CATEGORIES as readonly string[]).includes(store.category))
		return "opShop";
	return "supermarket";
};

/** Dot and label zoom per class (contract §2/§5). */
export const SHOPPING_ZOOMS: Record<ShoppingClass, { dot: number; label: number }> = {
	owner: { dot: 14.6, label: 15 },
	market: { dot: 14.6, label: 15 },
	fruitVeg: { dot: 15, label: 15.6 },
	discount: { dot: 15, label: 15.6 },
	supermarket: { dot: 15.6, label: 15.6 },
	opShop: { dot: 15.6, label: 15.6 },
};

/** The first zoom any shopping pin draws at (the loader's threshold). */
export const SHOPPING_LOAD_ZOOM = Math.min(
	...Object.values(SHOPPING_ZOOMS).map((zooms) => zooms.dot),
);

/** The GeoJSON the source carries: one point per store, class and slug on board. */
export const toShoppingCollection = (
	index: ShoppingIndex,
): FeatureCollection => ({
	type: "FeatureCollection",
	features: index.stores.map((store) => {
		const cls = shoppingClass(store);
		return {
			type: "Feature",
			properties: {
				name: store.name,
				chain: store.chain,
				class: cls,
				// the sprite icon name, present only for chains (independents
				// draw the class dot; a chain whose logo is missing from the
				// sprite falls back to the dot — see the module header)
				...(store.chain ? { logo: chainSlug(store.chain) } : {}),
			},
			geometry: { type: "Point", coordinates: [store.lng, store.lat] },
		};
	}),
});

/* ------------------------------------------------------------------ *
 * The two layers (contract §4 ids, bottom-up): the class dot under    *
 * every store, then the name — with the chain's logo where the sprite *
 * holds one. Per-class zoom thresholds live in the filters (a minzoom *
 * cannot be per-feature).                                            *
 * ------------------------------------------------------------------ */

/** True when the class may draw at the current zoom (a zoom-expression). */
const fromZoom = (classes: ShoppingClass[], zoom: number) =>
	[
		"all",
		[">=", ["zoom"], zoom],
		["match", ["get", "class"], classes, true, false],
	] as unknown as FilterSpecification;

/** The dot layer's filter: owner/market from 14.6, fruitVeg/discount 15, the rest 15.6. */
export const shoppingDotFilter = [
	"any",
	fromZoom(["owner", "market"], SHOPPING_ZOOMS.owner.dot),
	fromZoom(["fruitVeg", "discount"], SHOPPING_ZOOMS.fruitVeg.dot),
	fromZoom(["supermarket", "opShop"], SHOPPING_ZOOMS.supermarket.dot),
] as unknown as FilterSpecification;

/** The label layer's filter: owner/market from 15.0, everything else 15.6. */
export const shoppingLabelFilter = [
	"any",
	fromZoom(["owner", "market"], SHOPPING_ZOOMS.owner.label),
	fromZoom(
		["fruitVeg", "discount", "supermarket", "opShop"],
		SHOPPING_ZOOMS.fruitVeg.label,
	),
] as unknown as FilterSpecification;

/** Owner-named places: the 4 px purple dot with the white ring (§7). */
const dotColour = [
	"match",
	["get", "class"],
	"owner",
	theme.detailShoppingOwner,
	theme.detailShoppingOther,
] as unknown as ExpressionSpecification;

const dotRadius = [
	"match",
	["get", "class"],
	"owner",
	2,
	1.5,
] as unknown as ExpressionSpecification;

const dotRing = [
	"match",
	["get", "class"],
	"owner",
	1,
	0,
] as unknown as ExpressionSpecification;

/** `shopping:<slug>` where a chain logo exists, no icon otherwise. */
const logoImage = [
	"case",
	["has", "logo"],
	["image", ["concat", `${SHOPPING_SPRITE_ID}:`, ["get", "logo"]]],
	"",
] as unknown as ExpressionSpecification;

export const shoppingDotLayer: LayerSpecification = {
	id: "detail-shopping-dot",
	type: "circle",
	source: shoppingSourceId,
	filter: shoppingDotFilter,
	minzoom: SHOPPING_ZOOMS.owner.dot,
	paint: {
		"circle-color": dotColour,
		"circle-radius": dotRadius,
		"circle-stroke-color": "#ffffff",
		"circle-stroke-width": dotRing,
	},
};

export const shoppingLabelLayer: LayerSpecification = {
	id: "detail-shopping-label",
	type: "symbol",
	source: shoppingSourceId,
	filter: shoppingLabelFilter,
	minzoom: SHOPPING_ZOOMS.owner.label,
	layout: {
		"text-field": ["get", "name"],
		"text-font": [...DETAIL_FONT_STACK],
		"text-size": 11,
		"text-anchor": "top",
		"text-offset": [0, 1.1],
		// the chain logo IS the pin: keep it when the name collides away
		"text-optional": true,
		"icon-image": logoImage,
		"icon-size": 0.7,
	},
	paint: {
		"text-color": theme.detailShoppingLabel,
		"text-halo-color": "#ffffff",
		"text-halo-width": 1.5,
	},
};

/** Both layers, bottom-up (contract §4: dot, then label). */
export const shoppingLayers: LayerSpecification[] = [
	shoppingDotLayer,
	shoppingLabelLayer,
];
