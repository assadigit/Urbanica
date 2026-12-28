// Build every public/data file: suburbs -> water -> parks -> street tiles -> stations -> landmarks.
// Run: node scripts/data/build-all.mjs [--only suburbs|water|parks|streets|stations|landmarks]
// Knobs: config/city.json (sources, thresholds, simplification, tile zooms).
const step = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
const steps = {
  suburbs: "build-suburbs.mjs",
  water: "build-water.mjs",
  parks: "build-parks.mjs",
  streets: "build-streets.mjs",
  stations: "build-stations.mjs",
  landmarks: "build-landmarks.mjs",
};
for (const [name, file] of Object.entries(steps)) {
  if (step && step !== name) continue;
  console.log(`\n=== ${name} ===`);
  await import(`./${file}`);
}
console.log("\nAll requested data files built.");
