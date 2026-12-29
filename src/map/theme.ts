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
	 * Map-detail round (orchestrator/CONTRACTS-DETAIL.md §7). Names are the
	 * contract; B calibrates the values against screenshots at 1280×800 and
	 * 390×844 and reports the finals in docs/progress/B-MAP-LAYERS.md, and
	 * Agent C mirrors them as CSS variables for the legend swatches so map
	 * and legend cannot drift apart.
	 */
	detail: {
		/** small-park fill — the Vicmap park green one step lighter */
		parkSmall: "#dcefd3",
		/** freeway casing; the line is white (the street colour) */
		freewayCasing: "#d9d4c9",
		/** arterial road casing; the line is white */
		arterialCasing: "#dedad2",
		/** street casing; the line is white */
		streetCasing: "#e3e1dc",
		/** lane or alley, drawn without a casing */
		lane: "#e8e6e2",
		/** footpath, dashed */
		footpath: "#d8d6d2",
		/** railway line */
		railway: "#9a968f",
		/** tram track, drawn with a white dash */
		tramTrack: "#c47a5a",
		/** tram route line (network view) */
		tramLine: "#00754a",
		/** bus route line (network view) */
		busLine: "#e87722",
		/** tram-stop dot and label */
		tramStopDot: "#00754a",
		tramStopLabel: "#0d4a33",
		/** bus-stop dot */
		busStopDot: "#e87722",
		/** taxi-rank dot (with a dark outline) */
		taxiDot: "#f2b705",
		taxiDotOutline: "#6b5410",
		taxiLabel: "#7a5d0b",
		/** shopping dots: owner-named places, other shops */
		shoppingDot: "#7a3ea1",
		shoppingDotOther: "#b58ac9",
		shoppingLabel: "#5a3d70",
		/** landmark dot / label */
		landmarkDot: "#5b6b7a",
		landmarkLabel: "#3f4247",
		/** road-name labels */
		roadNameMajor: "#7a7a78",
		roadNameMinor: "#8b8b89",
	} as const,
	/**
	 * "Outside MVP coverage" lock marker and text — 6.11:1 on the white pill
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
} as const;

export const mapTypography = {
	family: '-apple-system, BlinkMacSystemFont, "Inter", sans-serif',
} as const;

/** Paint opacities for the accent overlays (kept pale per the spec). */
export const opacity = {
	hover: 0.07,
	selectedFill: 0.16,
} as const;
