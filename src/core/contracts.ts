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
    }),
  ),
});
export type RentData = z.infer<typeof rentData>;
/** properties of each polygon in public/data/suburbs.geojson */
export type SuburbProps = { suburbId: string; name: string; inner: boolean };
export const DATA = { suburbs: "/data/suburbs.geojson", water: "/data/water.geojson", parks: "/data/parks.geojson", streets: "/data/streets", stations: "/data/stations.geojson", rent: "/data/rent.json" } as const;
