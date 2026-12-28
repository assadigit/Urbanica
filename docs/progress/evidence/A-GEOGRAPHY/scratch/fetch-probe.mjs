// Phase-0 probe fetches (scratch; caches raw responses under /tmp/geo-audit).
// Usage: node fetch-probe.mjs lgas | localities
import { writeFileSync } from "node:fs";

const B = "https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Admin/FeatureServer";
const LGAS = "BANYULE,BAYSIDE,BOROONDARA,BRIMBANK,CARDINIA,CASEY,DAREBIN,FRANKSTON,GLEN EIRA,GREATER DANDENONG,HOBSONS BAY,HUME,KINGSTON,KNOX,MANNINGHAM,MARIBYRNONG,MAROONDAH,MELBOURNE,MELTON,MERRI-BEK,MONASH,MOONEE VALLEY,MORNINGTON PENINSULA,NILLUMBIK,PORT PHILLIP,STONNINGTON,WHITEHORSE,WHITTLESEA,WYNDHAM,YARRA,YARRA RANGES,MITCHELL";
const what = process.argv[2];
let url;
if (what === "lgas") {
  const where = `lga_name IN (${LGAS.split(",").map((n) => `'${n.trim()}'`).join(",")})`;
  url = `${B}/9/query?where=${encodeURIComponent(where)}&outFields=OBJECTID,ufi,pfi,lga_code,lga_name,lga_official_name,abs_lga_code,ufi_created&outSR=4326&f=geojson&resultRecordCount=2000`;
} else {
  // legacy bbox expanded by 0.15 deg so the audit sees everything the old build could have excluded
  const e = [144.53 - 0.15, -38.35 - 0.15, 145.55 + 0.15, -37.3 + 0.15];
  const env = { xmin: e[0], ymin: e[1], xmax: e[2], ymax: e[3], spatialReference: { wkid: 4326 } };
  url = `${B}/11/query?where=1%3D1&outFields=OBJECTID,ufi,pfi,locality_name,gazetted_locality_name,vicnames_id,ufi_created&outSR=4326&f=geojson&resultRecordCount=2000&geometry=${encodeURIComponent(JSON.stringify(env))}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects`;
}
console.log("start", new Date().toISOString(), what);
const t = Date.now();
const res = await fetch(url);
const text = await res.text();
console.log("end", new Date().toISOString(), "http", res.status, "bytes", text.length, "secs", ((Date.now() - t) / 1000).toFixed(1));
const j = JSON.parse(text);
console.log("features", j.features?.length, "exceeded", j.properties?.exceededTransferLimit, "error", j.error);
writeFileSync(`/tmp/geo-audit/${what}.geojson`, text);
