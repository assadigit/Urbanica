/**
 * The shopping source and layers (orchestrator/CONTRACTS-DETAIL.md §2, §9)
 * against the fixture's shopping index and stub sprite: the §2 class of
 * every kind of store the index carries, the sprite key rule ("Big W" →
 * `big-w`), the owner decision's logo-versus-dot split, and the layer ids.
 */
// @ts-expect-error — no type definitions for "node:fs" in this project (theme.test.ts does the same)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ShoppingIndex } from "../../core/contracts";
import { theme } from "../../map/theme";
import {
	DISCOUNT_CHAINS,
	OWNER_NAMED_CHAINS,
	PINNED_MARKETS,
	SHOPPING_ZOOMS,
	chainSpriteKey,
	shoppingClassOf,
	shoppingLayers,
	shoppingSourceId,
	spriteKeyOf,
	toShoppingFeatures,
	type ShoppingStore,
} from "./index";

const index = JSON.parse(
	readFileSync("tests/fixtures/detail-tiles/shopping.json", "utf8"),
) as ShoppingIndex;
const spriteIcons = new Set(
	Object.keys(
		JSON.parse(
			readFileSync("tests/fixtures/detail-tiles/sprites/shopping.json", "utf8"),
		) as Record<string, unknown>,
	),
);
const byName = (name: string): ShoppingStore =>
	index.stores.find((store) => store.name === name) as ShoppingStore;

describe("the §2 classes over the fixture index", () => {
	it("owner-named: Costco and Panda Mart", () => {
		expect(shoppingClassOf(byName("Costco"))).toBe("owner");
		expect(shoppingClassOf(byName("Panda Mart"))).toBe("owner");
		for (const chain of OWNER_NAMED_CHAINS)
			expect(shoppingClassOf({ ...byName("Costco"), chain })).toBe("owner");
	});
	it("markets: the pinned ones and every marketplace", () => {
		expect(shoppingClassOf(byName("Footscray Market"))).toBe("market");
		expect(shoppingClassOf(byName("Prahran Market"))).toBe("market");
		for (const name of PINNED_MARKETS)
			expect(
				shoppingClassOf({
					...byName("Footscray Market"),
					name,
					chain: null,
				}),
			).toBe("market");
	});
	it("fruit and vegetable shops by category", () => {
		const greengrocer = index.stores.find(
			(store) => store.category === "fruit and vegetable shop",
		) as ShoppingStore;
		expect(shoppingClassOf(greengrocer)).toBe("fruitveg");
	});
	it("discount chains by chain name and by category", () => {
		for (const chain of DISCOUNT_CHAINS)
			expect(
				shoppingClassOf({
					...byName("Kmart"),
					chain,
					category: "discount department store",
				}),
			).toBe("discount");
		const aldi = index.stores.find((s) => s.chain === "Aldi") as ShoppingStore;
		expect(shoppingClassOf(aldi)).toBe("discount");
	});
	it("supermarkets and op shops", () => {
		expect(shoppingClassOf(byName("Woolworths"))).toBe("supermarket");
		const independent = index.stores.find(
			(store) => store.chain === null && store.kind === "supermarket",
		) as ShoppingStore;
		expect(shoppingClassOf(independent)).toBe("supermarket");
		const opshop = index.stores.find(
			(store) => store.category === "op shop / second-hand",
		) as ShoppingStore;
		expect(shoppingClassOf(opshop)).toBe("opshop");
	});
	it("the thresholds of the classes are §2's", () => {
		expect(SHOPPING_ZOOMS.owner).toEqual({ dot: 14.6, label: 15 });
		expect(SHOPPING_ZOOMS.market).toEqual({ dot: 14.6, label: 15 });
		expect(SHOPPING_ZOOMS.fruitveg).toEqual({ dot: 15, label: 15.6 });
		expect(SHOPPING_ZOOMS.discount).toEqual({ dot: 15, label: 15.6 });
		expect(SHOPPING_ZOOMS.supermarket).toEqual({ dot: 15.6, label: 15.6 });
		expect(SHOPPING_ZOOMS.opshop).toEqual({ dot: 15.6, label: 15.6 });
	});
});

describe("brand logos (the owner decision, CONTRACTS-DETAIL §9)", () => {
	it("keys a chain by its slug", () => {
		expect(chainSpriteKey("Big W")).toBe("big-w");
		expect(chainSpriteKey("Chemist Warehouse")).toBe("chemist-warehouse");
		expect(chainSpriteKey("The Reject Shop")).toBe("the-reject-shop");
		expect(chainSpriteKey("Panda Mart")).toBe("panda-mart");
	});
	it("the fixture sprite holds the keys of every chain with a logo", () => {
		for (const key of ["costco", "panda-mart", "kmart", "woolworths", "iga"])
			expect(spriteIcons.has(key)).toBe(true);
	});
	it("a store's key exists only when the sprite holds it", () => {
		expect(spriteKeyOf(byName("Kmart"), spriteIcons)).toBe("kmart");
		// Vinnies has no logo file in the stub sprite: the class dot
		const vinnies = index.stores.find(
			(store) => store.chain === "Vinnies (St Vincent de Paul)",
		) as ShoppingStore;
		expect(spriteKeyOf(vinnies, spriteIcons)).toBeNull();
		expect(spriteKeyOf(byName("Footscray Market"), spriteIcons)).toBeNull();
	});
	it("features carry sprite only for chains the sprite can draw", () => {
		const features = toShoppingFeatures(index, spriteIcons);
		const withSprite = features.filter((f) => f.properties.sprite);
		const without = features.filter((f) => !f.properties.sprite);
		expect(withSprite.length).toBeGreaterThan(20);
		expect(without.length).toBeGreaterThan(20);
		for (const feature of withSprite)
			expect(spriteIcons.has(feature.properties.sprite as string)).toBe(true);
	});
});

describe("the layers (§4's ids plus the logo layer)", () => {
	it("dot, logo (with a sprite) and label, in that order", () => {
		const data = {
			features: toShoppingFeatures(index, spriteIcons),
			spriteUrl: "https://example.invalid/sprites/shopping",
		};
		expect(shoppingLayers(data).map((layer) => layer.id)).toEqual([
			"detail-shopping-dot",
			"detail-shopping-logo",
			"detail-shopping-label",
		]);
	});
	it("no logo layer without a sprite", () => {
		const data = {
			features: toShoppingFeatures(index, new Set()),
			spriteUrl: null,
		};
		expect(shoppingLayers(data).map((layer) => layer.id)).not.toContain(
			"detail-shopping-logo",
		);
	});
	it("the dot layer never labels anything affordable, and owner dots differ", () => {
		const data = {
			features: toShoppingFeatures(index, spriteIcons),
			spriteUrl: null,
		};
		const dot = shoppingLayers(data).find(
			(l) => l.id === "detail-shopping-dot",
		) as unknown as { source: string; paint: Record<string, unknown> };
		expect(dot.source).toBe(shoppingSourceId);
		const colour = dot.paint["circle-color"] as unknown[];
		// a case expression: [case, test, owner colour, other colour]
		expect(colour).toContain(theme.detail.shoppingDot);
		expect(colour).toContain(theme.detail.shoppingDotOther);
	});
});
