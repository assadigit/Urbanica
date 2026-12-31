import {
	IconApple,
	IconArrowLeft,
	IconBarbell,
	IconBasket,
	IconBike,
	IconBuilding,
	IconBuildingBank,
	IconBuildingArch,
	IconBuildingCommunity,
	IconBuildingHospital,
	IconBuildingMonument,
	IconBuildingStadium,
	IconBuildingStore,
	IconBurger,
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
	IconPrinter,
	IconRipple,
	IconRoad,
	IconRoute,
	IconSchool,
	IconSearch,
	IconShoppingBag,
	IconShoppingCart,
	IconStar,
	IconStethoscope,
	IconTags,
	IconTent,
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
 * The map-detail round (Round 3) appends the overlay layer control's group
 * icons (orchestrator/CONTRACTS-DETAIL.md §9). The Bus routes sub-row reuses
 * `transport` (the bus glyph) rather than carrying its own key: one glyph,
 * two meanings — the Transport tile and the Bus routes row.
 *
 * The `kind*` keys name the search index's data-contract kinds (one glyph per
 * kind — the search rows and the focus card take `name={kindIconName(kind)}`,
 * src/features/searchIndex.ts), `placeFallback` covers unknown kinds and
 * `suburb` marks a suburb row. They follow the kind mapping the owner fixed:
 * transport (train/bus/car), shopping (cart/tags/basket/bag/pill/apple) and
 * the landmark/park/water families.
 *
 * Substitutions recorded against the pinned @tabler/icons-react 3.63.0
 * (docs/ICON-SYSTEM-SPEC.md §4: use the closest accurate Tabler glyph, never
 * invent one):
 * - "taxi" → IconCar / "kindTaxiRank" → IconCar — the pinned package ships no
 *   taxi glyph (verified: no export matching /taxi|cab/i); a car is the
 *   closest accurate glyph for a taxi rank, and the row's yellow-dot swatch
 *   carries the map symbol.
 * - "parks" (contract §9) → IconTrees — the icon spec's own direction for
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
	/* the Round 4 REQUEST-1 port's two overlay group glyphs: a building for
	   the everyday services (the community-building glyph already in the
	   bundle — zero new bytes), a tent for the free facilities (the parks'
	   own outdoors register) */
	services: IconBuildingCommunity,
	facilities: IconTent,
	/* ---- search index kinds (the search-everything round) ---- */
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
	/* the Round 4 kinds (REQUEST 2): newcomer retail, everyday services and
	   the curated government centres; community centre and aquatic centre
	   reuse the community-building and pool glyphs already in the bundle */
	kindCheapEats: IconBurger,
	kindMiddleEasternGrocer: IconBasket,
	kindIranianGrocer: IconBasket,
	kindPrinting: IconPrinter,
	kindBicycleShop: IconBike,
	kindMedicalCentre: IconStethoscope,
	kindBank: IconBuildingBank,
	kindCommunityCentre: IconBuildingCommunity,
	kindBudgetGym: IconBarbell,
	kindAquaticCentre: IconPool,
	kindGovernmentService: IconBuilding,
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
