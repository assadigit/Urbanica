import { readFileSync } from "node:fs";
import { projectToM, mapshaperRun, maxBoundaryDisplacement, vertexCount, planarAreaM2, unprojectToWgs84 } from "/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/a-geography/scripts/data/lib/geo.mjs";

const lgas = JSON.parse(readFileSync("/tmp/geo-audit/audit-lgas.json", "utf8"));
const metro = lgas.features.filter((f) => f.properties.lga_name !== "MITCHELL");
const m = projectToM({ type: "FeatureCollection", features: metro });
const cov0 = mapshaperRun({ l: m }, ["-dissolve", "target=l"]);
const a0 = m.features.reduce((s, f) => s + planarAreaM2(f.geometry), 0);
const v0 = m.features.reduce((s, f) => s + vertexCount(f.geometry), 0);
const lgaProps = { lgaId: "lga-000", lgaCode: "000", name: "X", officialName: "X", sourceName: "X", absCode: "00000", pfi: "0000000000", ufi: 1 };
console.log("LGAs: vertices", v0);
for (const s of ["dp interval=10", "dp interval=25", "dp interval=50", "dp interval=100"]) {
  const [method, kv] = s.split(" ");
  const r = mapshaperRun({ l: m }, ["-simplify", method, kv, "keep-shapes", "target=l"]);
  const cov = mapshaperRun({ l: r }, ["-dissolve", "target=l"]);
  const d = maxBoundaryDisplacement(cov.features[0].geometry, cov0.features[0].geometry);
  const a1 = r.features.reduce((s2, f) => s2 + planarAreaM2(f.geometry), 0);
  const v1 = r.features.reduce((s2, f) => s2 + vertexCount(f.geometry), 0);
  const feats = r.features.map((f) => ({ type: "Feature", properties: lgaProps, geometry: f.geometry }));
  const w = unprojectToWgs84({ type: "FeatureCollection", features: feats }, 1e-5);
  console.log(`${s.padEnd(16)} vertices ${v1} (${(100 * v1 / v0).toFixed(1)}%)  perimeter displacement ${d.metres.toFixed(2)} m  area ${((a1 - a0) / a0 * 100).toFixed(4)}%  lgas.geojson ~${(JSON.stringify(w).length / 1024).toFixed(0)} KB`);
}

const locs = JSON.parse(readFileSync("/tmp/geo-audit/audit-localities.json", "utf8"));
const lp = projectToM({ type: "FeatureCollection", features: locs.features });
const clipped = mapshaperRun({ loc: lp, cov: cov0 }, ["-clip", "cov.geojson", "target=loc"]);
const kept = clipped.features.filter((f) => planarAreaM2(f.geometry) > 100);
console.log("localities clipped (area>100m2):", kept.length, "vertices", kept.reduce((s, f) => s + vertexCount(f.geometry), 0));
const k0 = { type: "FeatureCollection", features: kept };
const locProps = { suburbId: "x", name: "X", inner: false, localityName: "X", gazettedName: "X", vicnamesId: 100000, pfi: "0000000000", ufi: 1 };
for (const s of ["dp interval=5", "dp interval=10", "dp interval=25", "dp interval=50"]) {
  const [method, kv] = s.split(" ");
  const r = mapshaperRun({ loc: k0 }, ["-simplify", method, kv, "keep-shapes", "target=loc"]);
  let worst = 0, tot0 = 0, tot1 = 0, v1 = 0;
  const byPfi0 = new Map(kept.map((f) => [f.properties.pfi, f.geometry]));
  for (const f of r.features) {
    const g0 = byPfi0.get(f.properties.pfi);
    const d = maxBoundaryDisplacement(f.geometry, g0).metres;
    if (d > worst) worst = d;
    tot0 += planarAreaM2(g0); tot1 += planarAreaM2(f.geometry); v1 += vertexCount(f.geometry);
  }
  const feats = r.features.map((f) => ({ type: "Feature", properties: locProps, geometry: f.geometry }));
  const w = unprojectToWgs84({ type: "FeatureCollection", features: feats }, 1e-5);
  console.log(`${s.padEnd(16)} worst displacement ${worst.toFixed(2)} m  area ${((tot1 - tot0) / tot0 * 100).toFixed(4)}%  vertices ${v1}  suburbs.geojson ~${(JSON.stringify(w).length / 1024).toFixed(0)} KB`);
}
