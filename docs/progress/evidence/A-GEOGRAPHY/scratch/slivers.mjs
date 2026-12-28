import { readFileSync } from "node:fs";
import { projectToM, mapshaperRun, planarAreaM2, planarPerimeterM, polygonsOf, bboxOfGeometry } from "/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/a-geography/scripts/data/lib/geo.mjs";
const lgas = JSON.parse(readFileSync("/tmp/geo-audit/audit-lgas.json", "utf8"));
const locs = JSON.parse(readFileSync("/tmp/geo-audit/audit-localities.json", "utf8"));
const metro = lgas.features.filter((f) => f.properties.lga_name !== "MITCHELL");
const pm = projectToM({ type: "FeatureCollection", features: metro });
const cov = mapshaperRun({ l: pm }, ["-dissolve", "target=l"]);
const partial = ["BEVERIDGE","WALLAN","GISBORNE","CLONBINANE","CASTELLA","PHEASANT CREEK","JERICHO","LOCH VALLEY","GENTLE ANNIE","GISBORNE SOUTH","BALLIANG EAST","POINT WILSON","COIMADAI","RIDDELLS CREEK","MARYSVILLE","NARBETHONG","LONGWARRY NORTH","LITTLE RIVER","KINGLAKE","CLARKEFIELD","NYORA","TOOLANGI","PARWAN","BLIND BIGHT","MOUNT ELIZA","TOOLERN VALE","PEARCEDALE","CANNONS CREEK","WARNEET","WERRIBEE SOUTH","COCOROC","LANG LANG","MODELLA","HEATH HILL","LONGWARRY","MATLOCK","TOORONGO","KINGLAKE WEST"];
const want = new Set(partial);
const sel = locs.features.filter((f) => want.has(f.properties.locality_name));
const lp = projectToM({ type: "FeatureCollection", features: sel });
const clipped = mapshaperRun({ loc: lp, cov }, ["-clip", "cov.geojson", "target=loc"]);
const wgs = { type: "FeatureCollection", features: clipped.features };
// which LGA does each clipped part sit in? erase each LGA in turn is expensive; use point-in-polygon of a vertex
const rows = [];
for (const f of clipped.features) {
  const a = planarAreaM2(f.geometry), p = planarPerimeterM(f.geometry);
  const parts = polygonsOf(f.geometry);
  const full = planarAreaM2(lp.features.find((x) => x.properties.pfi === f.properties.pfi).geometry);
  // largest part
  const partAreas = parts.map((q) => Math.abs(q.outer.reduce((s, c, i, r) => i ? s + r[i-1][0]*c[1] - c[0]*r[i-1][1] : s, 0) / 2));
  const b = bboxOfGeometry(f.geometry);
  rows.push({ name: f.properties.locality_name, parts: parts.length, areaM2: +a.toFixed(1), perimM: +p.toFixed(1), widthM: +(2 * a / p).toFixed(2), pctInside: +(100 * a / full).toFixed(2), largestPartM2: +Math.max(...partAreas).toFixed(1), bboxKm: [(b[2]-b[0]/1).toFixed(2), 0], extentM: [Math.round(b[2]-b[0]), Math.round(b[3]-b[1])] });
}
rows.sort((x, y) => x.areaM2 - y.areaM2);
console.table(rows);
