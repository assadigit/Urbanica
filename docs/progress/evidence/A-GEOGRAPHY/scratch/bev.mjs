import { readFileSync } from "node:fs";
import { projectToM, mapshaperRun, planarAreaM2, bboxOfGeometry } from "/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/a-geography/scripts/data/lib/geo.mjs";
const lgas = JSON.parse(readFileSync("/tmp/geo-audit/audit-lgas.json", "utf8"));
const locs = JSON.parse(readFileSync("/tmp/geo-audit/audit-localities.json", "utf8"));
const bev = locs.features.find((f) => f.properties.locality_name === "BEVERIDGE");
const full = planarAreaM2(projectToM({ type: "FeatureCollection", features: [bev] }).features[0].geometry);
console.log("BEVERIDGE full area km2:", (full / 1e6).toFixed(3), "bbox:", bboxOfGeometry(bev.geometry).map((v) => v.toFixed(4)));
for (const name of ["HUME", "WHITTLESEA", "MITCHELL", "MERNDA" ]) {
  const lga = lgas.features.find((f) => f.properties.lga_name === name);
  if (!lga) continue;
  const r = mapshaperRun({ loc: projectToM({ type: "FeatureCollection", features: [bev] }), l: projectToM({ type: "FeatureCollection", features: [lga] }) }, ["-clip", "l.geojson", "target=loc"]);
  const a = r.features.length ? planarAreaM2(r.features[0].geometry) : 0;
  const b = r.features.length ? bboxOfGeometry(r.features[0].geometry).map((v) => v.toFixed(4)) : null;
  console.log(`BEVERIDGE ∩ ${name}: ${(a / 1e6).toFixed(3)} km2 (${(100 * a / full).toFixed(1)}%)`, b ? `lon ${b[0]}..${b[2]} lat ${b[1]}..${b[3]}` : "");
}
console.log("MITCHELL LGA bbox:", bboxOfGeometry(lgas.features.find((f) => f.properties.lga_name === "MITCHELL").geometry).map((v) => v.toFixed(4)));
console.log("HUME LGA bbox:", bboxOfGeometry(lgas.features.find((f) => f.properties.lga_name === "HUME").geometry).map((v) => v.toFixed(4)));
// which localities does the Mitchell LGA contain (by name) near Beveridge?
const mit = projectToM({ type: "FeatureCollection", features: [lgas.features.find((f) => f.properties.lga_name === "MITCHELL")] });
const near = locs.features.filter((f) => { const b = bboxOfGeometry(f.geometry); return b[1] < -37.3 && b[3] > -37.6 && b[0] < 145.1 && b[2] > 144.8; });
const r = mapshaperRun({ loc: projectToM({ type: "FeatureCollection", features: near }), m: mit }, ["-clip", "m.geojson", "target=loc"]);
const mf = projectToM({ type: "FeatureCollection", features: near });
console.log("localities overlapping MITCHELL (share of locality inside Mitchell):");
for (const f of r.features) { const a = planarAreaM2(f.geometry); const fa = planarAreaM2(mf.features.find((x) => x.properties.pfi === f.properties.pfi).geometry); if (a > 0) console.log("  ", f.properties.locality_name.padEnd(16), (a / 1e6).toFixed(3), "km2 of", (fa / 1e6).toFixed(3), `(${(100 * a / fa).toFixed(1)}%)`); }
