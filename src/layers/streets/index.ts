/**
 * Streets layer: CBD and Southbank street detail only (docs/SPEC.md),
 * fading in from zoom 14 so the opening overview stays calm. White
 * casings over a soft gray centre line give the classic readable street
 * look.
 *
 * Two source shapes are supported: Agent B's vector tiles
 * (public/data/streets/{z}/{x}/{y}.pbf + metadata.json — see
 * src/map/data.ts `StreetTiles`) and a plain GeoJSON collection (the
 * sample stand-in). `bounds` stays on the tile source so no tile is ever
 * requested outside the CBD box (the SPA fallback answers unknown paths
 * with 200 HTML, which is not a tile).
 */
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { StreetTiles } from "../../map/data";
import { theme } from "../../map/theme";

export const streetsSourceId = "streets" as const;
/** the rendered street lines layer, what the name overlay queries */
export const streetsLineLayerId = "streets-line" as const;
/**
 * Streets fade in from zoom 14: the opening view (inner Melbourne fits at
 * ~13.3 with real data) stays the calm overview of the concept art, and
 * street detail arrives once the user zooms towards the CBD. B's tiles
 * start at zoom 13, so tiles are already in place when the layer appears.
 */
export const streetsMinZoom = 14;

export const streetsSource = (streets: {
        streetTiles: StreetTiles | null;
        streets: FeatureCollection | null;
}): SourceSpecification =>
        streets.streetTiles
                ? {
                                type: "vector",
                                tiles: [streets.streetTiles.template],
                                // never fetch outside the CBD box (see header note)
                                bounds: streets.streetTiles.bounds,
                                minzoom: streets.streetTiles.minzoom,
                                maxzoom: streets.streetTiles.maxzoom,
                        }
                : {
                                type: "geojson",
                                data: streets.streets ?? {
                                        type: "FeatureCollection",
                                        features: [],
                                },
                        };

const casingWidth = [
        "interpolate",
        ["linear"],
        ["zoom"],
        streetsMinZoom,
        2.5,
        15.5,
        7,
];
const lineWidth = [
        "interpolate",
        ["linear"],
        ["zoom"],
        streetsMinZoom,
        1,
        15.5,
        4.5,
];
/**
 * Street line layers. `sourceLayer` is set only for tile sources — a
 * "source-layer" on a GeoJSON source would make the style invalid.
 */
export const streetsLayers = (sourceLayer: string | null): LayerSpecification[] => {
        const sourceLayerProps =
                sourceLayer === null ? {} : { "source-layer": sourceLayer };
        return [
                {
                        id: "streets-casing",
                        type: "line",
                        source: streetsSourceId,
                        ...sourceLayerProps,
                        minzoom: streetsMinZoom,
                        layout: { "line-cap": "round", "line-join": "round" },
                        paint: {
                                "line-color": theme.streetCasing,
                                "line-width": casingWidth as unknown as number,
                        },
                },
                {
                        id: "streets-line",
                        type: "line",
                        source: streetsSourceId,
                        ...sourceLayerProps,
                        minzoom: streetsMinZoom,
                        layout: { "line-cap": "round", "line-join": "round" },
                        paint: {
                                "line-color": theme.street,
                                "line-width": lineWidth as unknown as number,
                        },
                },
        ];
};


/* ---- street name labels (Round 2 stretch, PLAN §5-C task 6) ---------- */

/**
 * Street names appear from the same zoom the station names do (15.5):
 * below that the CBD grid reads as texture, and labels would sit on the
 * suburb and station names. The streets are already rendered there, so
 * the names can be placed along the lines the user is looking at.
 */
export const streetLabelMinZoom = 15.5;

/**
 * Which streets get names: the majors of the Hoddle grid (Collins,
 * Bourke, Swanston carry primary/trunk/secondary/tertiary) plus the
 * iconic Little streets (unclassified). Lanes, service roads and
 * pedestrian ways stay nameless — labelling all ~150 of them would bury
 * the grid. A street with no `class` also passes: the GeoJSON stand-in
 * carries only `{name, kind}` and its named streets are the sample's
 * majors.
 */
