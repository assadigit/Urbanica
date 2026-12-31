/**
 * Node-side reader for the committed detail-tile fixture
 * (tests/fixtures/detail-tiles/, orchestrator-owned — contract
 * orchestrator/CONTRACTS-DETAIL.md §1/§8). The e2e gates decode the same
 * bytes the browser fetches, so every pixel assertion samples a place
 * whose content is known from the data: a freeway segment that exists in
 * the tiles, an isolated laneway, a station point, a small park.
 *
 * The tiles are Mapbox Vector Tile v2 (extent 4096, uncompressed — a gzip
 * magic is still honoured defensively); @mapbox/vector-tile decodes them
 * and converts to GeoJSON with toGeoJSON(z, x, y).
 *
 * This module never writes and never imports src/** — the fixture is read
 * exactly as committed.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VectorTile } from "@mapbox/vector-tile";
import Protobuf from "pbf";
import type { Feature, FeatureCollection, LineString, Point, Polygon, MultiPolygon, Position } from "geojson";

/** tests/lib → repository root */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
/** the fixture root (CONTRACTS-DETAIL §8) */
export const FIXTURE_DIR = path.join(ROOT, "tests", "fixtures", "detail-tiles");

export type TileName = { z: number; x: number; y: number };

/** Web-Mercator tile of a coordinate at a zoom (floor semantics). */
export const tileOf = ([lng, lat]: Position, z: number): TileName => {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { z, x: Math.min(Math.max(x, 0), n - 1), y: Math.min(Math.max(y, 0), n - 1) };
};

/** Web-Mercator XYZ tile centre in lng/lat. */
export const tileCentre = ({ z, x, y }: TileName): [number, number] => [
  ((x + 0.5) / 2 ** z) * 360 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))) * 180) / Math.PI,
];

/** Reads a fixture tile and returns its layers, or null when absent (the missing-tile path). */
export const readTile = (name: TileName): Record<string, ReturnType<VectorTile["layer"]>> | null => {
  const file = path.join(FIXTURE_DIR, "detail", String(name.z), String(name.x), `${name.y}.pbf`);
  if (!existsSync(file)) return null;
  const raw = readFileSync(file);
  if (raw.length === 0) return {}; // the zero-byte empty tile: no layers
  const data = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
  const tile = new VectorTile(new Protobuf(data));
  const layers: Record<string, ReturnType<VectorTile["layer"]>> = {};
  for (const layerName of Object.keys(tile.layers)) layers[layerName] = tile.layers[layerName];
  return layers;
};

type RawFeature = {
  kind: string;
  kindDetail?: string;
  name?: string;
  minZoom?: number;
  geometry: Position[][];
};

const layerFeatures = (tile: TileName, layerName: string): RawFeature[] => {
  const layers = readTile(tile);
  const layer = layers?.[layerName];
  if (!layer) return [];
  const out: RawFeature[] = [];
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    const geo = feature.toGeoJSON(tile.x, tile.y, tile.z) as Feature;
    const props = (feature.properties ?? {}) as Record<string, unknown>;
    const rings: Position[][] = [];
    if (geo.geometry?.type === "LineString") rings.push(geo.geometry.coordinates as Position[]);
    else if (geo.geometry?.type === "MultiLineString")
      for (const line of geo.geometry.coordinates as Position[][]) rings.push(line);
    else if (geo.geometry?.type === "Polygon")
      for (const ring of geo.geometry.coordinates as Position[][]) rings.push(ring);
    else if (geo.geometry?.type === "MultiPolygon")
      for (const polygon of geo.geometry.coordinates as Position[][][])
        for (const ring of polygon) rings.push(ring);
    else if (geo.geometry?.type === "Point") rings.push([geo.geometry.coordinates as Position]);
    out.push({
      kind: String(props.kind ?? ""),
      kindDetail: typeof props.kind_detail === "string" ? props.kind_detail : undefined,
      name: typeof props.name === "string" ? props.name : undefined,
      minZoom: typeof props.min_zoom === "number" ? props.min_zoom : undefined,
      geometry: rings,
    });
  }
  return out;
};

