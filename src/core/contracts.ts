import { z } from "zod";
export const TILES = ["lifestyle","affordability","areaType","transport","knownFor","essentials"] as const;
const words = (n: number) => z.string().refine((s) => s.trim().split(/\s+/).length <= n, `max ${n} words`);
export const field = (n: number) => z.discriminatedUnion("status", [
  z.object({ status: z.literal("placeholder") }),
  z.object({ status: z.enum(["draft","verified"]), value: words(n), source: z.url(), date: z.iso.date() }),
]);
export const suburbContent = z.object({
  suburbId: z.string(),
  guideLine: field(15),
  tiles: z.object(Object.fromEntries(TILES.map((k) => [k, field(4)])) as Record<(typeof TILES)[number], ReturnType<typeof field>>),
});
export type SuburbContent = z.infer<typeof suburbContent>;
/** `public/data/rent.json` — the Homes Victoria moving annual median rent (docs/PLAN.md §4.1).
 * `date` is the last day of the quarter the moving year ends in; `measure` is
 * `all-dwellings`, or `2-bedroom-flat` when the report has no all-dwellings column.
 * A suburb with too few rentals is left out entirely (a missing value is never
 * written as zero); `count` is present only when the report gives one. */
export const rentData = z.object({
  date: z.iso.date(),
  measure: z.enum(["all-dwellings", "2-bedroom-flat"]),
  source: z.url().refine((s) => s.startsWith("https://"), "source must be an https URL"),
  publisher: z.string(),
  licence: z.string(),
  generated: z.iso.datetime(),
  suburbs: z.record(
    z.string(),
    z.object({
      median: z.number().positive(),
      count: z.number().positive().optional(),
      /** Rent ratio to metro Melbourne (metro = 100) for the report row this
       * suburb's figure comes from — how the area's rent compares, independent
       * of inflation. Present only when the pipeline computes it. */
      index: z.number().positive().optional(),
    }),
  ),
});
export type RentData = z.infer<typeof rentData>;
/**
 * properties of each polygon in public/data/suburbs.geojson.
 * `suburbId`, `name` and `inner` are the original contract (unchanged). The
 * source identity fields were added by the geographic-integrity contract
 * (orchestrator/CONTRACTS.md §3.1): they are required on the real file and
 * optional here only so the stand-in sample geometry still type-checks.
 */
export type SuburbProps = {
  suburbId: string;
  name: string;
  inner: boolean;
  /** Vicmap `locality_name` exactly as published (upper case) */
  localityName?: string;
  /** Vicmap `gazetted_locality_name`; null when the source gives none */
  gazettedName?: string | null;
  /** Vicnames identifier of the bounded locality (Vicmap `vicnames_id`) */
  vicnamesId?: number | null;
  /** Vicmap persistent feature identifier */
  pfi?: string | null;
  /** Vicmap unique feature identifier at retrieval time */
  ufi?: number | null;
};
/** properties of each polygon in public/data/lgas.geojson and regional-context-lgas.geojson (orchestrator/CONTRACTS.md §3.2) */
export type LgaProps = {
  /** `"lga-" + lgaCode`, e.g. "lga-343" — the stable key for labels and tests */
  lgaId: string;
  /** Vicmap `lga_code` (three digits) */
  lgaCode: string;
  /** display name: "Melbourne", "Merri-bek", "Yarra Ranges" (CONTRACTS §3.2 naming rule) */
  name: string;
  /** "Melbourne City", "Yarra Ranges Shire" */
  officialName: string;
  /** Vicmap `lga_name` exactly as published (upper case) */
  sourceName: string;
  /** ABS LGA code */
  absCode: string;
  /** Vicmap persistent feature identifier */
  pfi: string;
  /** Vicmap unique feature identifier at retrieval time */
  ufi: number | null;
};
/** the single feature in public/data/metro-boundary.geojson (CONTRACTS §3.3) */
export type MetroBoundaryProps = {
  id: "metro-31-lga";
  label: string;
  derivedFrom: string;
  lgaCount: number;
};
/** public/data/central-city-context.geojson (CONTRACTS §4.1) */
export type CentralCityContextProps = {
  contextId: string;
  /** the displayed callout text, e.g. "Hoddle Grid (CBD core)" */
  name: string;
  sourceName: string;
  publisher: string;
  sourceUrl: string;
  schemeClause?: string;
  mapVersion?: string;
  /** YYYY-MM-DD */
  retrievedOn: string;
  geometryStatus: "official_source" | "indicative_derived";
  derivationMethod?: string;
  positionalUncertaintyM?: number;
};
/** public/data/strategic-centres.geojson points (CONTRACTS §4.2) */
export type StrategicCentreProps = {
  centreId: string;
  name: string;
  placeType: "central_city" | "metropolitan_activity_centre";
  status: "existing" | "future";
  source: string;
  sourceUrl: string;
  sourceDate?: string;
  /** YYYY-MM-DD */
  retrievedOn: string;
  coordinateMethod: string;
  positionalUncertaintyM?: number;
};
/** public/data/central-precincts.geojson (CONTRACTS §4.3) */
export type CentralPrecinctProps = {
  precinctId: string;
  name: string;
  placeType: "local_area" | "urban_renewal_area" | "activity_centre" | "other";
  designation: string;
  source: string;
  sourceUrl: string;
  sourceDate?: string;
  /** YYYY-MM-DD */
  retrievedOn: string;
  geometryStatus: "official_source" | "indicative_derived";
  derivationMethod?: string;
  positionalUncertaintyM?: number;
};
/** public/data/metadata.json — the build provenance summary (CONTRACTS §3.5); only the keys the UI reads are typed */
export type BuildMetadata = {
  boundaryDefinitionId: string;
  /** ISO 8601 UTC */
  generatedAt: string;
  lgaCount: number;
  counts: Record<string, number>;
  qa: { status: "pass" | "fail"; [key: string]: unknown };
  [key: string]: unknown;
};
/**
 * Map detail everywhere (orchestrator/CONTRACTS-DETAIL.md). `bounds` is
 * [west, south, east, north] from public/data/detail.json; the source's
 * tiles are 14 and 15 only and zoom 16 overzooms them.
 */
