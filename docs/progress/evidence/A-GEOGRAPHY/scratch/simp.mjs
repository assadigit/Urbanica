import { readFileSync } from "node:fs";
import { projectToM, mapshaperRun, maxBoundaryDisplacement, vertexCount, planarAreaM2 } from "/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/a-geography/scripts/data/lib/geo.mjs";
const lgas = JSON.parse(readFileSync("/tmp/geo-audit/audit-lgas.json", "utf8"));
const metro = lgas.features.filter((f) => f.properties.lga_name !== "MITCHELL");
const m = projectToM({ type: "FeatureCollection", features: metro });
const a0 = m.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0), v0 = m.features.reduce((s, f) => s + vertexCount(f.geometry), 0);
// reference union for displacement: dissolve of unsimplified
const cov0 = mapshaperRun({ l: m }, ["-dissolve", "target=l"]);
const settings = [["3%"], ["dp interval=20"], ["dp interval=50"], ["interval=50"], ["resolution=2000"], ["dp resolution=2000"], ["visvalingam interval=50"]];
for (const [s] of settings) {
  const t = Date.now();
  let r;
  try { r = mapshaperRun({ l: m }, ["-simplify", s, "keep-shapes", "target=l"]); } catch (e) { console.log(s, "ERROR", e.message.split("\n").slice(-3).join(" ")); continue; }
  const cov = mapshaperRun({ l: r }, ["-dissolve", "target=l"]);
  const d = maxBoundaryDisplacement(cov.features[0].geometry, cov0.features[0].geometry);
  const a1 = r.features.reduce((s2, f) => s2 + planarAreaM2(f.geometry), 0), v1 = r.features.reduce((s2, f) => s2 + vertexCount(f.geometry), 0);
  console.log(`${s.padEnd(22)} vertices ${v1}/${v0} (${(100*v1/v0).toFixed(1)}%)  max perimeter displacement ${d.metres.toFixed(2)} m  area change ${((a1-a0)/a0*100).toFixed(4)}%  ${(Date.now()-t)} ms`);
}
