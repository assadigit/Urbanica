import {
	IconArrowLeft,
	IconBus,
	IconChecklist,
	IconChevronDown,
	IconCoffee,
	IconCurrencyDollar,
	IconHome,
	IconSearch,
	IconStar,
	IconX,
	type TablerIcon,
} from "@tabler/icons-react";

/**
 * Semantic icon name → Tabler outline component (docs/ICON-SYSTEM-SPEC.md §3).
 *
 * This is the only module that imports @tabler/icons-react. Imports are static
 * and named, so the bundler ships exactly this set (guard.test.ts enforces it).
 * The six suburb-tile keys are the tile ids of src/core/contracts.ts, so a Tile
 * can take `icon={tile}` and the compiler checks that every tile has a glyph.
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
} satisfies Record<string, TablerIcon>;

/** Every icon the interface may render. Register a name here before using it. */
export type IconName = keyof typeof registry;