export type DetailTiles = {
	/** URL template through the urbanica-tiles protocol, e.g. urbanica-tiles://detail/{z}/{x}/{y}.pbf */
	template: string;
	bounds: [number, number, number, number];
	minzoom: number;
	maxzoom: number;
	/** the source layers the set carries (detail.json layers) */
	layers: string[];
};
/** public/data/detail.json — only the keys the map and the gates read are typed */
export type DetailMeta = {
	bounds: [number, number, number, number];
	minzoom: number;
	maxzoom: number;
	layers: string[];
	tiles: number;
	bytes: number;
	largestTileBytes: number;
	counts: Record<string, number>;
	/** ISO 8601 UTC */
	generated: string;
	source: Record<string, unknown>;
	fixture: boolean;
};
export type TransitMode = "train" | "tram" | "bus";
/** properties of each feature in public/data/transit/{train,tram,bus}-lines.geojson (CONTRACTS-DETAIL §3.2) */
export type TransitLineProps = {
	id: string;
	name: string;
	mode: TransitMode;
	/** "vline" lines are drawn dashed */
	operator: "metro" | "vline" | "ptv";
	routes: string[];
};
/** one entry of public/data/shopping.json places (CONTRACTS-DETAIL §4; the Round 4 retail kinds extend the union) */
export type ShoppingPlace = {
	id: string;
	kind:
		| "market"
		| "fruit_veg"
		| "discount_chain"
		| "op_shop"
		| "chemist"
		| "supermarket"
		| "cheap_eats"
		| "budget_supermarket"
		| "discount_chemist"
		| "middle_east_grocer"
		| "iranian_grocer"
		| "printing"
		| "bicycle_shop";
	name: string;
	brand: string | null;
	lng: number;
	lat: number;
	pinned: boolean;
};
/** one entry of public/data/services.json places (CONTRACTS-DETAIL §4, Round 4) */
export type ServicePlace = {
	id: string;
	kind: "medical_centre" | "bank" | "community_centre" | "budget_gym" | "aquatic_centre" | "government_service";
	name: string;
	lng: number;
	lat: number;
	pinned: boolean;
};
export const DATA = {
	detail: "/data/detail",
	detailMeta: "/data/detail.json",
	transit: "/data/transit",
	transitMeta: "/data/transit/transit.json",
	shopping: "/data/shopping.json",
	services: "/data/services.json",
	searchIndex: "/data/search-index.json",
  suburbs: "/data/suburbs.geojson",
  lgas: "/data/lgas.geojson",
  metroBoundary: "/data/metro-boundary.geojson",
  regionalContextLgas: "/data/regional-context-lgas.geojson",
  centralCityContext: "/data/central-city-context.geojson",
  strategicCentres: "/data/strategic-centres.geojson",
  centralPrecincts: "/data/central-precincts.geojson",
  metadata: "/data/metadata.json",
  water: "/data/water.geojson",
  parks: "/data/parks.geojson",
  streets: "/data/streets",
  stations: "/data/stations.geojson",
  rent: "/data/rent.json",
} as const;
