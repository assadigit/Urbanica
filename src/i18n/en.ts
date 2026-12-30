import type { TILES } from "../core/contracts";

/** English UI strings (SPEC: English strings live in src/i18n). */
export const en = {
	"app.name": "Urbanica",
	"a11y.skipToSearch": "Skip to search",
	"home.eyebrow": "Metropolitan Melbourne",
	"home.tagline": "A calm guide to metropolitan Melbourne.",
	"home.hint": "Search above, or tap a suburb on the map to preview it.",
	/* Coverage statement (spec §2.4–2.5): the 31-LGA grouping is
	   "Metropolitan Melbourne"; never "Greater Melbourne" (that is the ABS
	   GCCSA). "Suburb" is the visitor's word and stays in guide copy. */
	"home.count": "{count} suburbs across Metropolitan Melbourne",
	/* ---- Search everything (the search-index round): the combobox finds
	   suburbs (client-side) and every place of public/data/search-index.json
	   — shops, stops, streets, landmarks, parks and water. The type badges
	   name the data contract's kinds; wording matches legend.* where the
	   two overlap, and the keys of the multi-word kinds follow the file's
	   camelCase convention (the completeness gate's key pattern has no
	   underscore). ---- */
	"search.label": "Search the map",
	"search.placeholder": "Search the map…",
	"search.noResults": "No match for “{query}”",
	/* The list footer while the index is still loading (it is requested on
	   first focus, never at mount). */
	"search.loadingPlaces": "Finding shops, streets and landmarks…",
	/* {count} is the matches beyond the 30 shown. */
	"search.moreResults": "+{count} more results",
	"search.type.suburb": "Suburb",
	"search.type.freeway": "Freeway",
	"search.type.arterial": "Arterial road",
	"search.type.street": "Street",
	"search.type.station": "Railway station",
	"search.type.tramStop": "Tram stop",
	"search.type.taxiRank": "Taxi rank",
	"search.type.supermarket": "Supermarket",
	"search.type.discountChain": "Discount store",
	"search.type.market": "Market",
	"search.type.opShop": "Op shop",
	"search.type.chemist": "Chemist",
	"search.type.fruitVeg": "Fruit and vegetable shop",
	/* Round 4 — the newcomer retail kinds (CONTRACTS-DETAIL §2.2). */
	"search.type.cheapEats": "Cheap eats",
	"search.type.budgetSupermarket": "Budget supermarket",
	"search.type.discountChemist": "Discount chemist",
	"search.type.middleEastGrocer": "Middle Eastern grocer",
	"search.type.iranianGrocer": "Iranian grocer",
	"search.type.printing": "Printing and stationery",
	"search.type.bicycleShop": "Bicycle shop",
	/* Round 4 — the service kinds (CONTRACTS-DETAIL §2.2). The label says
	   "medical centre", never "bulk billing": the tiles cannot carry a
	   bulk-billing status, and a wrong promise is worse than none. */
	"search.type.medicalCentre": "Medical centre",
	"search.type.bank": "Bank",
	"search.type.communityCentre": "Community centre",
	"search.type.budgetGym": "Budget gym",
	"search.type.aquaticCentre": "Aquatic centre",
	"search.type.governmentService": "Government service centre",
	"search.type.hospital": "Hospital",
	"search.type.library": "Library",
	"search.type.stadium": "Stadium",
	"search.type.museum": "Museum",
	"search.type.zoo": "Zoo",
	"search.type.monument": "Monument",
	"search.type.attraction": "Attraction",
	"search.type.university": "University",
	"search.type.artsCentre": "Arts centre",
	"search.type.gallery": "Gallery",
	"search.type.park": "Park",
	"search.type.river": "River",
	"search.type.canal": "Canal",
	"search.type.basin": "Basin",
	"search.type.water": "Water",
	"preview.inner": "Inner Melbourne",
	"preview.close": "Clear the selected suburb",
	"preview.readMore": "Read the full guide",
	"map.zoomIn": "Zoom in",
	"map.zoomOut": "Zoom out",
	"map.loading": "Loading the map…",
	"map.loadError": "The map could not load. Check your connection and reload.",
	"sheet.expand": "Show suburb details",
	"sheet.collapse": "Hide suburb details",
	/* Empty state: no suburb is selected, so the sheet holds the guide's
	   own intro (hint + credits), not suburb details. */
	"sheet.expandEmpty": "About this guide",
	"sheet.collapseEmpty": "Hide this guide",
	/* Official rent figures (PLAN section 4.1): {rent} is the median
	   weekly rent in dollars; {year} is the moving year, e.g. "June 2026". */
	// biome-ignore lint/suspicious/noTemplateCurlyInString: not a template literal — t() replaces {rent}, the $ is the currency
	"rent.value": "Median rent ${rent} weekly",
	"rent.yearTo": "Year to {year}",
	/* Map detail everywhere (orchestrator/CONTRACTS-DETAIL.md §11): the
	   wording is fixed by the contract. The summary is the compact
	   attribution line (the map's attribution control, the phone sheet's
	   collapsed peek and the compact panel); the full list names every
	   source. */
	"credits.summary": "Vicmap (CC BY 4.0) · © OpenStreetMap contributors (ODbL) · GTFS: Department of Transport and Planning (CC BY 4.0)",
	/* {index} is the suburb's rent as a ratio to metro Melbourne (= 100). */
	"rent.index": "Rent index {index} (metro = 100)",
	/* Socio-economic profile (owner-approved Option A): ABS SEIFA 2021
	   IRSAD deciles shown as stars. Measured, neutral wording only —
	   never a class label. {stars} is decile/2, e.g. "4.5". */
	"seifa.label": "Socio-economic profile",
	"seifa.score": "{stars} / 5 · decile {decile}/10",
	"seifa.aria": "Socio-economic profile: {grade}, {stars} out of 5 stars, decile {decile} of 10",
	"seifa.grade.lowest": "Lower-income",
	"seifa.grade.lowerMiddle": "Lower-middle-income",
	"seifa.grade.middle": "Middle-income",
	"seifa.grade.upperMiddle": "Upper-middle-income",
	"seifa.grade.highest": "Upper-income",
	"seifa.band.lowest": "Lowest fifth nationally",
	"seifa.band.lowerMiddle": "Lower-middle fifth nationally",
	"seifa.band.middle": "Middle fifth nationally",
	"seifa.band.upperMiddle": "Upper-middle fifth nationally",
	"seifa.band.highest": "Highest fifth nationally",
	"seifa.notAvailable": "Not available",
	"seifa.infoLabel": "About the socio-economic profile",
	"seifa.howToRead":
		"Based on income, education, occupation and housing in the 2021 Census (ABS SEIFA IRSAD). The grade summarises that full profile — the “income” wording is shorthand, not income alone. It is relative to Australian suburbs and localities: decile 10 is the most advantaged tenth, decile 1 the least. It describes the area overall, not individual residents.",
	"seifa.sourceLine": "Source: ABS SEIFA 2021 (IRSAD), CC BY 4.0",
	"legend.group.seifa": "Socio-economic profile, 2021",
	"legend.seifa.highest": "Upper-income · deciles 9–10",
	"legend.seifa.upperMiddle": "Upper-middle-income · 7–8",
	"legend.seifa.middle": "Middle-income · 5–6",
	"legend.seifa.lowerMiddle": "Lower-middle-income · 3–4",
	"legend.seifa.lowest": "Lower-income · 1–2",
	"legend.seifa.missing": "No ABS score",
	"legend.seifa.note": "Relative to Australian suburbs · ABS SEIFA IRSAD",
	"credits.seifa":
		"Socio-economic profile: ABS Socio-Economic Indexes for Areas (SEIFA) 2021, Index of Relative Socio-economic Advantage and Disadvantage by suburb and locality, © Australian Bureau of Statistics, CC BY 4.0",
	"content.placeholder": "Coming later",
	"content.draftNote": "Not yet checked",
	"content.sourceLabel": "Source",
	"page.back": "Back to the map",
	"page.loading": "Loading…",
	"credits.title": "Credits",
	"credits.info": "Data sources & credits",
	/* Locality boundaries moved to the LGA line below (Agent A's row);
	   water and parks stay DEECA. */
	"credits.vicmap": "Water and parks: Vicmap (© The State of Victoria, Department of Energy, Environment and Climate Action 2026), CC BY 4.0",
	"credits.osm": "Map detail, public-transport stop locations and affordable shopping: © OpenStreetMap contributors, ODbL",
	"credits.gtfs": "Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning, Victoria (CC BY 4.0)",
	/* Round 4: the curated places — the government sites are OpenStreetMap's
	   own office data; the Iranian directory was verified from the businesses'
	   own websites and Persian community directories, coordinates derived via
	   Nominatim (each place records its source). */
	"credits.curated": "Curated places (government service centres, the Iranian grocery directory): verified from OpenStreetMap office data, the businesses' own websites and community directories; each place records its source",
	/* Round 3 (2026-12-29): the indicative CBD extent, verbatim from scripts/context/SOURCES-rows.md. */
	"credits.cbdExtent":
		"CBD extent: derived by Urbanica from OpenStreetMap street centrelines (© OpenStreetMap contributors, ODbL) between the boundary streets named by Plan Melbourne (Victorian Government, 2017) — an indicative extent, not a planning-scheme or gazetted boundary",
	/* Verbatim from scripts/data/SOURCES-rows.md (A) and
	   scripts/context/SOURCES-rows.md (D) on the integration branch. */
	"credits.lga":
		"Locality, council and metropolitan perimeter boundaries: Vicmap (© The State of Victoria, Department of Transport and Planning 2026), CC BY 4.0. The metropolitan perimeter is derived by dissolving the boundaries of the 31 metropolitan councils.",
	"credits.centreMarkers":
		"Metropolitan Activity Centre markers: © The State of Victoria, Department of Transport and Planning 2026 (Vicmap Planning — activity centre zones), CC BY 4.0; centre names and status from Plan for Victoria (Victorian Government, 2025)",
	"credits.centreAnchors":
		"Box Hill, Broadmeadows, Dandenong, Cobblebank and Melbourne central city markers: interior points of the gazetted localities of the same name, © The State of Victoria, Department of Energy, Environment and Climate Action 2026 (Vicmap Admin), CC BY 4.0 — locality anchors, not activity-centre or central-city boundaries",

	/* ---- Scope card / legend (orchestrator/CONTRACTS.md §6) ----
	   "31 council areas" is said only when lgas.geojson is present with
	   exactly 31 features (scope.active); otherwise scope.activeUncounted
	   never counts. The central-city entry's name comes from the data
	   (e.g. "Hoddle Grid (CBD core)") and its status from geometryStatus.
	   There is deliberately no Urban Growth Boundary entry. */
	"scope.title": "Councils & centres",
	"scope.legendLabel": "Map key",
	/* Shown only while central-city-context.geojson is absent: the
	   central-city strategic centre is a locality anchor point, so the
	   legend must not claim a Hoddle Grid or CBD outline. */
	/* The pill at the top of the scope card (visual-fidelity round). It is
	   rendered only while the council index holds exactly the 31
	   metropolitan LGAs, so the count is always the data's. */
	"scope.pillCount": "{count} council areas",

	/* ---- Grouped map key (orchestrator/CONTRACTS-DETAIL.md §6–§8): one row
	   per symbol the map draws from zoom 14, grouped under a heading. The
	   first group holds the coverage and centre rows above; the others
	   name the map-detail layers by their kind. "Bus routes" is both the
	   bus-line row and the label of the switch that shows them (§8). ---- */
	"legend.group.roads": "Roads",
	"legend.group.transit": "Public transport",
	"legend.group.stops": "Stops",
	"legend.group.places": "Places",
	"legend.freeway": "Freeway",
	"legend.arterial": "Arterial road",
	"legend.street": "Street",
	"legend.lane": "Lane or alley",
	"legend.footpath": "Footpath",
	"legend.railway": "Railway line",
	"legend.tramTrack": "Tram track",
	"legend.trainLine": "Train line",
	"legend.vline": "V/Line train",
	"legend.tramLine": "Tram line",
	"legend.busRoutes": "Bus routes",
	"legend.station": "Railway station",
	"legend.tramStop": "Tram stop",
	"legend.busStop": "Bus stop",
	"legend.taxiRank": "Taxi rank",
	"legend.landmark": "Landmark",
	"legend.market": "Market",
	"legend.discountStore": "Discount store",
	"legend.opShop": "Op shop",
	"legend.chemist": "Chemist",
	"legend.fruitVeg": "Fruit and vegetable shop",
	"legend.supermarket": "Supermarket",
	/* CONTRACTS-DETAIL §6: supermarkets are plain dots, never named. */
	"legend.supermarketNote": "Shown without a name",
	/* Round 4 — the newcomer retail rows (CONTRACTS-DETAIL §6–§7). The
	   notes carry the practical newcomer framing, not marketing copy. */
	"legend.cheapEats": "Cheap eats",
	"legend.cheapEatsNote": "Fast food and food courts",
	"legend.budgetSupermarket": "Budget supermarket",
	"legend.budgetSupermarketNote": "ALDI, Foodworks",
	"legend.discountChemist": "Discount chemist",
	"legend.discountChemistNote": "Chemist Warehouse, PharmaSave and similar",
	"legend.middleEastGrocer": "Middle Eastern grocer",
	"legend.middleEastGrocerNote": "Halal butchers, bakers and grocers",
	"legend.iranianGrocer": "Iranian grocer",
	"legend.iranianGrocerNote": "Persian groceries, sweets and bakeries",
	"legend.printing": "Printing and stationery",
	"legend.printingNote": "Officeworks, copy shops",
	"legend.bicycleShop": "Bicycle shop",
	/* Round 4 — the two new map-key groups (CONTRACTS-DETAIL §6): the
	   services a newcomer looks up, and the free facilities the parks
	   carry. */
	"legend.group.services": "Essential services",
	"legend.group.facilities": "Free facilities",
	"legend.medicalCentre": "Medical centre",
	"legend.medicalCentreNote": "GP and clinic locations; fees vary",
	"legend.bank": "Bank",
	"legend.communityCentre": "Community centre",
	"legend.communityCentreNote": "English classes, events, food pantries",
	"legend.budgetGym": "Budget gym",
	"legend.budgetGymNote": "Anytime, Jetts, Snap, F45 and similar",
	"legend.aquaticCentre": "Aquatic centre",
	"legend.governmentService": "Government service centre",
	"legend.governmentServiceNote": "Centrelink, Medicare, Services Australia",
	"legend.bbq": "Free public BBQ",
	"legend.outdoorGym": "Outdoor gym",
	"legend.bicycleRepair": "Bicycle repair stand",
	"legend.picnicSite": "Picnic spot",
	"legend.beach": "Beach",
	/* The library reframe (Round 4): libraries are already a landmark class;
	   the row reframes what they mean to a newcomer. */
	"legend.library": "Library",
	"legend.libraryNote": "Free Wi-Fi, computers, English classes",

	/* ---- Council index (CONTRACTS §6): read from lgas.geojson ---- */
	"councils.titleCount": "Councils ({count})",
	"councils.filter": "Filter councils",
	"councils.filterPlaceholder": "Find a council…",
	"councils.noMatch": "No council matches “{query}”",
	"councils.show": "Show {name} on the map",

	/* ---- Key centres (CONTRACTS §6): read from strategic-centres.geojson;
	   existing and future are told apart by text, never by colour alone ---- */
	"centres.titleCount": "Key centres ({count})",
	"centres.existing": "Existing centre",
	"centres.future": "Future centre · planned",
	"centres.show": "Show {name} on the map",

	/* ---- Data & methodology (spec §2.2 wording; "locality" here) ---- */
	"methodology.title": "Data & methodology",
	"methodology.perimeter":
		"Coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs (Vicmap Admin LGA boundaries, aligned to property).",
	"methodology.perimeterUncounted":
		"Coverage perimeter derived from the official boundaries of the metropolitan LGAs (Vicmap Admin LGA boundaries, aligned to property).",
	"methodology.localities":
		"Localities are the bounded localities of Vicmap Admin. Only places with an official boundary are shown; not every neighbourhood has one.",
	"methodology.localityCount":
		"{count} bounded localities with an official boundary are shown (metadata.json); not every neighbourhood has one.",
	"methodology.context":
		"The central-city and strategic-centre overlays state whether they show official source geometry or an indicative derived extent.",
	"methodology.generated": "Boundary data built on {date}.",

	/* ---- Keys Agent B's map consumes (CONTRACTS §6); owned here so every
	   English string lives in one place. ---- */
	"map.centreFlyTo": "Fly to {name}",
	"map.centreFuture": "Future metropolitan activity centre",
	"map.leader": "Central city",
	/* Visual-fidelity round (VISUAL-FIDELITY-ROUND.md §3, Agent B): the
	   reset button's accessible name and the lock marker's text. */
	"map.resetView": "Metropolitan view",
	"map.lockOutsideCoverage": "Outside metropolitan Melbourne",
	"map.lockAriaLabel": "Outside metropolitan Melbourne",
} as const;

export type StringKey = keyof typeof en;

/** Display labels for the six content tiles (SPEC tile order). */
export const tileLabels: Record<(typeof TILES)[number], string> = {
	lifestyle: "Lifestyle",
	affordability: "Rent",
	areaType: "Area type",
	transport: "Transport",
	knownFor: "Known for",
	essentials: "Essentials",
};
