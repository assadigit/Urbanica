/**
 * SYNTHETIC FIXTURES — not geographic data (orchestrator/CONTRACTS.md §8).
 *
 * Shape-conformant stand-ins for the six geographic/context datasets so the
 * layer stack, the label hierarchy and the opening camera can be unit-tested
 * and screenshotted before Agent A's and Agent D's real files are accepted.
 * They live here, never under public/data/, and nothing in the runtime imports
 * them: the loaders in src/map/data.ts are fail-closed and have no fallback
 * for these datasets. Screenshots route the /data/* requests to these objects
 * in the browser (see docs/progress/B-MAP-LAYERS.md).
 *
 * Geometry is an axis-aligned grid of rectangles with deliberately irregular
 * spacing — obviously artificial, nothing like a real council area. The
 * smaller cells cluster around the fixture "central city" so the overview has
 * the same crowding problem the real inner-city councils pose for labels. The
 * derived perimeter is traced from the cells themselves (not a bbox), so the
 * perimeter layer is proven to follow the data.
 */
import type { Feature, FeatureCollection, MultiPolygon, Point, Polygon } from "geojson";
import type {
	CentralCityContextProps,
	CentralPrecinctProps,
	LgaProps,
	MetroBoundaryProps,
	StrategicCentreProps,
} from "../../core/contracts";

/** Every fixture feature carries this note (CONTRACTS §8). */
export const FIXTURE_NOTE = "SYNTHETIC FIXTURE — not geographic data";

type Noted<T> = T & { note: string };

/** Grid lines: lng west→east, lat south→north (irregular on purpose). */
const XS = [144.52, 144.66, 144.78, 144.9, 144.99, 145.26, 145.56];
const YS = [-38.26, -38.06, -37.92, -37.82, -37.7, -37.54, -37.34];

/** Cells left out of the grid so the outline is not a rectangle (31 remain). */
const REMOVED = new Set(["0,0", "5,0", "0,5", "5,5", "5,2"]);

const cellKey = (col: number, row: number) => `${col},${row}`;

const rectangle = (
	west: number,
	south: number,
	east: number,
	north: number,
): Polygon["coordinates"] => [
	[
		[west, south],
		[east, south],
		[east, north],
		[west, north],
		[west, south],
	],
];

/** A longer display name for a few cells so wrapping and width are exercised. */
const longNames = new Set(["0,1", "2,5"]);

const lgaName = (index: number, key: string): string =>
	longNames.has(key)
		? `Fixture LGA ${index} With A Longer Name`
		: `Fixture LGA ${String(index).padStart(2, "0")}`;

type Cell = { key: string; col: number; row: number; index: number };

const cells: Cell[] = [];
let index = 0;
for (let row = 0; row < YS.length - 1; row++) {
	for (let col = 0; col < XS.length - 1; col++) {
		const key = cellKey(col, row);
		if (REMOVED.has(key)) continue;
		index += 1;
		cells.push({ key, col, row, index });
	}
}

/**
 * Traces the outline of the occupied cells: every cell edge without an
 * occupied neighbour across it is kept, oriented clockwise, then chained
 * into a ring. Shared edges cancel because neither neighbour emits them.
 */
export function traceGridOutline(
	occupied: Set<string>,
	xs: number[],
	ys: number[],
): number[][] {
	const edges = new Map<string, [number, number][]>();
	const emit = (from: [number, number], to: [number, number]) => {
		const list = edges.get(from.join(",")) ?? [];
		list.push(to);
		edges.set(from.join(","), list);
	};
	const has = (col: number, row: number) => occupied.has(cellKey(col, row));
	for (const key of occupied) {
		const [col, row] = key.split(",").map(Number);
		const west = xs[col];
		const east = xs[col + 1];
		const south = ys[row];
		const north = ys[row + 1];
		// north edge west→east, east edge north→south, south edge east→west,
		// west edge south→north: a clockwise ring in the lng/lat plane
		if (!has(col, row + 1)) emit([west, north], [east, north]);
		if (!has(col + 1, row)) emit([east, north], [east, south]);
		if (!has(col, row - 1)) emit([east, south], [west, south]);
		if (!has(col - 1, row)) emit([west, south], [west, north]);
	}
	const first = edges.keys().next();
	if (first.done) return [];
	const start = first.value.split(",").map(Number) as [number, number];
	const ring: [number, number][] = [start];
	let cursor = start;
	for (let guard = 0; guard < occupied.size * 4 + 1; guard++) {
		const next = edges.get(cursor.join(","))?.[0];
		if (!next) throw new Error("fixture grid outline does not close");
		cursor = next;
		if (cursor[0] === start[0] && cursor[1] === start[1]) break;
		ring.push(cursor);
	}
	ring.push(start);
	return ring;
}

