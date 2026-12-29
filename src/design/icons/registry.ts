import {
	IconArrowLeft,
	IconBus,
	IconCar,
	IconChecklist,
	IconChevronDown,
	IconCoffee,
	IconCurrencyDollar,
	IconHome,
	IconRoad,
	IconSearch,
	IconShoppingBag,
	IconStar,
	IconTrain,
	IconTrees,
	IconX,
	type TablerIcon,
} from "@tabler/icons-react";

/**
 * Semantic icon name → Tabler outline component (docs/ICON-SYSTEM-SPEC.md §3).
 *
 * This is the only module that imports @tabler/icons-react. Imports are static
 * and named, so the bundler ships exactly this set. The six suburb-tile keys
 * are the tile ids of src/core/contracts.ts, so a Tile can take `icon={tile}`
 * and the compiler checks that every tile has a glyph.
 *
 * The map-detail round (Round 3) appends the overlay layer control's group
 * icons (orchestrator/CONTRACTS-DETAIL.md §9). The first ten entries are
 * byte-identical to the `agent/c-icon-system` branch's registry so the two
 * branches merge cleanly. The Bus routes sub-row reuses `transport` (the
 * bus glyph) rather than carrying its own key: one glyph, two meanings —
 * the Transport tile and the Bus routes row — which keeps the registry at
 * the icon system's size cap (registry.test.tsx).
 *
 * Substitutions recorded against the pinned @tabler/icons-react 3.63.0
 * (docs/ICON-SYSTEM-SPEC.md §4: use the closest accurate Tabler glyph, never
 * invent one):
 * - "taxi" → IconCar — the pinned package ships no taxi glyph (verified:
 *   no export matching /taxi|cab/i); a car is the closest accurate glyph for
 *   a taxi rank, and the row's yellow-dot swatch carries the map symbol.
 * - "tree" (contract §9) → IconTrees — the icon spec's own direction for
 *   "parks / green space".
 */
export const registry = {
	lifestyle: IconCoffee,
	affordability: IconCurrencyDollar,
	areaType: IconHome,
	transport: IconBus,
	knownFor: IconStar,
	essentials: IconChecklist,
	search: IconSearch,
	close: IconX,
	back: IconArrowLeft,
	chevronDown: IconChevronDown,
	/* ---- overlay layer control (map-detail round, CONTRACTS-DETAIL §9) ---- */
	roads: IconRoad,
	publicTransport: IconTrain,
	affordableShopping: IconShoppingBag,
	landmark: IconStar,
	parks: IconTrees,
	taxiRank: IconCar,
} satisfies Record<string, TablerIcon>;

/** Every icon the interface may render. Register a name here before using it. */
export type IconName = keyof typeof registry;
