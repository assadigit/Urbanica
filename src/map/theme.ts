/**
 * Colour and type constants for the map.
 * The palette follows docs/SPEC.md ("Experience and design") and the calm
 * light treatment of docs/assets/concepts/03. Colours are kept in one place
 * and mirrored as CSS variables in MapView.css so DOM overlays stay in sync.
 */

export const theme = {
	/** body text colour from the spec */
	text: "#1d1d1f",
	/** accent colour from the spec */
	accent: "#1a5cff",
	/**
	 * the blank canvas behind every layer: pure white, the tone the regional
	 * context dissolves into (spec §9.2) — so the far map and the fade's
	 * far edge are indistinguishable
	 */
	canvas: "#ffffff",
	/** active land tone (lgas-fill, suburbs-fill) — a hair off white so the open coverage reads as a surface */
	land: "#f4f6f8",
	/** faint suburb boundary */
	outline: "#d8dce3",
	/** suburb name at rest */
	/** locality name at rest — ≥ 4.5:1 on land, regional, water and park fills (WCAG AA) */
	label: "#5c6270",
	/** calm water fill */
	water: "#dce7f2",
	/** rivers, a shade deeper than still water */
	waterLine: "#c3d7ea",
	/** water caption text (italic) — ≥ 4.5:1 on every fill */
	waterLabel: "#4f6478",
	/** street name text — ≥ 4.5:1 on every fill */
	streetLabel: "#565c6b",
	/** park name text — ≥ 4.5:1 on every fill */
	parkLabel: "#40694a",
	/** calm park fill */
	park: "#d5e8cf",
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
	/** metropolitan coverage perimeter (derived from the 31 LGAs) — the strongest geographic outline */
	perimeter: "#1f7a8c",
	/** internal LGA boundary — quieter than the perimeter */
	lgaOutline: "#b8c2cb",
	/** out-of-scope regional context fill */
	regionalLand: "#eef0f3",
	/** out-of-scope regional context edge */
	regionalOutline: "#dde2e7",
	/** central-city / Hoddle Grid outline accent */
	centralCity: "#8a5a00",
	/** central-city tint, extremely light */
	centralCityFill: "rgba(255, 214, 140, 0.25)",
	/** existing Metropolitan Activity Centre marker */
	centreDot: "#1d1d1f",
	/** future / planned Metropolitan Activity Centre marker */
	centreFuture: "#8e8e93",
	/** central-city precinct outline */
	precinctOutline: "#c9b37e",
	/** central-city precinct tint (detail band only) */
	precinctFill: "rgba(201, 179, 126, 0.12)",
	/** council label text */
	councilLabel: "#1d1d1f",
	/** strategic-centre name label (secondary weight) */
	centreLabel: "#3a3a3c",
	/** future centre name label */
	centreLabelFuture: "#5c6270",
	/** central-city precinct name label */
	precinctLabel: "#6b5728",
	/** the CBD callout pill border, a shade of the central-city accent */
	centralCityInk: "#6b4500",
} as const;

export const mapTypography = {
	family: '-apple-system, BlinkMacSystemFont, "Inter", sans-serif',
} as const;

/** Paint opacities for the accent overlays (kept pale per the spec). */
export const opacity = {
	hover: 0.07,
	selectedFill: 0.16,
} as const;
