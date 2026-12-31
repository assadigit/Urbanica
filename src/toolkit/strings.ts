/**
 * English strings for the GIS toolkit (the bottom bar, the corridor
 * buffer, the export and the elevation profile).
 *
 * The toolkit's own string table, exactly like src/measure/strings.ts:
 * src/i18n/ is owned by another lane and must not be edited here. The
 * helper is called `tk` (not `t`) on purpose — src/i18n's completeness
 * test scans every `t("…")` call under src/ and expects those keys in
 * src/i18n/en.ts, which this feature may not edit.
 */
export const toolkitStrings = {
	/* ---- the bar (§3) ---- */
	"tk.legend": "Map toolkit",
	/* hidden by default: the compact button that opens the bar, and the
	   hide control inside it (plain words, one line) */
	"tk.tools": "Tools",
	"tk.hideTools": "Hide tools",
	"tk.announceToolsShown": "Map tools shown",
	"tk.announceToolsHidden": "Map tools hidden",
	"tk.formatDd": "Decimal degrees",
	"tk.formatMga": "MGA94 grid coordinates",
	"tk.mgaTitle": "MGA94 zone 55 (GDA94)",
	/* ---- the corridor buffer (§4.2) ---- */
	"tk.corridor": "Corridor buffer",
	"tk.corridorTurnOff": "Turn off the corridor tool",
	"tk.corridorHelp":
		"Tap the map to add points. Tap the last point again or press Done to finish.",
	"tk.width": "Buffer width",
	"tk.widthUp": "Wider buffer",
	"tk.widthDown": "Narrower buffer",
	"tk.done": "Done",
	"tk.undo": "Undo last point",
	"tk.noPoints": "No points yet",
	"tk.onePoint": "1 point",
	"tk.pointCount": "{count} points",
	"tk.centerline": "Length {length}",
	"tk.corridorArea": "Area {area}",
	/* ---- export (§4.3) ---- */
	"tk.export": "Export map",
	"tk.exportClose": "Close export",
	"tk.downloadPng": "Download PNG",
	"tk.downloadSvg": "Download SVG",
	"tk.print": "Print",
	"tk.includeInExport": "Include in export",
	"tk.allOverlays": "All overlays",
	"tk.overlayLandmarks": "Landmarks",
	"tk.overlayLabels": "Labels",
	"tk.overlayDrawings": "My drawings",
	"tk.exportFailed": "Export failed",
	"tk.fallbackTitle": "Metropolitan Melbourne",
	"tk.osm": "Map data © OpenStreetMap contributors",
	/* ---- elevation profile (§4.4) ---- */
	"tk.elevation": "Elevation profile",
	"tk.elevationTurnOff": "Turn off the elevation tool",
	"tk.elevationHelp":
		"Tap the map to add points. Tap the last point again or press Done to finish.",
	"tk.terrain": "Terrain: Mapzen terrarium tiles via AWS Open Data",
	"tk.loading": "Fetching elevation profile…",
	"tk.unavailable": "Elevation data unavailable",
	"tk.retry": "Retry",
	"tk.tooLong": "Line too long for the profile",
	"tk.statDistance": "Distance {distance}",
	"tk.statMin": "Min {min}",
	"tk.statMax": "Max {max}",
	"tk.statAscent": "Ascent {ascent}",
	"tk.statDescent": "Descent {descent}",
	/* ---- live-region announcements (the measure pattern) ---- */
	"tk.announceOn": "{tool} turned on",
	"tk.announceOff": "{tool} turned off",
	"tk.announceCleared": "Drawing removed",
	"tk.announcePointAdded": "Point added. {result}",
	"tk.announcePointMoved": "Point moved. {result}",
	"tk.announceFinished": "Finished. {result}",
	"tk.announceUndo": "Last point removed. {result}",
	"tk.announceWidth": "Buffer width {width}",
	"tk.announceLoading": "Fetching elevation profile",
	"tk.announceReady": "Elevation profile ready",
	"tk.announceUnavailable": "Elevation data unavailable",
	"tk.announceTooLong": "Line too long for the profile",
	"tk.announceExported": "Export started",
} as const;

export type ToolkitStringKey = keyof typeof toolkitStrings;

/** Look up an English toolkit string and fill `{placeholder}` values. */
export function tk(
	key: ToolkitStringKey,
	vars?: Record<string, string | number>,
): string {
	let text: string = toolkitStrings[key];
	if (vars) {
		for (const [name, value] of Object.entries(vars)) {
			text = text.replaceAll(`{${name}}`, String(value));
		}
	}
	return text;
}
