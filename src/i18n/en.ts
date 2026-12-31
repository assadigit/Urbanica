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
	/* The Round 4 kinds (REQUEST 2): the same plain terms the map legend
	   uses for these places. */
	"search.type.cheapEats": "Cheap eats",
	"search.type.middleEasternGrocer": "Middle Eastern grocer",
	"search.type.iranianGrocer": "Iranian grocery",
	"search.type.printing": "Print and copy shop",
	"search.type.bicycleShop": "Bicycle shop",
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
	/* The curated illustrated landmarks (public/data/landmarks.json):
	   the search badge, the marker's accessible name and the tap card's
	   close button. Plain wording, headings on one line. */
	"search.type.landmark": "Landmark",
	"landmark.show": "Show {name}",
	"landmark.close": "Close",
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
	/* {index} is the suburb's rent as a ratio to metro Melbourne (= 100). */
	"rent.index": "Rent index {index} (metro = 100)",
	/* The one-line summary (compact panel, the sheet's collapsed peek): the
	   round-3 sources join it — every licence the map draws must be named
	   even in the short form. */
	"credits.summary": "Vicmap (CC BY 4.0) · Train, tram and bus lines: DTP GTFS (CC BY 4.0) · © OpenStreetMap contributors (ODbL)",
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
	"legend.group.areaCharacter": "Area character",
	"legend.seifa.highest": "Upper-income · deciles 9–10",
	"legend.seifa.upperMiddle": "Upper-middle-income · 7–8",
	"legend.seifa.middle": "Middle-income · 5–6",
	"legend.seifa.lowerMiddle": "Lower-middle-income · 3–4",
	"legend.seifa.lowest": "Lower-income · 1–2",
	"legend.seifa.missing": "No ABS score",
	"legend.seifa.note": "Relative to Australian suburbs · ABS SEIFA IRSAD",
	"credits.seifa":
		"Socio-economic profile: ABS Socio-Economic Indexes for Areas (SEIFA) 2021, Index of Relative Socio-economic Advantage and Disadvantage by suburb and locality, © Australian Bureau of Statistics, CC BY 4.0",
	/* Land-use character: Vicmap Planning zone area shares by suburb.
	   Planning zones are permitted use, not observed use; the row is a
	   composition bar, never stars. {date} is the retrieval date. */
	"landUse.label": "Land-use character",
	"landUse.mostly": "Mostly {category}",
	"landUse.largely": "Largely {category}",
	"landUse.mixed": "Mixed",
	"landUse.category.residential": "Residential",
	"landUse.category.commercial": "Commercial",
	"landUse.category.green": "Green",
	"landUse.category.industrial": "Industrial",
	"landUse.category.rural": "Rural",
	"landUse.category.other": "Other",
	"landUse.share": "{category} {share}%",
	"landUse.aria": "Land-use character: {label}. {shares}",
	"landUse.notAvailable": "Not available",
	"landUse.infoLabel": "About the land-use character",
	"landUse.howToRead":
		"Planning zones show what use is permitted, not what is there now. Shares are of the suburb’s area in Vicmap Planning zones, updated weekly and retrieved {date}. Mixed-use and precinct zones count half residential, half commercial. “Mostly” means at least half the suburb is one use; “Largely” means at least 35% and well ahead of the next use; otherwise “Mixed”. Other includes public and special uses, future urban land, transport corridors, water and unzoned land.",
	"landUse.sourceLine": "Source: Vicmap Planning — Planning Scheme Zone Polygon, CC BY 4.0",
	"legend.landUse.residential": "Mostly residential",
	"legend.landUse.commercial": "Mostly commercial",
	"legend.landUse.green": "Mostly green",
	"legend.landUse.mixed": "Mixed",
	"legend.landUse.industrial": "Industrial",
	"legend.landUse.rural": "Rural",
	"legend.landUse.other": "Mostly other",
	"legend.landUse.note": "Planning zones · Vicmap",
	"credits.landUse":
		"Land-use character: Vicmap Planning — Planning Scheme Zone Polygon, © The State of Victoria, Department of Transport and Planning 2026, CC BY 4.0. Shares are planning-zone area within each suburb; zones show permitted use, not observed use.",
	/* Walkability: the Urbanica Walkability 2026 index — Urbanica's own
	   measure from open data (OSM destinations and street network,
	   Vicmap features of interest, DTP GTFS frequency, ABS SA1
	   population), modelled on RMIT Australian Urban Observatory
	   components and Plan Melbourne's 800 m daily needs. Absolute
	   bands; stars are the nearest half of score/20. {date} is the
	   OpenStreetMap snapshot date. */
	"walkability.label": "Walkability",
	"walkability.grade.exceptionally": "Exceptionally walkable",
	"walkability.grade.very": "Very walkable",
	"walkability.grade.walkable": "Walkable",
	"walkability.grade.limited": "Limited walkability",
	"walkability.grade.carReliant": "Car-reliant",
	"walkability.notRated": "Not rated — few residents",
	"walkability.notAvailable": "Not available",
	"walkability.infoLabel": "About walkability",
	"walkability.score": "{score} / 100 · {stars} / 5",
	"walkability.aria": "Walkability: {grade}, {stars} out of 5 stars",
	"walkability.ariaNotRated": "Walkability: not rated, too few residents",
	"walkability.component.destinations": "Daily destinations {value}",
	"walkability.component.connectivity": "Street connections {value}",
	"walkability.component.transport": "Public transport {value}",
	"walkability.component.density": "Residential density {value}",
	"walkability.component.park": "Park access {value}",
	"walkability.howToRead":
		"Urbanica Walkability 2026 measures access on foot where people live: daily destinations (food shops, cafes, pharmacy and health, school and childcare, parks, library and community, shops and services) within an 800 m walk along streets and paths, street connections, public transport frequency, residential density and park access. It is measured at small Census areas (ABS SA1, 2021 population) and averaged by population. OpenStreetMap snapshot {date}; transport frequency from the Department of Transport and Planning GTFS timetable. It measures access, not safety: footpath quality, lighting, slope and traffic danger are not counted. Suburbs with too few residents to rate are not rated.",
	"walkability.sourceLine":
		"Sources: OpenStreetMap contributors (ODbL) via Protomaps · Vicmap Features of Interest (CC BY 4.0) · DTP GTFS Schedule (CC BY 4.0) · ABS Census 2021 SA1 (CC BY 4.0)",
	"legend.walkability.exceptionally": "Exceptionally walkable",
	"legend.walkability.very": "Very walkable",
	"legend.walkability.walkable": "Walkable",
	"legend.walkability.limited": "Limited walkability",
	"legend.walkability.carReliant": "Car-reliant",
	"legend.walkability.notRated": "Not rated — few residents",
	"legend.walkability.note": "Daily needs within 800 m · Urbanica Walkability 2026",
	"credits.walkability":
		"Walkability: Urbanica Walkability 2026, Urbanica's own index from open data — OpenStreetMap destinations and street network (© OpenStreetMap contributors, ODbL, via the Protomaps daily build), Vicmap Features of Interest and DTP GTFS Schedule (© The State of Victoria, Department of Transport and Planning, CC BY 4.0), ABS Census 2021 SA1 population (© Australian Bureau of Statistics, CC BY 4.0). It measures access on foot, not footpath quality or safety.",
	/* Landmark positions come from OpenStreetMap (each record in
	   landmarks.json names its OSM feature); the paragraphs cite their
	   own source on each tap card. */
	"credits.landmarks":
		"Landmarks: positions from OpenStreetMap (© OpenStreetMap contributors, ODbL); each landmark's paragraph cites its source on its card",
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
	/* Map-detail round (CONTRACTS-DETAIL §3): the transit lines are the
	   GTFS-derived route shapes, so the feed is credited by name; the
	   detail tiles' OSM content (stops, roads, parks, shops, landmarks)
	   replaces the earlier CBD-only wording. Session 2 harmonised the
	   wording with B's attribution line in src/map/MapView.tsx (their
	   REQUEST 3): "Train, tram and bus lines: GTFS Schedule, © Department
	   of Transport and Planning (CC BY 4.0)" is theirs verbatim; the OSM
	   coverage list extends theirs ("roads, railway lines, tram tracks,
	   stops, rivers, small parks") with the landmark and shopping layers
	   the round's contract adds, so the panel names the round's whole
	   scope. B should mirror this line when those layers land. */
	"credits.transit": "Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning (CC BY 4.0)",
	"credits.gtfs": "Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning, Victoria (CC BY 4.0)",
	"credits.osm": "Detail map (roads, railway lines, tram tracks, stops, rivers, small parks, landmarks and affordable shopping): © OpenStreetMap contributors, Open Database Licence (ODbL)",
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

	/* ---- Overlay layer control (map-detail round, CONTRACTS-DETAIL §9).
	   One row per overlay group; the bus sub-toggle nests inside public
	   transport; the shopping row explains its symbols. The labels are the
	   contract's. ---- */
	"layers.title": "Map layers",
	"layers.listLabel": "Map layers",
	"layers.streets": "Streets & roads",
	"layers.transit": "Public transport",
	"layers.bus": "Bus routes",
	"layers.shopping": "Affordable shopping",
	"layers.landmarks": "Landmarks",
	"layers.parks": "Parks",
	"layers.taxi": "Taxi ranks",
	/* The shopping group's symbols (CONTRACTS-DETAIL §2): the two dot
	   classes the map draws plus the brand-logo tiles. Owner decision,
	   29 December 2026: chains draw with their own brand logo, never a
	   text label "affordable". */
	"layers.shopping.kinds": "Affordable shopping symbols",
	"layers.shopping.market": "Market",
	"layers.shopping.fruitVeg": "Fruit and vegetable shop",
	"layers.shopping.discount": "Discount chain",
	"layers.shopping.supermarket": "Supermarket",
	"layers.shopping.opShop": "Op shop",
	"layers.shopping.logoNote": "Chains are drawn with their own brand logo; independent shops with a dot.",

	/* The newcomer layer's symbols (Round 4, docs/ROUND-4-NEWCOMER-PLACES.md):
	   the curated pins always draw from zoom 14.6 — 27 verified Iranian
	   groceries and 19 government service centres, each recorded with its
	   source in config/city.json → newcomer. */
	"layers.newcomer.kinds": "Newcomer places",
	"layers.newcomer.iranian": "Iranian grocery, bakery or butcher",
	"layers.newcomer.government": "Centrelink, Medicare or Services Australia",
	"layers.newcomer.note": "Curated, verified places — every one names its source.",

	/* ---- The Round 4 REQUEST-1 port (owner ruling, 31 December 2026): the
	   newcomer retail classes join the shopping symbols, and two new groups
	   follow taxi — the everyday services a newcomer looks up, and the free
	   facilities the parks and coast carry. Plain terms only: the map says
	   "medical centre", never "bulk billing" (the tiles cannot carry a
	   bulk-billing status, and a wrong promise is worse than none). ---- */
	"layers.shopping.cheapEats": "Cheap eats — fast food and food courts",
	"layers.shopping.meGrocer": "Middle Eastern grocer",
	"layers.shopping.printing": "Print and copy shop",
	"layers.shopping.bicycleShop": "Bicycle shop",
	"layers.services": "Essential services",
	"layers.services.kinds": "Essential services symbols",
	"layers.services.medical": "Medical centre",
	"layers.services.bank": "Bank",
	"layers.services.community": "Community centre",
	"layers.services.gym": "Budget gym",
	"layers.services.aquatic": "Aquatic centre",
	"layers.services.note": "Clinic and GP locations; fees vary.",
	"layers.facilities": "Free facilities",
	"layers.facilities.kinds": "Free facility symbols",
	"layers.facilities.bbq": "Free public BBQ",
	"layers.facilities.outdoorGym": "Outdoor gym",
	"layers.facilities.bicycleRepair": "Bicycle repair stand",
	"layers.facilities.picnic": "Picnic spot",
	"layers.facilities.note": "In parks and along the coast — free to use.",
	"layers.beach": "Beach",

	/* ---- Melbourne boundary overlay (the boundary-toggle feature): two
	   off-by-default switches in their own legend group — the City of
	   Melbourne's municipal boundary set apart from its neighbouring
	   councils, and the Greater Melbourne emphasis (the heavier perimeter
	   and the pale tint over the 31 councils). The note under each row
	   shows while the switch is on. ---- */
	"layers.boundaries": "Melbourne boundaries",
	"layers.melbourneCity": "City of Melbourne",
	"layers.greaterMelbourne": "Greater Melbourne",
	"legend.melbourneCity.note":
		"The City of Melbourne council boundary — the same official Vicmap boundary its own map site shows — drawn over its neighbouring councils.",
	"legend.greaterMelbourne.note":
		"The extent of the 31 metropolitan councils — Greater Melbourne — tinted and edged more strongly.",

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
	/* Map-detail round (spec §1, §8): where the street, public-transport,
	   park and shop detail comes from, and the refresh cadence. */
	"methodology.detail":
		"Street, park, landmark and affordable-shopping detail is drawn from Urbanica's own map tiles, built from OpenStreetMap (© OpenStreetMap contributors, Open Database Licence); train, tram and bus lines are built from the Department of Transport and Planning's GTFS Schedule (CC BY 4.0). Both builds are rerun about four times a year and the date of each rebuild is recorded with the data.",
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
