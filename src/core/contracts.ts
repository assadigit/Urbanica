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
/** `public/data/detail.json` — metadata of the zoom 14–15 detail tile set
 * (orchestrator/CONTRACTS-DETAIL.md §1), written by `scripts/data/build-detail-tiles.mjs`.
 * `tiles` is the number of `.pbf` files under `public/data/detail/`, `bytes` their
 * total and `largestTileBytes` the largest of them. The fixture copy under
 * `tests/fixtures/detail-tiles/detail.json` describes the fixture's tiles with
 * the same shape. */
export const detailTilesMeta = z.object({
  bounds: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .refine(
      ([west, south, east, north]) => west < east && south < north,
      "bounds must be [west, south, east, north] with west < east and south < north",
    ),
  minzoom: z.literal(14),
  maxzoom: z.literal(15),
  layers: z.array(z.string()),
  tiles: z.number().int().positive(),
  bytes: z.number().int().positive(),
  largestTileBytes: z.number().int().positive(),
  generated: z.iso.datetime(),
  source: z.object({
    name: z.string(),
    url: z.url(),
    dataDate: z.iso.date(),
    licence: z.string(),
  }),
  buildScript: z.string(),
});
export type DetailTilesMeta = z.infer<typeof detailTilesMeta>;
/** `public/data/transit/transit.json` — the GTFS build record (CONTRACTS-DETAIL §3):
 * when the line files were built and from which GTFS release. */
export const transitMeta = z.object({
  generated: z.iso.datetime(),
  /** the GTFS release the line files were built from (date or version string) */
  gtfsRelease: z.string(),
  licence: z.string(),
  counts: z.object({ train: z.number().int(), tram: z.number().int(), bus: z.number().int() }),
});
export type TransitMeta = z.infer<typeof transitMeta>;
/** one store of `public/data/shopping.json` (CONTRACTS-DETAIL §2): the
 * affordable-shopping index written by the tile build. `chain` is null for
 * independents; the owner-named chains and the pinned markets are ordinary
 * entries whose presence the data tests require. */
export const shoppingStore = z.object({
  category: z.string(),
  chain: z.string().nullable(),
  name: z.string(),
  kind: z.string(),
  lng: z.number(),
  lat: z.number(),
  suburb: z.string(),
  /** the pinned markets and any owner-pinned place (contract §2: the build
   * injects `shopping.pinned`; Agent A exposes it per store — optional so the
   * layer's name-list stand-in keeps validating until the flag lands). */
  pinned: z.boolean().optional(),
});
export const shoppingIndex = z.object({
  generated: z.iso.datetime(),
  categories: z.array(z.string()),
  stores: z.array(shoppingStore),
});
export type ShoppingIndex = z.infer<typeof shoppingIndex>;
/** one place of `public/data/newcomer.json` (docs/ROUND-4-NEWCOMER-PLACES.md):
 * the curated newcomer index — the Round 4 enrichment layer over the
 * established set. The shape is the shopping store's exactly, so a future
 * merge into the shopping index is mechanical; every entry is a curated
 * pin (chain null, pinned true) with its source recorded in the config. */
export const newcomerPlace = z.object({
  category: z.string(),
  chain: z.string().nullable(),
  name: z.string(),
  kind: z.string(),
  lng: z.number(),
  lat: z.number(),
  suburb: z.string(),
  pinned: z.boolean(),
});
export const newcomerIndex = z.object({
  generated: z.iso.datetime(),
  categories: z.array(z.string()),
  places: z.array(newcomerPlace),
});
export type NewcomerIndex = z.infer<typeof newcomerIndex>;
/** one place of `public/data/services.json` (Round 4, the REQUEST-1 port):
 * the everyday-services index — medical centres, banks, community centres,
 * budget gyms and aquatic centres derived from the detail tile build's
 * source scan. The shape is the shopping store's exactly (chain null and
 * pinned false throughout: the curated government service sites stay in
 * newcomer.json, drawn by the newcomer layer). */
export const servicePlace = z.object({
	category: z.string(),
	chain: z.string().nullable(),
	name: z.string(),
	kind: z.string(),
	lng: z.number(),
	lat: z.number(),
	suburb: z.string(),
	pinned: z.boolean(),
});
export const servicesIndex = z.object({
	generated: z.iso.datetime(),
	categories: z.array(z.string()),
	places: z.array(servicePlace),
});
export type ServicesIndex = z.infer<typeof servicesIndex>;
export const DATA = {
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
  rent: "/data/rent.json",
  /** detail tiles root; tiles live at `${detail}/{z}/{x}/{y}.pbf`, fetched through
   * the `urbanica-tiles` protocol (CONTRACTS-DETAIL §4) */
  detail: "/data/detail",
  detailJson: "/data/detail.json",
  transitTrain: "/data/transit/train-lines.geojson",
  transitTram: "/data/transit/tram-lines.geojson",
  transitBus: "/data/transit/bus-lines.geojson",
  transitJson: "/data/transit/transit.json",
  shopping: "/data/shopping.json",
  /** the curated newcomer places (Round 4 enrichment layer): 46 verified
   * Iranian groceries and government service centres, each with its source
   * recorded in config/city.json → newcomer; loaded lazily from the camera
   * like the shopping index, never on the opening view */
  newcomer: "/data/newcomer.json",
  /** the everyday-services index (Round 4, the REQUEST-1 port): medical
   * centres, banks, community centres, budget gyms and aquatic centres
   * derived from the tile build's source scan; loaded lazily from the camera
   * while the services overlay is on, never on the opening view */
  services: "/data/services.json",
  /** MapLibre sprite base for the shopping brand logos: `shopping.json` + `shopping.png`
   * and `shopping@2x.{json,png}` (CONTRACTS-DETAIL §9); MapLibre appends the extensions */
  shoppingSprite: "/sprites/shopping",
  /** the searchable index of every named map feature (orchestrator/CONTRACTS-DETAIL §14),
   * fetched on the first search focus only — never on the opening view */
  searchIndex: "/data/search-index.json",
  /** the curated Melbourne landmarks (illustrated markers + tap cards);
   * loaded non-blocking by src/features/landmarks.ts, never on the
   * opening view's critical path */
  landmarks: "/data/landmarks.json",
} as const;
