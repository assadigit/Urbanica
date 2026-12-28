// Scratch: exercise scripts/data/lib/geo.mjs on the cached LGA polygons.
import { readFileSync } from "node:fs";
import {
  bboxOfGeometry, componentCount, geometryProblems, holeCount, mapshaperRun, maxBoundaryDisplacement,
  planarAreaM2, planarPerimeterM, polygonsOf, projectToM, unprojectToWgs84, vertexCount,
} from "/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/a-geography/scripts/data/lib/geo.mjs";

const lgas = JSON.parse(readFileSync("/tmp/geo-audit/lgas.geojson", "utf8"));
const metro = { type: "FeatureCollection", features: lgas.features.filter((f) => f.properties.lga_name !== "MITCHELL") };
console.log("metro LGAs:", metro.features.length, "names:", metro.features.map((f) => f.properties.lga_name).sort().join(","));

let t = Date.now();
const m = projectToM(metro);
console.log("project", Date.now() - t, "ms; sample coords:", JSON.stringify(m.features[0].geometry.coordinates[0][0]));
const back = unprojectToWgs84(m, 1e-5);
console.log('round-tripped features:', back.features.length, 'type:', back.features[0].geometry.type);

t = Date.now();
const d2 = mapshaperRun({ l: m }, ["-dissolve2", "target=l"], { outputs: ["out"] }).out;
console.log("dissolve2", Date.now() - t, "ms; features:", d2.features.length, "type:", d2.features[0].geometry.type, "parts:", componentCount(d2.features[0].geometry), "holes:", holeCount(d2.features[0].geometry), "vertices:", vertexCount(d2.features[0].geometry), "area km2:", (planarAreaM2(d2.features[0].geometry) / 1e6).toFixed(3), "problems:", geometryProblems(d2.features[0].geometry).length);

t = Date.now();
const d1 = mapshaperRun({ l: m }, ["-dissolve", "target=l"], { outputs: ["out"] }).out;
console.log("dissolve ", Date.now() - t, "ms; features:", d1.features.length, "type:", d1.features[0].geometry.type, "parts:", componentCount(d1.features[0].geometry), "holes:", holeCount(d1.features[0].geometry), "vertices:", vertexCount(d1.features[0].geometry), "area km2:", (planarAreaM2(d1.features[0].geometry) / 1e6).toFixed(3), "problems:", geometryProblems(d1.features[0].geometry).length);

const sumLga = metro.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0);
console.log("sum of 31 LGA areas km2:", (sumLga / 1e6).toFixed(3), " dissolved - sum (m2):", (planarAreaM2(d2.features[0].geometry) - sumLga).toFixed(1));

t = Date.now();
const disp = maxBoundaryDisplacement(d2.features[0].geometry, d1.features[0].geometry);
console.log("dissolve2 vs dissolve boundary displacement (m):", disp.metres, "in", Date.now() - t, "ms");
console.log("bbox of dissolve (m):", bboxOfGeometry(d2.features[0].geometry).map((v) => v.toFixed(1)));
// per-LGA problems
let prob = 0;
for (const f of metro.features) { const p = geometryProblems(f.geometry); if (p.length) { prob++; console.log(f.properties.lga_name, p.slice(0, 2)); } }
console.log("LGAs with structural problems:", prob);
console.log("mitchell present in cache:", lgas.features.some((f) => f.properties.lga_name === "MITCHELL"));
