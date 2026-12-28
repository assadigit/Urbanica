import { readFileSync } from "node:fs";
import { projectToM, planarAreaM2, mapshaperRun } from "/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/a-geography/scripts/data/lib/geo.mjs";
const lgas = JSON.parse(readFileSync("/tmp/geo-audit/lgas.geojson", "utf8"));
const metro = { type: "FeatureCollection", features: lgas.features.filter((f) => f.properties.lga_name !== "MITCHELL") };
const m = projectToM(metro);
const areas = Object.fromEntries(m.features.map((f) => [f.properties.lga_name, planarAreaM2(f.geometry)]));
const sum = Object.values(areas).reduce((a, b) => a + b, 0);
const d2 = mapshaperRun({ l: m }, ["-dissolve2", "target=l"], { outputs: ["out"] }).out;
const du = planarAreaM2(d2.features[0].geometry);
console.log("sum of 31 LGA areas km2:", (sum / 1e6).toFixed(3), "dissolved km2:", (du / 1e6).toFixed(3), "dissolved - sum (m2):", (du - sum).toFixed(2));
for (const n of ["MELBOURNE", "YARRA RANGES", "MORNINGTON PENINSULA", "PORT PHILLIP", "WYNDHAM", "CARDINIA"]) console.log(n, (areas[n] / 1e6).toFixed(2), "km2");
// Mitchell area (not in coverage) and Shape__Area from the source for a cross-check
const mit = lgas.features.find((f) => f.properties.lga_name === "MITCHELL");
console.log("source fields present on cached LGA features:", Object.keys(mit.properties).join(","));
