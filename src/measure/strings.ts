/**
 * English strings for the measuring tools.
 *
 * This is the measure tools' own string table: src/i18n/ is owned by another
 * lane and must not be edited here. It follows the same pattern as
 * src/i18n/index.ts + src/i18n/en.ts — a frozen key → text object, a key type
 * and a `tm()` function that fills `{placeholder}` values. It is called
 * `tm` (not `t`) on purpose: src/i18n's completeness test scans every
 * `t("...")` call under src/ and expects those keys in src/i18n/en.ts,
 * which this feature may not edit.
 */
export const measureStrings = {
	"measure.toolbar": "Measuring tools",
	"measure.distance": "Measure distance",
	"measure.area": "Measure area",
	"measure.circles": "Distance circles",
	"measure.clearAll": "Clear all drawings",
	"measure.turnOff": "Turn off the measuring tool",
	"measure.done": "Done",
	"measure.undo": "Undo last point",
	"measure.addCircle": "Add a circle",
	"measure.removeCircle": "Remove a circle",
	"measure.spacing": "Circle spacing",
	"measure.spaceHint": "Space",
	"measure.helpDistance":
		"Tap the map to add points. Tap the last point again or press Done to finish.",
	"measure.helpArea":
		"Tap the map to add points. Tap the first point again or press Done to close the shape.",
	"measure.helpCircles":
		"Tap the map to place the centre. Drag the centre to move it.",
	"measure.noPoints": "No points yet",
	"measure.onePoint": "1 point",
	/* The caller handles a single point itself and passes 2 or more here. */
	"measure.pointCount": "{count} points",
	"measure.total": "Total {distance}",
	"measure.areaResult": "Area {area}",
	"measure.perimeter": "Perimeter {perimeter}",
	"measure.selfCrossing": "Shape crosses itself",
	/* The segment pill with its bearing (the toolkit round's §4.1):
	   distance, a middot, degrees true and the 16-point compass. */
	"measure.segment": "{distance} · {bearing}",
	"measure.bearing": "{deg}° {compass}",
	/* The caller passes 2 or more; one circle is measure.oneCircle. */
	"measure.circleCount": "{count} circles",
	"measure.oneCircle": "1 circle",
	"measure.radii": "Radii: {radii}",
	"measure.noCentre": "No centre yet",
	"measure.centredOn": "Centred on the middle of {name}",
	/* Live-region announcements. {result} is measure.distanceResult for a
	   line or measure.areaAnnounce for a shape. */
	"measure.announcePointAdded": "Point added. {result}",
	"measure.announcePointMoved": "Point moved. {result}",
	"measure.announceFinished": "Finished. {result}",
	"measure.announceCentrePlaced": "Circle centre placed. {result}",
	"measure.announceCentreMoved": "Circle centre moved. {result}",
	"measure.announceCircles": "{result}",
	"measure.announceUndo": "Last point removed. {result}",
	"measure.announceOff": "Measuring tool turned off",
	"measure.announceCleared": "All drawings cleared",
	"measure.distanceResult": "{distance}",
	"measure.areaAnnounce": "Area {area}, perimeter {perimeter}",
} as const;

export type MeasureStringKey = keyof typeof measureStrings;

/** Look up an English measure string and fill `{placeholder}` values. */
export function tm(
	key: MeasureStringKey,
	vars?: Record<string, string | number>,
): string {
	let text: string = measureStrings[key];
	if (vars) {
		for (const [name, value] of Object.entries(vars)) {
			text = text.replaceAll(`{${name}}`, String(value));
		}
	}
	return text;
}
