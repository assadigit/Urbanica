/**
 * Planar geometry helpers for the product gates in tests/*.test.ts.
 *
 * Deliberately dependency-free (the repository has no geometry library
 * besides the mapshaper CLI) and independent of scripts/data/** so the
 * gates re-derive what they check: point-in-polygon, areas, bounding
 * boxes and distances are computed here from the shipped files alone.
 * All functions treat coordinates as WGS84 [longitude, latitude] and
 * convert to metres with a local equirectangular projection, which is
 * accurate to well under 0.1 % for the ~100 km spans of metropolitan
 * Melbourne.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type Position = [number, number];

/** Repository root (tests/lib → repo). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Reads and parses a repository file. A missing file is a test FAILURE
 * with a precise message, never a skip: the gates must go red while a
 * producer's product has not landed (orchestrator/CONTRACTS.md §1,
 * "no stand-in exists for the new files").
 */
export const readJsonFile = <T = unknown>(relativePath: string): T => {
  const full = path.join(ROOT, relativePath);
  try {
    return JSON.parse(readFileSync(full, "utf8")) as T;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "ENOENT") {
      throw new Error(
        `${relativePath} is missing — a required data product (orchestrator/CONTRACTS.md §1); the build must ship it before release`,
      );
    }
    throw new Error(`${relativePath} is not valid JSON: ${(error as Error).message}`);
  }
};

export const exists = (relativePath: string): boolean => {
  try {
    readFileSync(path.join(ROOT, relativePath));
    return true;
  } catch {
    return false;
  }
};

/** Every ring of a Polygon or MultiPolygon as `{ outer, holes }` parts. */
export type Part = { outer: Position[]; holes: Position[][] };

export const partsOf = (geometry: { type: string; coordinates: unknown }): Part[] => {
  if (geometry.type === "Polygon") {
    const rings = geometry.coordinates as Position[][];
    return [{ outer: rings[0] ?? [], holes: rings.slice(1) }];
  }
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates as Position[][][]).map((rings) => ({
      outer: rings[0] ?? [],
      holes: rings.slice(1),
    }));
  }
  return [];
};

/** All positions of a geometry (every ring, outer and inner). */
export const verticesOf = (geometry: { type: string; coordinates: unknown }): Position[] => {
  if (geometry.type === "Point") return [geometry.coordinates as Position];
  const out: Position[] = [];
  for (const part of partsOf(geometry as { type: string; coordinates: unknown })) {
    out.push(...part.outer);
    for (const hole of part.holes) out.push(...hole);
  }
  return out;
};

export type BBox = [number, number, number, number];

export const bboxOfPositions = (positions: Position[]): BBox => {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [x, y] of positions) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
};

export const bboxOf = (geometry: { type: string; coordinates: unknown }): BBox =>
  bboxOfPositions(verticesOf(geometry));

/** Ray casting; a point exactly on an edge is indeterminate (callers add a tolerance). */
export const pointInRing = ([x, y]: Position, ring: Position[]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const pointInPart = (point: Position, part: Part): boolean =>
  pointInRing(point, part.outer) && !part.holes.some((hole) => pointInRing(point, hole));

/** Inside any part of a Polygon/MultiPolygon (holes respected). */
export const pointInGeometry = (point: Position, geometry: { type: string; coordinates: unknown }): boolean =>
  partsOf(geometry).some((part) => pointInPart(point, part));

/** Metres per degree at a latitude (local equirectangular approximation). */
export const metresPerDegree = (lat: number): { x: number; y: number } => ({
  x: 111_320 * Math.cos((lat * Math.PI) / 180),
  y: 110_574,
});

/** Distance in metres from a point to a segment, both in degrees. */
const distanceToSegmentM = (p: Position, a: Position, b: Position): number => {
  const scale = metresPerDegree((a[1] + b[1] + p[1]) / 3);
  const px = p[0] * scale.x;
  const py = p[1] * scale.y;
  const ax = a[0] * scale.x;
  const ay = a[1] * scale.y;
  const bx = b[0] * scale.x;
  const by = b[1] * scale.y;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** Distance in metres from a point to the nearest boundary of a geometry (0 when inside). */
export const distanceToBoundaryM = (point: Position, geometry: { type: string; coordinates: unknown }): number => {
  let best = Number.POSITIVE_INFINITY;
  for (const part of partsOf(geometry)) {
    for (const ring of [part.outer, ...part.holes]) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const d = distanceToSegmentM(point, ring[j], ring[i]);
        if (d < best) best = d;
      }
    }
  }
  return best;
};

