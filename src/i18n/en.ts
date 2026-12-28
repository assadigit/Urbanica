import type { TILES } from "../core/contracts";

/** English UI strings (SPEC: English strings live in src/i18n). */
export const en = {
	"app.name": "Urbanica",
	"a11y.skipToSearch": "Skip to suburb search",
	"home.eyebrow": "Metropolitan Melbourne",
	"home.tagline": "A calm guide to metropolitan Melbourne.",
	"home.hint": "Search above, or tap a suburb on the map to preview it.",
	"home.count": "{count} suburbs across greater Melbourne",
	"search.label": "Search suburbs",
	"search.placeholder": "Search a suburb…",
	"search.noResults": "No suburb matches “{query}”",
	"preview.inner": "Inner Melbourne",
	"preview.close": "Clear the selected suburb",
	"preview.readMore": "Read the full guide",
	"map.zoomIn": "Zoom in",
	"map.zoomOut": "Zoom out",
	"map.loading": "Loading the map…",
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
	"credits.summary": "Vicmap (CC BY 4.0) · © OpenStreetMap contributors (ODbL)",
	"content.placeholder": "Coming later",
	"content.draftNote": "Not yet checked",
	"content.sourceLabel": "Source",
	"page.back": "Back to the map",
	"page.loading": "Loading…",
	"credits.title": "Credits",
	"credits.vicmap":
		"Suburb boundaries, water and parks: Vicmap (© The State of Victoria, Department of Energy, Environment and Climate Action 2026), CC BY 4.0",
	"credits.osm": "Streets, stations, landmarks and bays: © OpenStreetMap contributors, ODbL",
} as const;

export type StringKey = keyof typeof en;

/** Display labels for the six content tiles (SPEC tile order). */
export const tileLabels: Record<(typeof TILES)[number], string> = {
	lifestyle: "Lifestyle",
	affordability: "Affordability",
	areaType: "Area type",
	transport: "Transport",
	knownFor: "Known for",
	essentials: "Essentials",
};
