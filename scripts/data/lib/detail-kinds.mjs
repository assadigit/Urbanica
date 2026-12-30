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
  // Round 4 (the newcomer round): z15-only point layers
  "services",
  "facilities",
];

/** `kind` values allowed per layer (CONTRACTS-DETAIL §2.2). */
export const DETAIL_KINDS = {
  water: ["water", "river", "lake", "pond", "reservoir", "basin", "canal"],
  parks: ["park", "garden", "playground", "recreation_ground", "golf_course", "nature_reserve", "wood", "beach"],
  waterway: ["river", "stream", "canal", "drain"],
  roads: ["freeway", "arterial", "street", "lane", "footpath"],
  rail: ["railway", "tram"],
  stops: ["station", "tram_stop", "bus_stop", "taxi_rank"],
  landmarks: ["museum", "stadium", "gallery", "attraction", "arts_centre", "monument", "university", "hospital", "library", "zoo"],
  shopping: [
    "market", "fruit_veg", "discount_chain", "op_shop", "chemist", "supermarket",
    // Round 4 (the newcomer round): practical, money-saving retail
    "cheap_eats", "budget_supermarket", "discount_chemist", "middle_east_grocer",
    "iranian_grocer", "printing", "bicycle_shop",
  ],
  services: ["medical_centre", "bank", "community_centre", "budget_gym", "aquatic_centre", "government_service"],
  facilities: ["bbq", "outdoor_gym", "bicycle_repair", "picnic_site"],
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
  // Round 4: services are the landmarks pattern (a name is required — they
  // are looked up, not browsed); facilities are the stops pattern (a name is
  // optional — most BBQs and outdoor gyms are nameless)
  services: { required: ["kind", "name"], optional: ["pinned"] },
  facilities: { required: ["kind"], optional: ["name"] },
};

/** Mapbox Vector Tile geometry type per layer (CONTRACTS-DETAIL §2.2): 1 Point, 2 LineString, 3 Polygon. */
export const DETAIL_GEOMETRY = { water: 3, parks: 3, waterway: 2, roads: 2, rail: 2, stops: 1, landmarks: 1, shopping: 1, services: 1, facilities: 1 };

/** Layers a zoom-14 tile carries (CONTRACTS-DETAIL §2.1); zoom 15 carries all ten. Services and facilities draw from zoom 15 only (§6). */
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
/**
 * Op-shop chains are religious and community organisations whose name also
 * heads schools, churches and parishes — "St Vincent de Paul Primary School"
 * and "Salvation Army Church" are real false positives of the 30 December
 * 2026 build. A chain match on a name that names a place of worship or a
 * school is not a shop. (A genuine church-run thrift store — "Hills Church
 * Op Shop" — reaches the layer through its shop=charity tag, not the chain
 * list, so the guard costs nothing.)
 */
const NOT_OP_SHOP_PLACE = /school|college|kindergarten|childcare|parish|cathedral|chapel|church/i;
/** Protomaps `pois.kind` → shopping kind before chain names are applied (§2.6). */
export const SHOP_KIND_BY_POI = {
  marketplace: "market", greengrocer: "fruit_veg",
  variety_store: "discount_chain", wholesale: "discount_chain",
  charity: "op_shop", second_hand: "op_shop",
  pharmacy: "chemist",
  supermarket: "supermarket",
};

/**
 * A name is named for a chain when it equals the chain, or the chain is
 * followed by a qualifier ("Kmart Chadstone"); a chain's fuel, pharmacy or
 * optical outlet is not shopping (§2.8). The same helper serves the discount
 * chains, the op-shop chains (§2.8, the Round 4 list — Vinnies and Salvos
 * outlets are tagged variety_store and would otherwise read as discount
 * chains) and the budget-supermarket and discount-chemist brands.
 */
export const namedForChain = (name, chain) => {
  const lower = name.toLowerCase();
  const c = chain.toLowerCase();
  if (lower === c) return true;
  return lower.startsWith(`${c} `) && !NOT_SHOP_SUFFIX.test(lower.slice(c.length));
};

/**
 * The Iranian name pattern (Round 4 workstream C): every keyword matched with
 * word boundaries, so "Iran" never matches "Ironman 4x4", "Flatiron" or
 * "Clothing And Ironing" (all real false positives from the 30 December 2026
 * scan). "Saffron" is deliberately absent — Thai Saffron and Golden Saffron
 * Indian are real shops — it lives only in the curated list.
 */