/**
 * Inside the geometry, or within `toleranceM` of its boundary. Clipped
 * features share the perimeter's edge and display simplification moves
 * shared edges by a few tens of metres, so "on the boundary" needs a
 * metric tolerance rather than exact point-in-polygon.
 */
export const isInsideOrNear = (
  point: Position,
  geometry: { type: string; coordinates: unknown },
  toleranceM: number,
): boolean => {
  if (pointInGeometry(point, geometry)) return true;
  return distanceToBoundaryM(point, geometry) <= toleranceM;
};

/** Planar area in m² (shoelace on a local equirectangular projection; holes subtracted). */
export const areaM2 = (geometry: { type: string; coordinates: unknown }): number => {
  const [minX, minY, , maxY] = bboxOf(geometry);
  const scale = metresPerDegree((minY + maxY) / 2);
  const shoelace = (ring: Position[]): number => {
    let sum = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      sum += (ring[j][0] - minX) * scale.x * (ring[i][1] - minY) * scale.y;
      sum -= (ring[i][0] - minX) * scale.x * (ring[j][1] - minY) * scale.y;
    }
    return Math.abs(sum) / 2;
  };
  let total = 0;
  for (const part of partsOf(geometry)) {
    total += shoelace(part.outer);
    for (const hole of part.holes) total -= shoelace(hole);
  }
  return total;
};

/** Area-weighted centroid (shoelace) of a single ring; the ring's first vertex for degenerate rings. */
export const ringCentroid = (ring: Position[]): Position => {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    area += cross;
    cx += (ring[j][0] + ring[i][0]) * cross;
    cy += (ring[j][1] + ring[i][1]) * cross;
  }
  if (area === 0) return ring[0] ?? [Number.NaN, Number.NaN];
  return [cx / (3 * area), cy / (3 * area)];
};

/**
 * A representative interior point: the centroid of the largest part.
 * Falls back to that part's first vertex when the centroid lands in a
 * hole or concavity of its own part (the point must be inside the part).
 */
export const interiorPoint = (geometry: { type: string; coordinates: unknown }): Position | null => {
  const parts = partsOf(geometry).filter((part) => part.outer.length >= 3);
  if (parts.length === 0) return null;
  const largest = parts.reduce((best, part) => (areaM2({ type: "Polygon", coordinates: [part.outer, ...part.holes] }) > areaM2({ type: "Polygon", coordinates: [best.outer, ...best.holes] }) ? part : best));
  const centroid = ringCentroid(largest.outer);
  if (pointInPart(centroid, largest)) return centroid;
  // concave / multipart: scan vertices for one strictly inside, else the first vertex
  for (const vertex of largest.outer) if (pointInPart(vertex, largest)) return vertex;
  return largest.outer[0] ?? null;
};

/** CONTRACTS §3.2 display-name rule: first letter of each whitespace-separated word, hyphen parts untouched. */
export const displayLgaName = (source: string): string =>
  source
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");

/** The unchanged locality `name` rule (scripts/data legacy): capitalise after start, whitespace or hyphen. */
export const displayLocalityName = (source: string): string =>
  source.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_m, prefix: string, letter: string) => prefix + letter.toUpperCase());

/** The unchanged `suburbId` rule: lower-case, non-alphanumerics → "-", trimmed. */
export const localitySlug = (source: string): string =>
  source.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const isHttpsUrl = (value: unknown): value is string => {
  if (typeof value !== "string" || value === "") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date in YYYY-MM-DD form (not just a pattern match). */
export const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

export const isSlug = (value: unknown): value is string => typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

/** Every object reachable in a JSON value (depth-first), including the root. */
export const objectsIn = (value: unknown): Record<string, unknown>[] => {
  const out: Record<string, unknown>[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node && typeof node === "object") {
      out.push(node as Record<string, unknown>);
      for (const child of Object.values(node as Record<string, unknown>)) walk(child);
    }
  };
  walk(value);
  return out;
};

/** True when some key anywhere in the value (any depth) matches the pattern. */
export const hasKeyMatching = (value: unknown, pattern: RegExp): boolean => {
  const walk = (node: unknown): boolean => {
    if (Array.isArray(node)) return node.some(walk);
    if (node && typeof node === "object") {
      for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
        if (pattern.test(key)) return true;
        if (walk(child)) return true;
      }
    }
    return false;
  };
  return walk(value);
};
