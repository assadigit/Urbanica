/**
 * Affordable shopping (orchestrator/CONTRACTS-DETAIL.md §2, §9): the
 * shopping index (`public/data/shopping.json`, written by the tile build)
 * becomes the `shopping` GeoJSON source — points with a class, so each
 * §2 class carries its own dot and label thresholds.
 *
 * Chains with a brand logo draw it (symbol layer `detail-shopping-logo`,
 * icon from the `shopping` sprite); chains without one, and independents,
 * draw the class dot (`detail-shopping-dot`). A chain's logo exists when
 * the sprite's own JSON holds its icon key (the sprite is probed once,
 * src/map/data.ts `loadShoppingSprite`); the owner decision of 29 December
 * 2026: logos only while the shopping overlay is on, never a text label
 * "affordable".
 *
 * Classes (§2, thresholds starting values): owner-named (Costco, Panda
 * Mart) and markets dot 14.6 / label 15.0; fruit-and-vegetable and discount
 * chains dot 15.0 / label 15.6; supermarkets and op shops 15.6 / 15.6.
 */
import type { Feature, FeatureCollection, Point } from "geojson";
import type {
	CircleLayerSpecification,
	FilterSpecification,
	LayerSpecification,
	SourceSpecification,
	SymbolLayerSpecification,
} from "maplibre-gl";
import type { ShoppingIndex } from "../../core/contracts";

/** one store of the index (the inferred type of the shoppingStore schema) */
export type ShoppingStore = ShoppingIndex["stores"][number];
import type { ShoppingData } from "../../map/data";
import { FONT_STACK, zoomInterp } from "../../map/expressions";
import { theme } from "../../map/theme";

export const shoppingSourceId = "shopping" as const;

/* ---- §2 classes ---------------------------------------------------------- */

export const SHOPPING_CLASSES = [
	"owner",
	"market",
	"fruitveg",
	"discount",
	"supermarket",
	"opshop",
] as const;
export type ShoppingClass = (typeof SHOPPING_CLASSES)[number];

/** Dot and label thresholds per class (§2). */
export const SHOPPING_ZOOMS: Record<
	ShoppingClass,
	{ dot: number; label: number }
> = {
	owner: { dot: 14.6, label: 15.0 },
	market: { dot: 14.6, label: 15.0 },
	fruitveg: { dot: 15.0, label: 15.6 },
	discount: { dot: 15.0, label: 15.6 },
	supermarket: { dot: 15.6, label: 15.6 },
	opshop: { dot: 15.6, label: 15.6 },
};

/** The owner-named places (§2 row "Owner-named place"). */
export const OWNER_NAMED_CHAINS = ["Costco", "Panda Mart"] as const;
/** The pinned markets the build guarantees (§2). */
export const PINNED_MARKETS = [
	"Footscray Market",
	"Prahran Market",
] as const;
/** The discount chains of §2 (by chain name; Aldi included via category). */
export const DISCOUNT_CHAINS = [
	"Aldi",
	"Kmart",
	"Big W",
	"Target",
	"The Reject Shop",
	"Daiso",
	"Savers",
	"Chemist Warehouse",
] as const;

/**
 * The §2 class of a store: chain first (owner-named, discount), then the
 * category the build wrote (market, fruit and vegetable, op shop), default
 * supermarket. Category keywords are matched loosely because the category
 * strings are Agent A's build knobs (`config/city.json` → `shopping`).
 */
export const shoppingClassOf = (store: ShoppingStore): ShoppingClass => {
	const chain = store.chain ?? "";
	if ((OWNER_NAMED_CHAINS as readonly string[]).includes(chain))
		return "owner";
	if ((PINNED_MARKETS as readonly string[]).includes(store.name))
		return "market";
	const category = store.category.toLowerCase().trim();
	// a standalone "market" (the fixture category) — not "supermarket",
	// whose name contains "market" as a substring
	if (/^markets?$/.test(category)) return "market";
	if ((DISCOUNT_CHAINS as readonly string[]).includes(chain))
		return "discount";
	if (category.includes("discount")) return "discount";
	if (category.includes("fruit and vegetable")) return "fruitveg";
	if (category.includes("greengrocer")) return "fruitveg";
	if (category.includes("op shop") || category.includes("second-hand"))
		return "opshop";
	return "supermarket";
};

/**
 * The sprite icon key of a chain: the chain's name lower-cased with every
 * run of non-alphanumerics folded to a hyphen — the rule the fixture sprite
 * is keyed by ("Big W" → `big-w`, "Chemist Warehouse" →
 * `chemist-warehouse`).
 */
export const chainSpriteKey = (chain: string): string =>
	chain
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

/** Which stores draw a brand logo: the chain's key exists in the sprite. */
export const spriteKeyOf = (
	store: ShoppingStore,
	spriteIcons: ReadonlySet<string>,
): string | null => {
	if (!store.chain) return null;
	const key = chainSpriteKey(store.chain);
	return spriteIcons.has(key) ? key : null;
};

/* ---- the source and its layers ------------------------------------------ */

/**
 * The index as a FeatureCollection of Points carrying everything the
 * layers filter on: the class, the sprite key (only when the sprite holds
 * the chain's icon, so `["has", "sprite"]` is a clean test), the name.
 */