export const iranianNamePattern = (keywords) =>
  new RegExp(`\\b(${keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");

/** Protomaps `landuse.kind` values that are small parks for this round (§2.3); Round 4 adds `beach` (natural=beach polygons, drawn with a sand fill). */
export const PARK_LANDUSE_KINDS=[
  "park", "garden", "playground", "recreation_ground", "golf_course", "nature_reserve", "wood", "beach",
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
 * The shopping kind of a Protomaps poi (Round 4: the full newcomer order).
 * Name matches always win over the shop tag — Panda Mart is tagged a hardware
 * store, Kmart a department store, a Vinnies outlet a variety store — and the
 * curated kinds come before the generic table so an ALDI is a budget
 * supermarket, never a plain one:
 *
 *   1. a configured discount chain (§2.8)          → discount_chain + brand
 *   2. a configured op-shop chain (Vinnies, Salvos…) → op_shop
 *   3. an Iranian name on a grocer-kind poi          → iranian_grocer (workstream C:
 *      word-boundary pattern; wins over the Middle-Eastern rule)
 *   4. a Middle-Eastern keyword on a grocer-kind poi → middle_east_grocer
 *   5. a budget-supermarket brand on a supermarket   → budget_supermarket + brand
 *   6. a discount-chemist brand on a pharmacy        → discount_chemist + brand
 *   7. fast food and food courts                     → cheap_eats
 *   8. copy shops, print shops, or any poi named for
 *      a printing brand (Officeworks)                → printing
 *   9. bicycle shops                                 → bicycle_shop
 *  10. the §2.8 table (market, fruit_veg, …)
 *
 * A `department_store` that is not a configured chain is not affordable
 * shopping and returns null, as before.
 */
export function shoppingKind(properties, shopping = {}) {
  const name = String(properties.name ?? "").trim();
  const lower = name.toLowerCase();
  const chains = (shopping.chains ?? []).map((c) => (typeof c === "string" ? c : c.name));
  const brand = chains.find((chain) => namedForChain(lower, chain)) ?? null;
  if (brand) return { kind: "discount_chain", brand };
  const opShop = NOT_OP_SHOP_PLACE.test(name)
    ? null
    : (shopping.opShopChains ?? []).find((chain) => namedForChain(lower, chain)) ?? null;
  if (opShop) return { kind: "op_shop", brand: null };
  const poiKind = String(properties.kind);
  const grocerKinds = shopping.meGrocers?.poiKinds ?? [];
  if (name && grocerKinds.includes(poiKind) && shopping.iranian?.keywords?.length) {
    if (iranianNamePattern(shopping.iranian.keywords).test(name)) return { kind: "iranian_grocer", brand: null };
  }
  if (name && grocerKinds.includes(poiKind) && shopping.meGrocers) {
    const keywords = shopping.meGrocers.keywords ?? [];
    const negatives = shopping.meGrocers.negatives ?? [];
    if (keywords.some((k) => lower.includes(k.toLowerCase())) && !negatives.some((n) => lower.includes(n.toLowerCase()))) {
      return { kind: "middle_east_grocer", brand: null };
    }
  }
  const budget = (shopping.budgetSupermarkets ?? []).find((chain) => namedForChain(lower, chain)) ?? null;
  if (budget && poiKind === "supermarket") return { kind: "budget_supermarket", brand: budget };
  const chemist = (shopping.discountChemists ?? []).find((chain) => namedForChain(lower, chain)) ?? null;
  if (chemist && poiKind === "pharmacy") return { kind: "discount_chemist", brand: chemist };
  if ((shopping.cheapEats?.poiKinds ?? []).includes(poiKind)) return { kind: "cheap_eats", brand: null };
  const printingKinds = shopping.printing?.poiKinds ?? [];
  const printingBrands = shopping.printing?.brands ?? [];
  if (printingKinds.includes(poiKind) || printingBrands.some((b) => namedForChain(lower, b))) {
    return { kind: "printing", brand: null };
  }
  if ((shopping.bicycle?.poiKinds ?? []).includes(poiKind)) return { kind: "bicycle_shop", brand: null };
  const kind = SHOP_KIND_BY_POI[poiKind];
  if (kind) return { kind, brand: null };
  return null;
}

/** The landmark class of a Protomaps poi, or null. */
export function landmarkClass(properties) {
  return LANDMARK_CLASS_BY_POI[String(properties.kind)] ?? null;
}

/**
 * The service kind of a Protomaps poi (CONTRACTS-DETAIL §2.2, Round 4), or
 * null. Services are named places a newcomer looks up: medical centres and
 * GPs (clinic, doctors), banks, community centres and neighbourhood houses
 * (community_centre, social_centre), the budget gym chains (a name match on
 * fitness_centre — the tiles carry no brand attribute), and aquatic centres
 * (sports_centre whose kind_detail names swimming — kind_detail is the one
 * attribute richer than expected). A poi without a name is not a service.
 * Government service sites cannot come from the tiles at all (the Protomaps
 * pois layer carries no offices) — they are curated through
 * `config.services.pinned` (§2.7) with kind `government_service`.
 */
export function servicesKind(properties, services = {}) {
  const name = String(properties.name ?? "").trim();
  if (!name) return null;
  const poiKind = String(properties.kind);
  if (poiKind === "clinic" || poiKind === "doctors") return "medical_centre";
  if (poiKind === "bank") return "bank";
  if (poiKind === "community_centre" || poiKind === "social_centre") return "community_centre";
  if (poiKind === "fitness_centre") {
    const gym = (services.gymChains ?? []).some((chain) => namedForChain(name.toLowerCase(), chain));
    if (gym) return "budget_gym";
    return null;
  }
  if (poiKind === "sports_centre") {
    const detail = String(properties.kind_detail ?? "");
    const sports = services.aquaticSports ?? ["swimming"];
    if (sports.some((sport) => detail.includes(sport))) return "aquatic_centre";
    return null;
  }
  return null;
}

/**
 * The free-facility kind of a Protomaps poi (CONTRACTS-DETAIL §2.2, Round
 * 4), or null. Facilities are nameless dots: public BBQs, outdoor gyms
 * (fitness stations), bicycle repair stations and picnic sites. A name is
 * carried when the poi has one (a picnic ground may be named) but is never
 * drawn.
 */
export function facilitiesKind(properties, facilities = {}) {
  const poiKind = String(properties.kind);
  const byKind = facilities.poiKinds ?? {
    bbq: ["bbq"],
    outdoor_gym: ["fitness_station"],
    bicycle_repair: ["bicycle_repair_station"],
    picnic_site: ["picnic_site"],
  };
  for (const [kind, poiKinds] of Object.entries(byKind)) {
    if (poiKinds.includes(poiKind)) return kind;
  }
  return null;
}

/** The stop kind of a Protomaps poi, or null. */
export function stopKind(properties) {
  return STOP_KIND_BY_POI[String(properties.kind)] ?? null;
}
