#!/usr/bin/env node
// Count Web-Mercator tiles that touch the Urbanica metropolitan boundary, per zoom.
// Usage: node count-metro-tiles.mjs <metro-boundary.geojson> [zmin zmax]
// Scanline method: for every tile row and S sample latitudes, find where the
// polygon's edges cross that latitude and mark the tiles the spans run through.
// Pure geometry maths on a plain GeoJSON polygon (parsed with JSON.parse only).
import { readFileSync } from "node:fs";

const file = process.argv[2];
const zmin = Number(process.argv[3] ?? 12);
const zmax = Number(process.argv[4] ?? 17);
const geo = JSON.parse(readFileSync(file, "utf8"));

const rings = [];
const collect = (geom) => {
  if (geom.type === "Polygon") rings.push(geom.coordinates[0]);
  else if (geom.type === "MultiPolygon") for (const p of geom.coordinates) rings.push(p[0]);
  else if (geom.type === "GeometryCollection") for (const g of geom.geometries) collect(g);
};
if (geo.type === "FeatureCollection") for (const f of geo.features) collect(f.geometry);
else collect(geo.geometry ?? geo);

const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const latToY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
const yToLat = (y, z) => {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(Math.sinh(n));
};

let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
let vertices = 0;
for (const ring of rings)
  for (const [x, y] of ring) {
    vertices++;
    if (x < minLon) minLon = x;
    if (x > maxLon) maxLon = x;
    if (y < minLat) minLat = y;
    if (y > maxLat) maxLat = y;
  }
console.log(`rings: ${rings.length}, vertices: ${vertices}; bbox ${minLon.toFixed(3)},${minLat.toFixed(3)} -> ${maxLon.toFixed(3)},${maxLat.toFixed(3)}`);

// crossing lons of every edge with a latitude (even-odd rule over all outer rings)
const crossings = (lat) => {
  const xs = [];
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat) xs.push(((xj - xi) * (lat - yi)) / (yj - yi) + xi);
    }
  return xs.sort((a, b) => a - b);
};

const S = 4; // sample latitudes per tile row
const rows = [];
for (let z = zmin; z <= zmax; z++) {
  const x0 = Math.floor(lonToX(minLon, z)), x1 = Math.floor(lonToX(maxLon, z));
  const y0 = Math.floor(latToY(maxLat, z)), y1 = Math.floor(latToY(minLat, z));
  const touched = new Set();
  for (let y = y0; y <= y1; y++)
    for (let s = 0; s < S; s++) {
      const lat = yToLat(y + (s + 0.5) / S, z);
      const xs = crossings(lat);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.floor(lonToX(xs[k], z)), b = Math.floor(lonToX(xs[k + 1], z));
        for (let x = a; x <= b; x++) touched.add(`${x}/${y}`);
      }
    }
  rows.push({ z, bboxTiles: (x1 - x0 + 1) * (y1 - y0 + 1), metroTiles: touched.size });
}
console.log("zoom  tiles-in-bbox  tiles-touching-metro");
for (const r of rows) console.log(String(r.z).padStart(4), String(r.bboxTiles).padStart(15), String(r.metroTiles).padStart(22));
for (const [a, b] of [[13, 15], [14, 15], [14, 16], [13, 16], [14, 17]]) {
  const sum = rows.filter((r) => r.z >= a && r.z <= b).reduce((s, r) => s + r.metroTiles, 0);
  console.log(`sum z${a}-z${b}: ${sum}`);
}