export type ShoppingFeatureProps = {
	name: string;
	shopClass: ShoppingClass;
	chain?: string;
	sprite?: string;
};

export const toShoppingFeatures = (
	index: ShoppingIndex,
	spriteIcons: ReadonlySet<string>,
): Feature<Point, ShoppingFeatureProps>[] =>
	index.stores.map((store) => {
		const sprite = spriteKeyOf(store, spriteIcons);
		const properties: ShoppingFeatureProps = {
			name: store.name,
			shopClass: shoppingClassOf(store),
			...(store.chain ? { chain: store.chain } : {}),
			...(sprite ? { sprite } : {}),
		};
		return {
			type: "Feature",
			properties,
			geometry: { type: "Point", coordinates: [store.lng, store.lat] },
		};
	});

export const shoppingSource = (
	data: ShoppingData,
): SourceSpecification => ({
	type: "geojson",
	data: {
		type: "FeatureCollection",
		features: data.features,
	} as FeatureCollection,
});

const byClass = (...classes: ShoppingClass[]): FilterSpecification => [
	"match",
	["get", "shopClass"],
	classes,
	true,
	false,
];

/** The earliest class threshold on the layer: owner/market at 14.6. */
export const SHOPPING_DOT_MIN_ZOOM = Math.min(
	...SHOPPING_CLASSES.map((c) => SHOPPING_ZOOMS[c].dot),
);
export const SHOPPING_LABEL_MIN_ZOOM = Math.min(
	...SHOPPING_CLASSES.map((c) => SHOPPING_ZOOMS[c].label),
);

/**
 * Dot opacity steps the class thresholds (§2's dot column). One layer, one
 * minzoom (the earliest class), the classes switching on in steps.
 */
const dotOpacity: unknown = [
	"step",
	["zoom"],
	0,
	SHOPPING_ZOOMS.owner.dot,
	["case", ["match", ["get", "shopClass"], ["owner", "market"], true, false], 1, 0],
	SHOPPING_ZOOMS.fruitveg.dot,
	["case", ["match", ["get", "shopClass"], ["fruitveg", "discount"], true, false], 1, 0],
	SHOPPING_ZOOMS.supermarket.dot,
	1,
];
/**
 * Label opacity steps the class thresholds (§2's label column). The three
 * later classes share 15.6, so they are one stop (a step's stops must be
 * strictly ascending).
 */
const labelOpacity: unknown = [
	"step",
	["zoom"],
	0,
	SHOPPING_ZOOMS.owner.label,
	["case", ["match", ["get", "shopClass"], ["owner", "market"], true, false], 1, 0],
	SHOPPING_ZOOMS.fruitveg.label,
	1,
];

/**
 * The shopping layers (§4's ids, plus `detail-shopping-logo` for the brand
 * logos §9 requires — REQUEST to add the id to the contract's list).
 * Owner-named places draw the 4 px purple dot with a white ring; every
 * other class the 3 px dot; chains with a logo draw the logo instead.
 */
export const shoppingLayers = (
	data: ShoppingData,
): LayerSpecification[] => [
	{
		id: "detail-shopping-dot",
		type: "circle",
		source: shoppingSourceId,
		filter: ["!", ["has", "sprite"]],
		minzoom: SHOPPING_DOT_MIN_ZOOM,
		paint: {
			"circle-color": [
				"case",
				byClass("owner", "market"),
				theme.detail.shoppingDot,
				theme.detail.shoppingDotOther,
			] as unknown as string,
			"circle-radius": zoomInterp(14.6, 3, 15.6, 4),
			"circle-stroke-color": theme.stationDotCasing,
			"circle-stroke-width": [
				"case",
				byClass("owner", "market"),
				1.25,
				0.5,
			] as unknown as number,
			"circle-opacity": dotOpacity as never,
		},
	} satisfies CircleLayerSpecification,
	...(data.spriteUrl
		? [
				{
					id: "detail-shopping-logo",
					type: "symbol",
					source: shoppingSourceId,
					filter: ["has", "sprite"],
					minzoom: SHOPPING_DOT_MIN_ZOOM,
					layout: {
						"icon-image": ["get", "sprite"] as never,
						"icon-size": zoomInterp(14.6, 0.75, 15.6, 0.9),
						"icon-allow-overlap": false,
					},
					paint: { "icon-opacity": dotOpacity as never },
				} satisfies SymbolLayerSpecification,
			]
		: []),
	{
		id: "detail-shopping-label",
		type: "symbol",
		source: shoppingSourceId,
		filter: ["has", "name"],
		minzoom: SHOPPING_LABEL_MIN_ZOOM,
		layout: {
			"text-field": ["get", "name"] as never,
			"text-font": [...FONT_STACK],
			"text-size": 11,
			"text-anchor": "top",
			"text-offset": [0, 0.7],
		},
		paint: {
			"text-color": theme.detail.shoppingLabel,
			"text-halo-color": theme.stationDotCasing,
			"text-halo-width": 1.25,
			"text-opacity": labelOpacity as never,
		},
	} satisfies SymbolLayerSpecification,
];

/** Every shopping layer id, bottom → top. */
export const shoppingLayerIds = [
	"detail-shopping-dot",
	"detail-shopping-logo",
	"detail-shopping-label",
] as const;
