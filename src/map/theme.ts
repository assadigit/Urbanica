/**
 * Colour and type constants for the map.
 * The palette follows docs/SPEC.md ("Experience and design"), the calm
 * light treatment of docs/assets/concepts/03 and the round-2 palette
 * amendment (orchestrator/CONTRACTS.md §5.6 as amended in
 * orchestrator/VISUAL-FIDELITY-ROUND.md §2): a warm atlas — ivory land,
 * blue water, green parks, a teal perimeter, navy names and markers, with
 * the out-of-scope context dissolving to the white canvas. Colours are
 * kept in one place and mirrored as CSS variables in MapView.css so DOM
 * overlays stay in sync (style.test.ts guards the mirror).
 *
 * Contrast (WCAG 2.x, computed against every fill the text can sit on —
 * canvas #ffffff, land, water, park, regional — and the selection tints):
 * councilLabel ≥ 9.70:1 at full emphasis and ≥ 5.05:1 at the transition
 * floor (zoomBands.ts COUNCIL_FADE_FLOOR); label 4.72:1 (selection tint,
 * the lowest fill); waterLabel 4.79:1; parkLabel 4.56:1; streetLabel
 * 4.85:1; centreLabel 8.23:1; lockLabel 6.11:1 on the white pill it
 * sits on (5.35:1 on the regional fill). theme.test.ts recomputes every
 * pair.
 */

