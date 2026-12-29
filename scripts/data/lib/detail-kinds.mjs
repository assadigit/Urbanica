// Classification tables for the detail tile set (orchestrator/CONTRACTS-DETAIL.md §2).
// Imported by build-detail-tiles.mjs (to curate Protomaps features into the
// contract's layers) and by data.test.mjs (to check that nothing outside the
// contract reaches public/data). Plain data and pure functions: no I/O.

/** Tile source layers of the detail set, in drawing order (bottom first). */
export const DETAIL_LAYERS = [
  "water",
  "parks",
  "waterway",
  "roads",
  "rail",
  "stops",
  "landmarks",
  "shopping",
];

/** `kind` values allowed per layer (CONTRACTS-DETAIL §2.2). */
export const DETAIL_KINDS = {
  water: ["water", "river", "lake", "pond", "reservoir", "basin", "canal"],
  parks: ["park", "garden", "playground", "recreation_ground", "golf_course", "nature_reserve", "wood"],
  waterway: ["river", "stream", "canal", "drain"],
  roads: ["freeway", "arterial", "street", "lane", "footpath"],
  rail: ["railway", "tram"],
  stops: ["station", "tram_stop", "bus_stop", "taxi_rank"],
  landmarks: ["museum", "stadium", "gallery", "attraction", "arts_centre", "monument", "university", "hospital", "library", "zoo"],
  shopping: ["market", "fruit_veg", "discount_chain", "op_shop", "chemist", "supermarket"],
};

/** Properties per layer (CONTRACTS-DETAIL §2.2): required ones always, optional ones only when the feature has them. Every value is a string. */
export const DETAIL_PROPERTIES = {
  water: { required: ["kind"], optional: ["name"] },
  parks: { required: ["kind"], optional: ["name"] },
  waterway: { required: ["kind"], optional: ["name"] },
  roads: { required: ["kind"], optional: ["name"] },
  rail: { required: ["kind"], optional: [] },
  stops: { required: ["kind"], optional: ["name"] },
  landmarks: { required: ["class", "name"], optional: [] },
  shopping: { required: ["kind", "name"], optional: ["brand", "pinned"] },
};

/** Mapbox Vector Tile geometry type per layer (CONTRACTS-DETAIL §2.2): 1 Point, 2 LineString, 3 Polygon. */
export const DETAIL_GEOMETRY = { water: 3, parks: 3, waterway: 2, roads: 2, rail: 2, stops: 1, landmarks: 1, shopping: 1 };

/** Layers a zoom-14 tile carries (CONTRACTS-DETAIL §2.1); zoom 15 carries all eight. */
export const DETAIL_ZOOM14_LAYERS = ["water", "parks", "waterway", "roads", "rail", "stops", "landmarks"];

/**
 * Protomaps `roads.kind_detail` (the OpenStreetMap highway value) → road kind.
 * Order matters only for readability; a value appears once.
 */
export const ROAD_KIND_BY_HIGHWAY = {
  // Melbourne's freeways are highway=motorway; highway=trunk marks major arterials that are
  // not freeways (King Street, Kings Way, parts of Nepean Highway)
  motorway: "freeway", motorway_link: "freeway",
  trunk: "arterial", trunk_link: "arterial",
  primary: "arterial", primary_link: "arterial", secondary: "arterial", secondary_link: "arterial",
  tertiary: "arterial", tertiary_link: "arterial",
  residential: "street", unclassified: "street", living_street: "street", pedestrian: "lane", road: "street",
  service: "lane", alley: "lane",
  footway: "footpath", cycleway: "footpath", path: "footpath", sidewalk: "footpath", steps: "footpath",
  crossing: "footpath", track: "footpath", corridor: "footpath", pier: "footpath", bridleway: "footpath",
};

