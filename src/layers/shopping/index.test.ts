/**
 * Unit tests for the affordable-shopping layers (contract §2/§4/§7/§9):
 * the class derivation from shopping.json's category and chain, the
 * per-class zoom thresholds inside the filters, the chain-slug sprite
 * mechanism, and the two contract layer ids in their order.
 */
import { describe, expect, it } from "vitest";
import type { ShoppingIndex } from "../../core/contracts";
import { theme } from "../../map/theme";
import {
	OWNER_NAMED_CHAINS,
	SHOPPING_SPRITE_ID,
	SHOPPING_ZOOMS,
	chainSlug,
	shoppingClass,
	shoppingDotLayer,
	shoppingLabelLayer,
	shoppingLayers,
	shoppingSourceId,
	toShoppingCollection,
} from "./index";

/** A store of the fixture's shape. */
const store = (overrides: Partial<ShoppingIndex["stores"][number]> = {}) => ({
	category: "major supermarket",
	chain: "Woolworths",
	name: "Woolworths",
	kind: "supermarket",
	lng: 144.95,
	lat: -37.81,
	suburb: "MELBOURNE",
	...overrides,
});

const index = (stores: ShoppingIndex["stores"]): ShoppingIndex => ({
	generated: "2026-12-29T17:31:59.868Z",
	categories: ["major supermarket"],
	stores,
});

describe("shoppingClass (contract §2)", () => {
	it("the owner-named chains and the pinned stores are owner class", () => {
		for (const chain of OWNER_NAMED_CHAINS)
			expect(shoppingClass(store({ chain, name: chain, category: "wholesale club" }))).toBe("owner");
		/* the pinned flag (A's Session-4 data) marks the owner-pinned places;
		   a namesake market without the flag is an ordinary market */
		expect(shoppingClass(store({ chain: null, name: "Footscray Market", category: "market", pinned: true }))).toBe("owner");
		expect(shoppingClass(store({ chain: null, name: "Prahran Market", category: "market", pinned: true }))).toBe("owner");
		expect(shoppingClass(store({ chain: null, name: "Footscray Market", category: "market", pinned: false }))).toBe("market");
	});

	it("the discount chains are discount class whatever their category says", () => {
		// Aldi's category is a supermarket one, Savers' an op-shop one —
		// the contract's §2 name list decides (both 15.0, not 15.6)
		expect(shoppingClass(store({ chain: "Aldi", category: "discount supermarket" }))).toBe("discount");
		expect(shoppingClass(store({ chain: "Savers", category: "op shop / second-hand" }))).toBe("discount");
		expect(shoppingClass(store({ chain: "Chemist Warehouse", category: "discount pharmacy" }))).toBe("discount");
	});

	it("categories classify the rest", () => {
		expect(shoppingClass(store({ chain: null, category: "market" }))).toBe("market");
		expect(shoppingClass(store({ chain: null, category: "fruit and vegetable shop" }))).toBe("fruitVeg");
		expect(shoppingClass(store({ chain: null, category: "op shop / second-hand" }))).toBe("opShop");
		expect(shoppingClass(store({ chain: null, category: "ethnic supermarket" }))).toBe("supermarket");
		expect(shoppingClass(store({ chain: "IGA", category: "other supermarket chain" }))).toBe("supermarket");
	});

	it("the class thresholds are the contract's", () => {
		expect(SHOPPING_ZOOMS.owner).toEqual({ dot: 14.6, label: 15 });
		expect(SHOPPING_ZOOMS.market).toEqual({ dot: 14.6, label: 15 });
		expect(SHOPPING_ZOOMS.fruitVeg).toEqual({ dot: 15, label: 15.6 });
		expect(SHOPPING_ZOOMS.discount).toEqual({ dot: 15, label: 15.6 });
		expect(SHOPPING_ZOOMS.supermarket).toEqual({ dot: 15.6, label: 15.6 });
		expect(SHOPPING_ZOOMS.opShop).toEqual({ dot: 15.6, label: 15.6 });
	});
});

describe("chainSlug and the collection", () => {
	it("slugs are lower-cased chain names with hyphens", () => {
		expect(chainSlug("Chemist Warehouse")).toBe("chemist-warehouse");
		expect(chainSlug("The Reject Shop")).toBe("the-reject-shop");
		expect(chainSlug("Big W")).toBe("big-w");
		expect(chainSlug("Panda Mart")).toBe("panda-mart");
	});

	it("the collection carries class, chain and slug per point", () => {
		const collection = toShoppingCollection(
			index([
				store({ chain: "Costco", name: "Costco", category: "wholesale club" }),
				store({ chain: null, name: "Footscray Market", category: "market", pinned: true }),
				store({ chain: "Aldi", name: "Aldi", category: "discount supermarket" }),
			]),
		);
		expect(collection.features).toHaveLength(3);
		const [costco, market, aldi] = collection.features;
		expect(costco.properties).toMatchObject({ class: "owner", logo: "costco" });
		expect(market.properties).toMatchObject({ class: "owner" });
		expect(market.properties?.logo).toBeUndefined();
		expect(aldi.properties).toMatchObject({ class: "discount", logo: "aldi" });
		for (const feature of collection.features)
			expect(feature.geometry).toEqual({
				type: "Point",
				coordinates: [144.95, -37.81],
			});
	});
});

describe("the layers (contract §4/§7/§9)", () => {
	it("the two contract ids in order, both on the shopping source", () => {
		expect(shoppingLayers.map((l) => l.id)).toEqual([
			"detail-shopping-dot",
			"detail-shopping-label",
		]);
		for (const layer of shoppingLayers)
			expect(
				(layer as { source?: string }).source,
				layer.id,
			).toBe(shoppingSourceId);
	});

	it("the dot layer colours and sizes by class", () => {
		if (shoppingDotLayer.type !== "circle") throw new Error("not a circle");
		expect(shoppingDotLayer.source).toBe(shoppingSourceId);
		const colour = JSON.stringify(shoppingDotLayer.paint?.["circle-color"]);
		expect(colour).toContain(theme.detailShoppingOwner);
		expect(colour).toContain(theme.detailShoppingOther);
		// the white ring belongs to the owner-named dot only
		const ring = JSON.stringify(shoppingDotLayer.paint?.["circle-stroke-width"]);
		expect(ring).toContain('"owner"');
	});

	it("the dot filter opens each class at its own zoom", () => {
		const filter = JSON.stringify(
			(shoppingDotLayer as { filter?: unknown }).filter,
		);
		expect(shoppingDotLayer.minzoom).toBe(14.6);
		expect(filter).toContain('[">=",["zoom"],15]');
		expect(filter).toContain('[">=",["zoom"],15.6]');
		expect(filter).toContain('"owner"');
		expect(filter).toContain('"supermarket"');
	});

	it("the label layer carries the chain logo from the shopping sprite", () => {
		if (shoppingLabelLayer.type !== "symbol")
			throw new Error("not a symbol");
		expect(shoppingLabelLayer.minzoom).toBe(15);
		const icon = JSON.stringify(shoppingLabelLayer.layout?.["icon-image"]);
		// `shopping:<slug>` where a chain logo exists, no icon otherwise
		expect(icon).toContain(`${SHOPPING_SPRITE_ID}:`);
		expect(icon).toContain('"logo"');
		// the logo is the pin: it survives when the name collides away
		expect(shoppingLabelLayer.layout?.["text-optional"]).toBe(true);
		expect(shoppingLabelLayer.layout?.["text-size"]).toBe(11);
	});
});
