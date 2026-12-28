import type { TILES } from "../core/contracts";

/** English UI strings (SPEC: English strings live in src/i18n). */
export const en = {
	"app.name": "Urbanica",
	"a11y.skipToSearch": "Skip to suburb search",
	"home.eyebrow": "Metropolitan Melbourne",
	"home.tagline": "A calm guide to metropolitan Melbourne.",
	"home.hint": "Search above, or tap a suburb on the map to preview it.",
	/* Coverage statement (spec §2.4–2.5): the 31-LGA grouping is
	   "Metropolitan Melbourne"; never "Greater Melbourne" (that is the ABS
	   GCCSA). "Suburb" is the visitor's word and stays in guide copy. */
	"home.count": "{count} suburbs across Metropolitan Melbourne",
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

	/* ---- Scope card / legend (orchestrator/CONTRACTS.md §6) ----
	   "31 council areas" is said only when lgas.geojson is present with
	   exactly 31 features (scope.active); otherwise scope.activeUncounted
	   never counts. The central-city entry's name comes from the data
	   (e.g. "Hoddle Grid (CBD core)") and its status from geometryStatus.
	   There is deliberately no Urban Growth Boundary entry. */
	"scope.title": "Map key & coverage",
	"scope.legendLabel": "Map key",
	"scope.active": "Metropolitan Melbourne — {count} council areas (active coverage)",
	"scope.activeUncounted": "Metropolitan Melbourne (active coverage)",
	"scope.regional": "Outside MVP coverage — regional context, not part of this guide",
	"scope.centralCity": "{name} — central-city overlay",
	"scope.geometryOfficial": "Official source geometry",
	"scope.geometryIndicative": "Indicative derived extent",
	"scope.centre": "Metropolitan Activity Centre — strategic place marker, not a boundary",
	"scope.centreFuture": "Future Metropolitan Activity Centre — planned place marker, not a boundary",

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
	"methodology.context":
		"The central-city and strategic-centre overlays state whether they show official source geometry or an indicative derived extent.",
	"methodology.generated": "Boundary data built on {date}.",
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