/** Protomaps `pois.kind` → landmark class (CONTRACTS-DETAIL §2.5). */
export const LANDMARK_CLASS_BY_POI = {
  museum: "museum", stadium: "stadium", gallery: "gallery", attraction: "attraction", theme_park: "attraction",
  arts_centre: "arts_centre", monument: "monument", memorial: "monument",
  university: "university", hospital: "hospital", library: "library", zoo: "zoo", aquarium: "zoo",
};

/** Protomaps `pois.kind` → stop kind (CONTRACTS-DETAIL §2.4). `platform` and `stop` are left out on purpose: they duplicate the named stop beside them. */
export const STOP_KIND_BY_POI = {
  station: "station", tram_stop: "tram_stop", bus_stop: "bus_stop", bus_station: "bus_stop", taxi: "taxi_rank",
};

const NOT_SHOP_SUFFIX = /gasoline|fuel|petrol|oil|tire|tyre|pharmacy|optical|hearing|travel|insurance|car wash/i;
/** Protomaps `pois.kind` → shopping kind before chain names are applied (§2.6). */
export const SHOP_KIND_BY_POI = {
  marketplace: "market", greengrocer: "fruit_veg",
  variety_store: "discount_chain", wholesale: "discount_chain",
  charity: "op_shop", second_hand: "op_shop",
  pharmacy: "chemist",
  supermarket: "supermarket",
};

/** Protomaps `landuse.kind` values that are small parks for this round (§2.3). */
export const PARK_LANDUSE_KINDS=[
  "park", "garden", "playground", "recreation_ground", "golf_course", "nature_reserve", "wood",
];

/** Protomaps `water.kind` values kept (swimming pools are dropped) and `waterway.kind` values kept. */
export const WATER_KINDS=["water", "river", "lake", "pond", "reservoir", "basin", "canal"];
export const WATERWAY_KINDS=["river", "stream", "canal", "drain"];

/**
 * Classifies one Protomaps `roads` feature. Returns the contract kind or
 * null when the feature is not drawn (service areas, raceways, rail yards).
 */
export function roadKind(properties) {
  const kind = properties.kind;
  const detail = String(properties.kind_detail ?? "");
  if (kind === "rail") return null; // rail has its own layer
  if (kind === "path" && detail === "alley") return "lane";
  return ROAD_KIND_BY_HIGHWAY[detail] ?? null;
}

/** Rail features: `railway` or `tram`; yard tracks, spurs and crossovers are dropped. */
export function railKind(properties) {
  if (properties.kind !== "rail") return null;
  if (properties.service) return null; // spur, siding, crossover, yard
  return properties.kind_detail === "tram" ? "tram" : properties.kind_detail === "rail" ? "railway" : null;
}

/**
 * The shopping kind of a Protomaps poi. A name that matches a configured
 * chain wins over the shop tag (Panda Mart is tagged as a hardware store,
 * Kmart as a department store), otherwise the table decides; a
 * `department_store` that is not a configured chain is not affordable
 * shopping and returns null.
 */
export function shoppingKind(
  properties,
  chainNames,
) {
  const name = String(properties.name ?? "").trim();
  const lower = name.toLowerCase();
  // exact name, or the chain followed by a qualifier ("Kmart Chadstone"); a
  // chain's fuel, pharmacy or optical outlet is not discount shopping
  const brand =
    chainNames.find((chain) => {
      const c = chain.toLowerCase();
      if (lower === c) return true;
      return lower.startsWith(`${c} `) && !NOT_SHOP_SUFFIX.test(lower.slice(c.length));
    }) ?? null;
  if (brand) return { kind: "discount_chain", brand };
  const kind = SHOP_KIND_BY_POI[String(properties.kind)];
  if (kind) return { kind, brand: null };
  return null;
}

/** The landmark class of a Protomaps poi, or null. */
export function landmarkClass(properties) {
  return LANDMARK_CLASS_BY_POI[String(properties.kind)] ?? null;
}

/** The stop kind of a Protomaps poi, or null. */
export function stopKind(properties) {
  return STOP_KIND_BY_POI[String(properties.kind)] ?? null;
}
