// Build public/data/landmarks.geojson: landmark points of the CBD and
// Southbank (PLAN section 4.4; no map layer consumes the file yet — it is
// prepared for a later round). Repeatable: all knobs in config/city.json.
// Run: node scripts/data/build-landmarks.mjs
//
// Pipeline: OSM main API /map in the same grid and with the same politeness
//           as the stations build -> features matching the ordered
//           config.landmarks.classRules (first rule wins; specific classes
//           before the generic attraction rule) -> nodes as points, ways as
//           centroids -> railway=station excluded (stations have their own
//           layer) -> keep points inside the box -> collapse same-name
//           same-class features within dedupRadiusM (a site mapped as node
//           and way, or as several sections) -> keep the best-known places
//           (wikidata tag first), cap at maxFeatures
//           -> public/data/landmarks.geojson, properties {name, class,
//           wikidata?}. Same source and licence as the street tiles and the
//           stations (OpenStreetMap, ODbL).
import { CONFIG, log, writeJson, fetchWithRetry, sleep, centroidOfPolygon, parseOsmXml } from "./lib/shared.mjs";

const landmarks = CONFIG.landmarks;
const [xmin, ymin, xmax, ymax] = landmarks.bboxWgs84;
const { cols, rows } = landmarks.osmGrid;

// 1. grid fetch of OSM XML cells (same grid, same sleeps as the stations build)
const cellW = (xmax - xmin) / cols;
const cellH = (ymax - ymin) / rows;
const cells = [];
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    cells.push([xmin + c * cellW, ymin + r * cellH, xmin + (c + 1) * cellW, ymin + (r + 1) * cellH]);
  }
}
const candidates = new Map(); // dedup key `${kind}${id}` -> candidate
let excludedByTag = 0;
let droppedShortWays = 0;
for (const cell of cells) {
  const url = `${landmarks.osmApi}?bbox=${cell.join(",")}`;
  log("fetching OSM cell", url);
  const res = await fetchWithRetry(url, { headers: { "User-Agent": CONFIG.userAgent }, tries: 3, waitMs: 30000 });
  const { nodes, nodeTags, ways } = parseOsmXml(await res.text());
  const consider = (kind, id, tags, point, nodeCount) => {
    if (!tags.name) return;
    if (Object.entries(landmarks.excludeTags).some(([tag, values]) => values.includes(tags[tag]))) {
      excludedByTag++;
      return;
    }
    const cls = classify(tags);
    if (!cls) return;
    candidates.set(`${kind}${id}`, {
      name: tags.name,
      cls,
      wikidata: tags.wikidata ?? null,
      wikipedia: tags.wikipedia ?? null,
      point,
      nodeCount,
      kind,
      id,
    });
  };
  for (const [id, tags] of nodeTags) consider("n", id, tags, nodes.get(id), 0);
  for (const way of ways) {
    const nds = way.nds.map((id) => nodes.get(id));
    if (nds.some((p) => !p) || nds.length < landmarks.minNodesPerWay) {
      if (classify(way.tags) && way.tags.name) droppedShortWays++;
      continue;
    }
    consider("w", way.id, way.tags, centroidOfPolygon([nds]), nds.length);
  }
  await sleep(1200); // be polite to the OSM API
}
log(`landmark candidates: ${candidates.size} (excluded by tag: ${excludedByTag}, short ways skipped: ${droppedShortWays})`);

// 2. keep points inside the box (a way returned by a cell can stick out)
const inside = [...candidates.values()].filter((f) => {
  const [lon, lat] = f.point;
  return lon >= xmin && lon <= xmax && lat >= ymin && lat <= ymax;
});
log(`candidates inside the box: ${inside.length}`);

// 3. collapse same-name same-class features closer than dedupRadiusM
//    (node + way of the same site, or a market mapped as several sections);
//    prefer the wikidata-tagged one, then the larger footprint, then the
//    older OSM id — deterministic between runs
const mPerDegLat = 111132;
const mPerDegLon = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
const distanceM = (a, b) =>
  Math.hypot((a[0] - b[0]) * mPerDegLon((a[1] + b[1]) / 2), (a[1] - b[1]) * mPerDegLat);
const preference = (a, b) =>
  (b.wikidata ? 1 : 0) - (a.wikidata ? 1 : 0) ||
  b.nodeCount - a.nodeCount ||
  a.id.localeCompare(b.id, "en", { numeric: true });
const deduped = [];
for (const candidate of inside.sort(preference)) {
  const clash = deduped.some(
    (kept) => kept.name === candidate.name && kept.cls === candidate.cls && distanceM(kept.point, candidate.point) < landmarks.dedupRadiusM,
  );
  if (!clash) deduped.push(candidate);
}
log(`after same-site dedup: ${deduped.length}`);

// 4. keep the best-known places, cap at maxFeatures. Ranking, most to least
//    keepable: promoted names (the headliners OSM carries no wikidata for),
//    then the ordered rankTags (wikidata first, wikipedia next — a linked
//    article is the same notability signal), then name for determinism.
const promoted = new Set(landmarks.promoteNames);
const tagRank = (a, b) => {
  for (const tag of landmarks.rankTags) {
    const cmp = (b[tag] ? 1 : 0) - (a[tag] ? 1 : 0);
    if (cmp) return cmp;
  }
  return 0;
};
const ranked = deduped
  .sort(
    (a, b) =>
      Number(promoted.has(b.name)) - Number(promoted.has(a.name)) ||
      tagRank(a, b) ||
      a.name.localeCompare(b.name),
  )
  .slice(0, landmarks.maxFeatures);
const cut = deduped.length - ranked.length;
const missingPromoted = landmarks.promoteNames.filter((name) => !ranked.some((f) => f.name === name));
if (missingPromoted.length) {
  throw new Error(`promoted landmarks missing from the OSM data or renamed: ${missingPromoted.join(", ")}`);
}
log(`kept ${ranked.length} (best-known first; ${cut} cut by the ${landmarks.maxFeatures}-feature cap)`);

// 5. write (coordinates rounded to the project's ~1 m precision, sorted by
//    name so the file is stable between runs)
const round = (v) => Number((Math.round(v / CONFIG.simplify.precision) * CONFIG.simplify.precision).toFixed(5));
const features = [...ranked]
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((f) => ({
    type: "Feature",
    properties: { name: f.name, class: f.cls, ...(f.wikidata ? { wikidata: f.wikidata } : {}) },
    geometry: { type: "Point", coordinates: [round(f.point[0]), round(f.point[1])] },
  }));
if (!features.length) throw new Error("no landmark features produced — check the OSM data or config.landmarks");
const out = writeJson("public/data/landmarks.geojson", { type: "FeatureCollection", features });
log(`wrote ${out} (${features.length} landmarks)`);
for (const f of features) log("landmark:", f.properties.class.padEnd(15), f.properties.name, f.properties.wikidata ?? "");

// the first classRule whose tag set the feature carries wins (ordered array:
// specific classes before the generic attraction rule)
function classify(tags) {
  for (const rule of landmarks.classRules) {
    const entries = Object.entries(rule.tags);
    if (entries.length && entries.every(([tag, values]) => values.includes(tags[tag]))) return rule.class;
  }
  return null;
}