const occupied = new Set(cells.map((cell) => cell.key));
const outline = traceGridOutline(occupied, XS, YS);

const lgaProps = (cell: Cell): Noted<LgaProps> => {
	const code = `f${String(cell.index).padStart(2, "0")}`;
	const name = lgaName(cell.index, cell.key);
	return {
		lgaId: `lga-${code}`,
		lgaCode: code,
		name,
		officialName: `${name} City`,
		sourceName: name.toUpperCase(),
		absCode: code.toUpperCase(),
		pfi: `fixture-pfi-${code}`,
		ufi: null,
		note: FIXTURE_NOTE,
	};
};

/** 31 synthetic council polygons with the full LgaProps schema. */
export const fixtureLgas: FeatureCollection<Polygon, Noted<LgaProps>> = {
	type: "FeatureCollection",
	features: cells.map((cell) => ({
		type: "Feature",
		properties: lgaProps(cell),
		geometry: {
			type: "Polygon",
			coordinates: rectangle(
				XS[cell.col],
				YS[cell.row],
				XS[cell.col + 1],
				YS[cell.row + 1],
			),
		},
	})),
};

/** The derived perimeter of the fixture grid — one feature, traced ring. */
export const fixtureMetroBoundary: FeatureCollection<
	Polygon,
	Noted<MetroBoundaryProps>
> = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: {
				id: "metro-31-lga",
				label: "Synthetic fixture — derived perimeter of 31 fixture areas",
				derivedFrom: "synthetic fixture grid, dissolved",
				lgaCount: 31,
				note: FIXTURE_NOTE,
			},
			geometry: { type: "Polygon", coordinates: [outline] },
		},
	],
};

/** A multipolygon variant (two parts) for geometry-branch coverage. */
export const fixtureMetroBoundaryMulti: FeatureCollection<
	MultiPolygon,
	Noted<MetroBoundaryProps>
> = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: {
				id: "metro-31-lga",
				label: "Synthetic fixture — two-part derived perimeter",
				derivedFrom: "synthetic fixture grid, dissolved",
				lgaCount: 31,
				note: FIXTURE_NOTE,
			},
			geometry: {
				type: "MultiPolygon",
				coordinates: [
					[outline],
					rectangle(146.1, -38.4, 146.3, -38.2),
				],
			},
		},
	],
};

const regionalCell = (
	code: string,
	west: number,
	south: number,
	east: number,
	north: number,
): Feature<Polygon, Noted<LgaProps>> => ({
	type: "Feature",
	properties: {
		lgaId: `lga-${code}`,
		lgaCode: code,
		name: `Fixture Regional ${code.toUpperCase()}`,
		officialName: `Fixture Regional ${code.toUpperCase()} Shire`,
		sourceName: `FIXTURE REGIONAL ${code.toUpperCase()}`,
		absCode: code.toUpperCase(),
		pfi: `fixture-pfi-${code}`,
		ufi: null,
		note: FIXTURE_NOTE,
	},
	geometry: {
		type: "Polygon",
		coordinates: rectangle(west, south, east, north),
	},
});

const SPAN = 0.5;
const third = (from: number, to: number, part: number) =>
	from + ((to - from) / 3) * part;

/** Twelve adjoining regional rectangles (three per side), context only. */
export const fixtureRegionalContext: FeatureCollection<
	Polygon,
	Noted<LgaProps>
