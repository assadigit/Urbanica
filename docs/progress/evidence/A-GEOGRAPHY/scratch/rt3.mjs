import { readFileSync } from "node:fs";
import { projectToM, mapshaperRun, CRS, maxBoundaryDisplacement } from "/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/a-geography/scripts/data/lib/geo.mjs";
const lgas = JSON.parse(readFileSync("/tmp/geo-audit/lgas.geojson", "utf8"));
const metro = { type: "FeatureCollection", features: lgas.features.filter((f) => f.properties.lga_name !== "MITCHELL") };
const m = projectToM(metro);
const count = (g) => { let n = 0; const w = (c) => { if (typeof c[0] === "number") n++; else c.forEach(w); }; w(g.coordinates); return n; };
for (const precision of [undefined, 1e-5]) {
  const back = mapshaperRun({ l: m }, ["-proj", "wgs84", "from", CRS.proj4, "target=l"], { outputs: ["out"], outOpts: precision ? { precision } : {} }).out;
  const mBack = projectToM(back);
  let worst = 0, cntDiff = 0, dropped = 0;
  for (let i = 0; i < metro.features.length; i++) {
    const a = m.features[i].geometry, b = mBack.features[i].geometry;
    if (count(a) !== count(b)) { cntDiff++; dropped += count(a) - count(b); }
    // boundary displacement between original (projected) and round-tripped (projected) geometry, metres
    const d = maxBoundaryDisplacement(a, b).metres;
    worst = Math.max(worst, d);
  }
  console.log(`precision=${precision}: LGAs with fewer vertices ${cntDiff} (total dropped ${dropped}); max boundary displacement original vs round-tripped (m): ${worst.toFixed(4)}`);
}
