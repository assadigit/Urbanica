import {
	IconApple,
	IconArrowLeft,
	IconBasket,
	IconBuildingArch,
	IconBuildingCommunity,
	IconBuildingHospital,
	IconBuildingMonument,
	IconBuildingStadium,
	IconBuildingStore,
	IconBus,
	IconCar,
	IconChecklist,
	IconChevronDown,
	IconCoffee,
	IconCurrencyDollar,
	IconDroplet,
	IconHome,
	IconLibrary,
	IconMapPin,
	IconMasksTheater,
	IconPaw,
	IconPhoto,
	IconPill,
	IconPool,
	IconRipple,
	IconRoad,
	IconRoute,
	IconSchool,
	IconSearch,
	IconShoppingBag,
	IconShoppingCart,
	IconStar,
	IconTags,
	IconTrain,
	IconTrees,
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
 *
 * The `kind*` keys name the search index's data-contract kinds (one glyph per
 * kind — the search rows and the focus card take `name={kindIconName(kind)}`,
 * src/features/searchIndex.ts), `placeFallback` covers unknown kinds and
 * `suburb` marks a suburb row. They follow the kind mapping the owner fixed:
 * transport (train/bus/car), shopping (cart/tags/basket/bag/pill/apple) and
 * the landmark/park/water families.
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
	kindFreeway: IconRoad,
	kindArterial: IconRoute,
	kindStreet: IconBuildingCommunity,
	kindStation: IconTrain,
	kindTramStop: IconTrain,
	kindTaxiRank: IconCar,
	kindBusStop: IconBus,
	kindSupermarket: IconShoppingCart,
	kindDiscountChain: IconTags,
	kindMarket: IconBasket,
	kindOpShop: IconShoppingBag,
	kindChemist: IconPill,
	kindFruitVeg: IconApple,
	kindHospital: IconBuildingHospital,
	kindLibrary: IconLibrary,
	kindStadium: IconBuildingStadium,
	kindMuseum: IconBuildingArch,
	kindZoo: IconPaw,
	kindMonument: IconBuildingMonument,
	kindAttraction: IconStar,
	kindUniversity: IconSchool,
	kindArtsCentre: IconMasksTheater,
	kindGallery: IconPhoto,
	kindPark: IconTrees,
	kindRiver: IconRipple,
	kindCanal: IconRipple,
	kindBasin: IconPool,
	kindWater: IconDroplet,
	placeFallback: IconBuildingStore,
	suburb: IconMapPin,
} satisfies Record<string, TablerIcon>;

/** Every icon the interface may render. Register a name here before using it. */
export type IconName = keyof typeof registry;