> = {
	type: "FeatureCollection",
	features: [
		regionalCell("r01", XS[0] - SPAN, YS[6], XS[0] + SPAN / 2, YS[6] + SPAN),
		regionalCell(
			"r02",
			XS[0] + SPAN / 2,
			YS[6],
			XS[6] - SPAN / 2,
			YS[6] + SPAN,
		),
		regionalCell("r03", XS[6] - SPAN / 2, YS[6], XS[6] + SPAN, YS[6] + SPAN),
		regionalCell("r04", XS[0] - SPAN, YS[0] - SPAN, XS[0] + SPAN / 2, YS[0]),
		regionalCell(
			"r05",
			XS[0] + SPAN / 2,
			YS[0] - SPAN,
			XS[6] - SPAN / 2,
			YS[0],
		),
		regionalCell("r06", XS[6] - SPAN / 2, YS[0] - SPAN, XS[6] + SPAN, YS[0]),
		regionalCell(
			"r07",
			XS[0] - SPAN,
			third(YS[0], YS[6], 0),
			XS[0],
			third(YS[0], YS[6], 1),
		),
		regionalCell(
			"r08",
			XS[0] - SPAN,
			third(YS[0], YS[6], 1),
			XS[0],
			third(YS[0], YS[6], 2),
		),
		regionalCell(
			"r09",
			XS[0] - SPAN,
			third(YS[0], YS[6], 2),
			XS[0],
			third(YS[0], YS[6], 3),
		),
		regionalCell(
			"r10",
			XS[6],
			third(YS[0], YS[6], 0),
			XS[6] + SPAN,
			third(YS[0], YS[6], 1),
		),
		regionalCell(
			"r11",
			XS[6],
			third(YS[0], YS[6], 1),
			XS[6] + SPAN,
			third(YS[0], YS[6], 2),
		),
		regionalCell(
			"r12",
			XS[6],
			third(YS[0], YS[6], 2),
			XS[6] + SPAN,
			third(YS[0], YS[6], 3),
		),
	],
};

/**
 * An L-shaped synthetic central-city polygon inside the smallest grid cell,
 * with a notch so it can never be mistaken for a surveyed boundary.
 */
const centralCityRing: Polygon["coordinates"] = [
	[
		[144.905, -37.905],
		[144.917, -37.905],
		[144.917, -37.899],
		[144.913, -37.899],
		[144.913, -37.895],
		[144.905, -37.895],
		[144.905, -37.905],
	],
];

const centralCityFeature = (
	status: CentralCityContextProps["geometryStatus"],
): Feature<Polygon, Noted<CentralCityContextProps>> => ({
	type: "Feature",
	properties: {
		contextId: `fixture-central-city-${status}`,
		name:
			status === "official_source"
				? "Fixture Central City Core"
				: "Fixture Central City (indicative extent)",
		sourceName: "Synthetic fixture",
		publisher: "Urbanica fixture",
		sourceUrl: "https://example.invalid/fixture",
		retrievedOn: "2026-12-29",
		geometryStatus: status,
		...(status === "indicative_derived"
			? {
					derivationMethod: "drawn by hand for a test",
					positionalUncertaintyM: 500,
				}
			: {}),
		note: FIXTURE_NOTE,
	},
	geometry: { type: "Polygon", coordinates: centralCityRing },
});

/** One official-status polygon: the callout text is its `name`. */
export const fixtureCentralCity: FeatureCollection<
	Polygon,
	Noted<CentralCityContextProps>
> = {
	type: "FeatureCollection",
	features: [centralCityFeature("official_source")],
};

/** The derived variant: exercises `data-geometry-status="indicative_derived"`. */
export const fixtureCentralCityDerived: FeatureCollection<
	Polygon,
	Noted<CentralCityContextProps>
> = {
	type: "FeatureCollection",
	features: [centralCityFeature("indicative_derived")],
};

const CENTRE_LETTERS = "ABCDEFGHIJK";

/** Cell centres (fixture positions, by grid cell) for eleven centres. */
const CENTRE_CELLS: [number, number][] = [
	[3, 2],
	[4, 2],
	[2, 3],
	[1, 3],
	[3, 4],
	[5, 3],
	[1, 1],
	[4, 1],
	[2, 0],
	[0, 2],
	[5, 1],
];