/** Every .pbf tile in the fixture. */
export const fixtureTiles = (): TileName[] => {
  const out: TileName[] = [];
  const detailDir = path.join(FIXTURE_DIR, "detail");
  if (!existsSync(detailDir)) return out;
  for (const z of readdirSync(detailDir)) {
    for (const x of readdirSync(path.join(detailDir, z))) {
      for (const file of readdirSync(path.join(detailDir, z, x))) {
        if (file.endsWith(".pbf")) out.push({ z: Number(z), x: Number(x), y: Number(file.replace(".pbf", "")) });
      }
    }
  }
  return out;
};

export type RoadFeature = RawFeature & {
  kind: string;
  kindDetail?: string;
  name?: string;
  lines: Position[][];
};

/** The contract's road classes (CONTRACTS-DETAIL §4 road layer filters). */
export type RoadClass = "highway" | "arterial" | "street" | "lane" | "footpath" | "rail" | "tram";

export const roadClassOf = (road: { kind: string; kindDetail?: string }): RoadClass | null => {
  const laneDetails = new Set(["service", "alley", "laneway", "parking_aisle", "driveway"]);
  switch (road.kind) {
    case "highway":
      return "highway";
    case "major_road":
      return "arterial";
    case "minor_road":
      return road.kindDetail && laneDetails.has(road.kindDetail) ? "lane" : "street";
    case "path":
      return "footpath";
    case "rail":
      return road.kindDetail === "tram" ? "tram" : "rail";
    default:
      return null;
  }
};

/** All roads features of the fixture (merged across tiles; duplicates per tile edge are fine). */
export const fixtureRoads = (): RoadFeature[] => {
  const out: RoadFeature[] = [];
  for (const tile of fixtureTiles()) {
    for (const feature of layerFeatures(tile, "roads")) {
      const cls = roadClassOf(feature);
      if (cls === null) continue;
      out.push({ ...feature, lines: feature.geometry });
    }
  }
  return out;
};

export type PoiFeature = { kind: string; name?: string; minZoom?: number; point: Position };

/** All pois features of the fixture (stations, stops, taxi, landmarks, shops). */
export const fixturePois = (): PoiFeature[] => {
  const out: PoiFeature[] = [];
  for (const tile of fixtureTiles()) {
    for (const feature of layerFeatures(tile, "pois")) {
      const point = feature.geometry.flat()[0];
      if (point) out.push({ kind: feature.kind, name: feature.name, minZoom: feature.minZoom, point });
    }
  }
  return out;
};

export type AreaFeature = { kind: string; name?: string; rings: Position[][] };

/** The landuse layer (small parks) and the water layer. */
export const fixtureAreas = (layer: "landuse" | "water"): AreaFeature[] => {
  const out: AreaFeature[] = [];
  for (const tile of fixtureTiles()) {
    for (const feature of layerFeatures(tile, layer)) {
      if (feature.geometry.length > 0) out.push({ kind: feature.kind, name: feature.name, rings: feature.geometry });
    }
  }
  return out;
};

/** The fixture's detail.json metadata (the shape of src/core/contracts.ts detailTilesMeta). */
export const fixtureDetailMeta = (): {
  bounds: [number, number, number, number];
  minzoom: number;
  maxzoom: number;
  tiles: number;
} => JSON.parse(readFileSync(path.join(FIXTURE_DIR, "detail.json"), "utf8"));

/** The fixture's affordable-shopping index (CONTRACTS-DETAIL §2). */
export const fixtureShopping = (): {
  generated: string;
  categories: string[];
  stores: { category: string; chain: string | null; name: string; kind: string; lng: number; lat: number; suburb: string }[];
} => JSON.parse(readFileSync(path.join(FIXTURE_DIR, "shopping.json"), "utf8"));

/** A transit line-file cut-out of the fixture. */
export const fixtureTransit = (mode: "train" | "tram" | "bus"): FeatureCollection =>
  JSON.parse(readFileSync(path.join(FIXTURE_DIR, "transit", `${mode}-lines.geojson`), "utf8")) as FeatureCollection;

/** Point-in-polygon on a single ring. */
const inRing = (p: Position, ring: Position[]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** True when the point lies inside any ring of the area (holes ignored — good enough for park sampling). */
export const pointInArea = (p: Position, area: AreaFeature): boolean => area.rings.some((ring) => inRing(p, ring));

/** Great-circle-ish distance in metres (equirectangular, exact enough at city scale). */
export const distanceM = (a: Position, b: Position): number => {
  const scale = 111_320 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * scale, (a[1] - b[1]) * 110_574);
};

export type { Feature, FeatureCollection, LineString, Point, Polygon, MultiPolygon, Position };
