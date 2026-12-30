// Build every public/data file: geography -> water -> parks -> stations -> landmarks
// -> detail tiles + shopping index -> search index -> transit lines -> shopping sprite.
// Run: node scripts/data/build-all.mjs [--only geography|water|parks|stations|landmarks|detail|search|transit|sprite]
// ("suburbs" is accepted as an alias of "geography": the step builds suburbs.geojson and the
// LGA, perimeter, regional-context, metadata and QA products the later steps clip against.)
// Knobs: config/city.json (sources, thresholds, simplification, tile zooms, kind lists, budgets).
const ALIASES = { suburbs: "geography" };
const step = process.argv.includes("--only") ? (ALIASES[process.argv[process.argv.indexOf("--only") + 1]] ?? process.argv[process.argv.indexOf("--only") + 1]) : null;
const steps = {
  geography: "build-geography.mjs",
  water: "build-water.mjs",
  parks: "build-parks.mjs",
  stations: "build-stations.mjs",
  landmarks: "build-landmarks.mjs",
  detail: "build-detail-tiles.mjs",
  search: "build-search-index.mjs",
  transit: "build-transit.mjs",
  sprite: "build-shopping-sprite.mjs",
};
for (const [name, file] of Object.entries(steps)) {
  if (step && step !== name) continue;
  console.log(`\n=== ${name} ===`);
  await import(`./${file}`);
}
console.log("\nAll requested data files built.");