/** Two synthetic centres flagged future (the last two). */
const FUTURE = new Set(["J", "K"]);

/** Eleven synthetic points: one central-city place, ten activity centres. */
export const fixtureStrategicCentres: FeatureCollection<
	Point,
	Noted<StrategicCentreProps>
> = {
	type: "FeatureCollection",
	features: CENTRE_CELLS.map(([col, row], i) => {
		const letter = CENTRE_LETTERS[i];
		const future = FUTURE.has(letter);
		const props: Noted<StrategicCentreProps> = {
			centreId: `fixture-centre-${letter.toLowerCase()}`,
			name: `Fixture Centre ${letter}`,
			placeType: letter === "A" ? "central_city" : "metropolitan_activity_centre",
			status: future ? "future" : "existing",
			source: "Synthetic fixture list v0",
			sourceUrl: "https://example.invalid/fixture",
			retrievedOn: "2026-12-29",
			coordinateMethod: "grid cell centre of a synthetic fixture",
			note: FIXTURE_NOTE,
		};
		return {
			type: "Feature",
			properties: props,
			geometry: {
				type: "Point",
				coordinates: [
					(XS[col] + XS[col + 1]) / 2,
					(YS[row] + YS[row + 1]) / 2,
				],
			},
		};
	}),
};

/** Four synthetic precincts (three polygons, one point) near the centre. */
export const fixtureCentralPrecincts: FeatureCollection<
	Polygon | Point,
	Noted<CentralPrecinctProps>
> = {
	type: "FeatureCollection",
	features: [
		{
			type: "Feature",
			properties: {
				precinctId: "fixture-precinct-1",
				name: "Fixture Precinct One",
				placeType: "local_area",
				designation: "Synthetic fixture plan (adopted)",
				source: "Synthetic fixture",
				sourceUrl: "https://example.invalid/fixture",
				retrievedOn: "2026-12-29",
				geometryStatus: "official_source",
				note: FIXTURE_NOTE,
			},
			geometry: {
				type: "Polygon",
				coordinates: rectangle(144.918, -37.905, 144.926, -37.898),
			},
		},
		{
			type: "Feature",
			properties: {
				precinctId: "fixture-precinct-2",
				name: "Fixture Precinct Two",
				placeType: "urban_renewal_area",
				designation: "Synthetic fixture plan (adopted)",
				source: "Synthetic fixture",
				sourceUrl: "https://example.invalid/fixture",
				retrievedOn: "2026-12-29",
				geometryStatus: "indicative_derived",
				derivationMethod: "drawn by hand for a test",
				positionalUncertaintyM: 250,
				note: FIXTURE_NOTE,
			},
			geometry: {
				type: "Polygon",
				coordinates: rectangle(144.906, -37.896, 144.916, -37.891),
			},
		},
		{
			type: "Feature",
			properties: {
				precinctId: "fixture-precinct-3",
				name: "Fixture Precinct Three",
				placeType: "activity_centre",
				designation: "Synthetic fixture plan (in force)",
				source: "Synthetic fixture",
				sourceUrl: "https://example.invalid/fixture",
				retrievedOn: "2026-12-29",
				geometryStatus: "official_source",
				note: FIXTURE_NOTE,
			},
			geometry: {
				type: "Polygon",
				coordinates: rectangle(144.896, -37.893, 144.904, -37.886),
			},
		},
		{
			type: "Feature",
			properties: {
				precinctId: "fixture-precinct-4",
				name: "Fixture Precinct Four",
				placeType: "other",
				designation: "Synthetic fixture plan (named point only)",
				source: "Synthetic fixture",
				sourceUrl: "https://example.invalid/fixture",
				retrievedOn: "2026-12-29",
				geometryStatus: "indicative_derived",
				derivationMethod: "named point of a synthetic fixture",
				positionalUncertaintyM: 100,
				note: FIXTURE_NOTE,
			},
			geometry: {
				type: "Point",
				coordinates: [144.92, -37.892],
			},
		},
	],
};
