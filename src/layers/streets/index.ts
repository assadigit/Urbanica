/**
 * Street names as a DOM overlay (Round 2 stretch; the module's GL layers
 * were replaced by the map-detail road hierarchy in src/layers/detail —
 * streets-casing/streets-line and the old `streets` source are gone).
 * What remains is the candidate maths the overlay needs until the native
 * road-name labels of Session 2 replace it.
 */

/** the rendered street lines layer, what the name overlay queries */
export const streetsLineLayerId = "streets-line" as const;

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
