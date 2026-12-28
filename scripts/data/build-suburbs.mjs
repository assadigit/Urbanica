// Thin alias: the locality build is now the geographic build (build-geography.mjs),
// which also produces lgas.geojson, metro-boundary.geojson, regional-context-lgas.geojson,
// metadata.json and qa-report.json. Kept so older commands and docs keep working.
// Run: node scripts/data/build-geography.mjs
await import("./build-geography.mjs");