export const theme = {
	/** body text colour from the spec */
	text: "#1d1d1f",
	/** accent colour from the spec */
	accent: "#1a5cff",
	/** accent as text on a tinted fill (hovered locality name): ≥ 4.86:1 on every fill where #1a5cff drops to 3.79 */
	accentText: "#1a4fd6",
	/** brand teal — the logo mark and brand dot in the shell (Agent C) */
	accentTeal: "#1f7a8c",
	/**
	 * the blank canvas behind every layer: pure white, the tone the regional
	 * context dissolves into (spec §9.2) — so the far map and the fade's
	 * far edge are indistinguishable
	 */
	canvas: "#ffffff",
	/** active land tone (lgas-fill, suburbs-fill) — warm ivory: reads as "open" against the white canvas at every zoom */
	land: "#f5f4ec",
	/** faint suburb boundary */
	outline: "#d8dce3",
	/**
	 * locality name at rest — ≥ 4.5:1 on every fill including the selection
	 * tint (4.72:1 there; 4.92:1 on water, 5.90:1 on land). The amendment's
	 * #5c6270 measured 4.43:1 on the selection tint, so it is a hair darker.
	 */
	label: "#585e6a",
	/** calm water fill — soft blue, visible at the overview, never covered by the fade */
	water: "#cfe2f5",
	/** river/shore line, a shade deeper than still water */
	waterLine: "#a9c9e8",
	/** water caption text (italic) — ≥ 4.5:1 on every fill (4.99:1 on water, 4.79:1 on the selection tint) */
	waterLabel: "#4a5f73",
	/** street name text — ≥ 4.5:1 on every fill */
	streetLabel: "#565c6b",
	/** park name text — ≥ 4.5:1 on every fill */
	parkLabel: "#40694a",
	/** calm park fill — soft green, visible at the overview, never covered by the fade */
	park: "#cfe6c4",
	/** street casing (halo) */
	streetCasing: "#ffffff",
	/** the selected council's outline casing (halo) — GL only, no DOM overlay */
	selectionCasing: "#ffffff",
	/** street centre line */
	street: "#c3cbd8",
	/** station dot, dark over the light streets */
	stationDot: "#1d1d1f",
	/** station dot halo, keeps dots readable over street lines */
	stationDotCasing: "#ffffff",
	/** selected suburb fill, pale blue over the land tone */
	selectedFill: "#1a5cff",
	/** hover fill, barely there */
	hoverFill: "#1a5cff",
	/**
	 * Geographic-integrity contract tokens (orchestrator/CONTRACTS.md
	 * §5.6). Names are the contract; Agent B calibrates the values and
	 * Agent C's legend swatches import them here so map and legend cannot
	 * drift apart.
	 */
	/**
	 * metropolitan coverage perimeter (derived from the 31 LGAs) — the
	 * strongest geographic outline; crisp at every zoom. No shadow layer:
	 * the amendment only allows one, and a blurred line under the teal line
	 * cost ~3 s on the budget gate's software renderer (8.4–8.8 s against
	 * 5.8 s without it)
	 */
	perimeter: "#1f7a8c",
	/** internal LGA boundary — quieter than the perimeter */
	lgaOutline: "#b8c2cb",
	/** out-of-scope regional context fill — faintly visible near the perimeter, dissolving to white with distance (fadeImage.ts) */
	regionalLand: "#eef0f3",
	/** out-of-scope regional context edge */
	regionalOutline: "#dde2e7",
	/** central-city / Hoddle Grid outline accent — navy, restrained */
	centralCity: "#1f3a5f",
	/** central-city tint, extremely light navy */
	centralCityFill: "rgba(31, 58, 95, 0.10)",
	/** existing Metropolitan Activity Centre marker — navy with a white halo */
	centreDot: "#1f3a5f",
	/** future / planned Metropolitan Activity Centre marker */
	centreFuture: "#8e8e93",
	/** central-city precinct outline */
	precinctOutline: "#c9b37e",
	/** central-city precinct tint (detail band only) */
	precinctFill: "rgba(201, 179, 126, 0.12)",
	/** council label text — deep navy, semibold (≥ 4.5:1 on land, water, park and regional fills) */
	councilLabel: "#1d2f4e",
	/** strategic-centre name label (secondary weight) */
	centreLabel: "#3a3a3c",
	/** future centre name label — the locality tone */
	centreLabelFuture: "#585e6a",
	/** central-city precinct name label */
	precinctLabel: "#6b5728",
	/** the CBD callout pill: navy ground with white text (11.5:1) and its leader line */
	centralCityInk: "#1f3a5f",
	/**
	 * Map detail everywhere (orchestrator/CONTRACTS-DETAIL.md §7): the road
	 * hierarchy, rail, transit lines, stops, landmarks and affordable
	 * shopping. Names are the contract; Agent C's legend swatches import
	 * them here so map and legend cannot drift apart.
	 */
	/** freeway fill, with a white casing; the edge from zoom 15 */
	freeway: "#e3b04b",
	freewayCasing: "#c9952f",
	/** arterial fill (white) over a grey casing */
	arterial: "#ffffff",
	arterialCasing: "#a9b2bf",
	/** lanes and alleys */
	lane: "#d5dbe4",
	/** footpaths, dashed */
	footpath: "#b8c1cc",
	/** railway, broken by white dashes */
	railway: "#6f7683",
	/** tram track */
	tramTrack: "#8f7a63",
	/** Metro train lines; V/Line lines in the same colour, dashed */
	trainLine: "#5b7186",
	tramLine: "#a35a2a",
	busLine: "#6f8aa8",
	tramStopDot: "#a35a2a",
	busStopDot: "#6f8aa8",
	taxiRankDot: "#8a6d1f",
	/** landmark dot, white halo */
	landmarkDot: "#1f3a5f",
	/** landmark name text (overlay) — ≥ 4.5:1 on every fill */
	landmarkLabel: "#1f3a5f",
	/** shopping name text (overlay) — ≥ 4.5:1 on every fill */
	shoppingLabel: "#3b4250",
	marketPin: "#2f7d4f",
	discountPin: "#b45309",
	opShopPin: "#5b6b7f",
	chemistPin: "#0e7490",
	/** fruit and vegetable shops: named dots */
	fruitVegDot: "#5c8f3e",
	/** supermarkets: plain dots, never named */
	supermarketDot: "#585e6a",
	/**
	 * "Outside metropolitan Melbourne" lock marker and text — 6.11:1 on the white pill
	 * it sits on and 5.35:1 on the regional fill beneath (the amendment's
	 * #6b7280 measured 4.83 on white but 4.23 on the regional tone); sparse,
	 * never inside active coverage
	 */
	lockLabel: "#5c6270",
	/**
	 * Map-detail round tokens (orchestrator/CONTRACTS-DETAIL.md §7). The
	 * values are the contract's; Agent C promotes them to CSS variables in
	 * this round (the legend swatches and any DOM echo import them from
	 * here — see the REQUEST in docs/progress/B-MAP-LAYERS.md). GL-only for
	 * now: nothing in the DOM overlay reads them yet.
	 */
	/** freeway casing — the road line itself is white (detailRoadLine) */
	detailFreewayCasing: "#d9d4c9",
	/** arterial road casing */
	detailArterialCasing: "#dedad2",
	/** street casing */
	detailStreetCasing: "#e3e1dc",
	/** the centre line of every drawn road class */
	detailRoadLine: "#ffffff",
	/** lane or alley — casingless, a step lighter than the street casing */
	detailLane: "#e8e6e2",
	/** footpath */
	detailFootpath: "#d8d6d2",
	/** railway line */
	detailRail: "#9a968f",
	/** tram track — dashed, the gaps show the white street beneath */
	detailTramTrack: "#c47a5a",
	/** small park from the detail tiles — one step lighter than theme.park */
	detailPark: "#d5e9cb",
	/** tram-stop dot (PTV tram green, contract §7) */
	detailTramStop: "#00754a",
	/** bus-stop dot (PTV bus orange) */
	detailBusStop: "#e87722",
	/** tram line (PTV tram green) */
	transitTram: "#00754a",
	/** bus route (PTV bus orange; the layer runs it at 55 % opacity) */
	transitBus: "#e87722",
	/** train line casing — white, under the PTV line colours */
	transitTrainCasing: "#ffffff",
	/** taxi-rank dot (contract §7) */
	detailTaxi: "#f2b705",
	/** taxi-rank dot outline — dark, keeps the yellow readable on white */
	detailTaxiOutline: "#1d1d1f",
	/** taxi-rank name label */
	detailTaxiLabel: "#3f4247",
	/** arterial road name (along the line) */
	detailRoadNameMajor: "#7a7a78",
	/** street name (along the line) */
	detailRoadNameMinor: "#8b8b89",
	/** landmark dot */
	detailLandmarkDot: "#5b6b7a",
	/** landmark name label */
	detailLandmarkLabel: "#3f4247",
	/** tram-stop name label — the tram green, white halo */
	detailTramStopLabel: "#00754a",
	/** shopping dot, owner-named places (purple, white ring) */
	detailShoppingOwner: "#7a3ea1",
	/** shopping dot, every other class */
	detailShoppingOther: "#b58ac9",
	/** shopping name label */
	detailShoppingLabel: "#3f4247",
	/** newcomer layer, the curated Iranian groceries (saffron, white ring — the owner-named shopping treatment) */
	detailNewcomerIranian: "#c79127",
	/** newcomer layer, the curated government service centres (deep navy, white ring) */
	detailNewcomerGovernment: "#1d2f4e",
	/** newcomer name label */
	detailNewcomerLabel: "#3f4247",
	/**
	 * Round 4 — the REQUEST-1 port (owner ruling, 31 December 2026): the
	 * newcomer retail classes join the shopping dot set (the round doc §7.1
	 * colours); the high-count cheap eats draw as small amber dots, the
	 * curated-value kinds in their own tones — the Iranian grocers in the
	 * newcomer layer's own saffron so the category reads as one thing.
	 */
	detailShoppingCheapEats: "#d97706",
	detailShoppingMiddleEast: "#9f3b3b",
	detailShoppingIranian: "#c79127",
	detailShoppingPrinting: "#756a58",
	detailShoppingBicycle: "#3d7a68",
	/**
	 * Round 4 — the everyday services (named dots from zoom 15, one tone per
	 * kind; the curated government sites stay in the newcomer layer's navy).
	 */
	detailServiceMedical: "#3d6b8f",
	detailServiceBank: "#6a7f3f",
	detailServiceCommunity: "#7a5c8f",
	detailServiceGym: "#8f4a5f",
	detailServiceAquatic: "#3a8fa8",
	/** service name label — dark ink on the white halo, the shopping label's tone */
	detailServiceLabel: "#3f4247",
	/** Round 4 — the free facilities: small nameless dots from zoom 15 */
	detailFacilityBbq: "#bf5b2b",
	detailFacilityOutdoorGym: "#7d8a4a",
	detailFacilityBicycleRepair: "#4a8a6f",
	detailFacilityPicnic: "#8a6f9e",
	/** Round 4 — beach polygons in the parks scenery: a calm sand fill */
	detailBeach: "#ece0c4",
	/**
	 * Melbourne boundary overlay (the boundary-toggle feature): the tones
	 * for the two off-by-default overlays — the City of Melbourne's
	 * municipal edge set apart from its neighbouring councils, and the
	 * Greater Melbourne emphasis. The legend swatches import them so map
	 * and legend cannot drift apart.
	 */
	/** the City of Melbourne's boundary — the council navy, a step quieter than the picked council's blue selection */
	melbourneBoundary: "#1f3a5f",
	/** the municipality's tint over the land, paler than the selection tint */
	melbourneBoundaryFill: "rgba(31, 58, 95, 0.08)",
	/** the Greater Melbourne emphasis — the metropolitan tint while the overlay is on (the perimeter tone, washed) */
	metroEmphasisFill: "rgba(31, 122, 140, 0.07)",
} as const;

export const mapTypography = {
	family: '-apple-system, BlinkMacSystemFont, "Inter", sans-serif',
} as const;

/** Paint opacities for the accent overlays (kept pale per the spec). */
export const opacity = {
	hover: 0.07,
	selectedFill: 0.16,
} as const;