export const streetLabelClasses = [
        "primary",
        "trunk",
        "secondary",
        "tertiary",
        "unclassified",
] as const;

/** The queryRenderedFeatures filter: named, and of a labelled class. */
export const streetLabelFilter = [
        "all",
        ["has", "name"],
        [
                "any",
                ["match", ["get", "class"], [...streetLabelClasses], true, false],
                ["!", ["has", "class"]],
        ],
] as unknown;

/**
 * Priority among classes when the pass must choose: majors first, the
 * Little streets last. A missing class ranks with the unclassified.
 */
export const streetClassRank = (cls: unknown): number => {
        if (typeof cls !== "string") return streetLabelClasses.length - 1;
        const index = (
                streetLabelClasses as readonly string[]
        ).indexOf(cls);
        return index === -1 ? streetLabelClasses.length - 1 : index;
};

export type StreetCandidate = {
        /** the street's name — also its identity across tiles and segments */
        name: string;
        /** midpoint of the chosen segment, [lng, lat] */
        anchor: [number, number];
        /**
         * The text's screen angle in radians, along the chosen segment,
         * flipped into the readable half-plane (never upside-down).
         * Mercator is conformal and panning is a translation, so the
         * angle only drifts trivially until the next recompute.
         */
        angle: number;
        /** projected length of the chosen segment in px — greedy priority */
        lengthPx: number;
        /** class priority (lower first) */
        rank: number;
};

/**
 * Groups rendered street features by name and picks, for each name, the
 * longest projected segment: the label sits at its midpoint along the
 * street's own bearing. `project` is injected so the maths is testable
 * without a map; the component passes `map.project`.
 */
export const toStreetCandidates = (
        features: {
                properties?: { name?: unknown; class?: unknown };
                geometry?: { type: string; coordinates?: unknown };
        }[],
        project: (lngLat: [number, number]) => { x: number; y: number },
): StreetCandidate[] => {
        const best = new Map<
                string,
                { candidate: StreetCandidate; lengthPx: number }
        >();
        for (const feature of features) {
                const name = feature.properties?.name;
                if (typeof name !== "string" || name === "") continue;
                if (feature.geometry?.type !== "LineString") continue;
                const coords = feature.geometry.coordinates as [number, number][];
                if (!Array.isArray(coords) || coords.length < 2) continue;
                const rank = streetClassRank(feature.properties?.class);
                for (let i = 0; i < coords.length - 1; i++) {
                        const a = project(coords[i]);
                        const b = project(coords[i + 1]);
                        const dx = b.x - a.x;
                        const dy = b.y - a.y;
                        const length = Math.hypot(dx, dy);
                        if (length < 24) continue; // too short to hold text
                        const previous = best.get(name);
                        if (previous && previous.lengthPx >= length) continue;
                        // midpoint in geographic space, angle in screen space,
                        // flipped so the text never runs upside-down
                        const midLng = (coords[i][0] + coords[i + 1][0]) / 2;
                        const midLat = (coords[i][1] + coords[i + 1][1]) / 2;
                        let angle = Math.atan2(dy, dx);
                        if (angle > Math.PI / 2) angle -= Math.PI;
                        if (angle < -Math.PI / 2) angle += Math.PI;
                        best.set(name, {
                                candidate: {
                                        name,
                                        anchor: [midLng, midLat],
                                        angle,
                                        lengthPx: length,
                                        rank,
                                },
                                lengthPx: length,
                        });
                }
        }
        return [...best.values()].map((entry) => entry.candidate);
};

/**
 * The exact axis-aligned extent of a rotated text rectangle. Collision
 * then compares these extents, which is the right granularity for
 * along-street labels: two names whose extents touch at the corners
 * still read as separate.
 */
export const textAABB = (
        center: { x: number; y: number },
        width: number,
        height: number,
        angle: number,
): { x1: number; y1: number; x2: number; y2: number } => {
        const cos = Math.abs(Math.cos(angle));
        const sin = Math.abs(Math.sin(angle));
        const w = (width * cos + height * sin) / 2;
        const h = (width * sin + height * cos) / 2;
        return {
                x1: center.x - w,
                y1: center.y - h,
                x2: center.x + w,
                y2: center.y + h,
        };
};
