import { useEffect } from "react";
import { z } from "zod";
import { create } from "zustand";
import { DATA } from "../core/contracts";
import { fetchDataJson } from "../core/loader";

/**
 * The curated Melbourne landmarks (public/data/landmarks.json): 18
 * metropolitan places drawn as illustrated markers with a one-line name
 * under each (src/layers/landmarks), plus 2 regional records that are
 * kept in the file for a later round and must never render or be
 * searchable — the loader drops them, so nothing downstream can show
 * one by accident.
 *
 * Zoom tiers are baked into the data (`minZoom`): NO landmark shows
 * at the metropolitan overview or transition band (owner correction,
 * 2026-12-31 — the opening view stays clean). The first eleven appear
 * at zoom 12.5, when the visible map is roughly a place plus its
 * surrounding suburbs (about 14 km across on desktop, 4 km on a
 * phone); the remaining seven join at 13.5. `priority` decides
 * collisions (higher wins) after suburb and council names.
 *
 * Loading is non-blocking and fail-closed, like seifa.ts: the file is
 * fetched through the shared core loader only when first needed (the
 * map layer while the Landmarks overlay is on, or the first search
 * focus), and a missing or malformed file resolves to no landmarks —
 * the map is unaffected.
 */

const httpsUrl = z.url().refine((s) => s.startsWith("https://"), "source must be an https URL");

export const landmarkRecord = z.object({
	id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "id must be a slug"),
	name: z.string().min(1),
	/** the one-line name under the illustration, e.g. "Fed Square" */
	shortLabel: z.string().min(1),
	/** extra search names, e.g. "Eureka" for Melbourne Skydeck */
	aliases: z.array(z.string().min(1)),
	category: z.string().min(1),
	lat: z.number().min(-90).max(90),
	lng: z.number().min(-180).max(180),
	suburbId: z.string().min(1).nullable(),
	suburbName: z.string().min(1).nullable(),
	postcode: z.string().regex(/^\d{4}$/).nullable(),
	address: z.string().min(1),
	scope: z.enum(["metropolitan", "regional"]),
	/** higher wins a collision against another landmark */
	priority: z.number(),
	/** first zoom the marker may show at (12.5 or 13.5 in the data; never the overview) */
	minZoom: z.number().nonnegative(),
	/** the trimmed illustration cut-out under public/landmarks/ */
	image: z.string().regex(/^\/landmarks\/[a-z0-9-]+\.webp$/),
	paragraph: z.string().min(1).nullable(),
	paragraphSource: httpsUrl.nullable(),
	coordinateSource: httpsUrl,
	sourceDate: z.iso.date(),
	status: z.enum(["draft", "verified"]),
});
export type Landmark = z.infer<typeof landmarkRecord>;

export const landmarksFile = z
	.object({
		v: z.literal(1),
		generated: z.iso.date(),
		source: z.string().min(1),
		landmarks: z.array(landmarkRecord).min(1),
	})
	.superRefine((file, ctx) => {
		const seen = new Set<string>();
		for (const landmark of file.landmarks) {
			if (seen.has(landmark.id))
				ctx.addIssue({ code: "custom", message: `duplicate landmark id ${landmark.id}` });
			seen.add(landmark.id);
			/* A metropolitan landmark is shown with its suburb, postcode and
			   paragraph, so those fields are required there; the regional
			   records (never shown) may leave them null. */
			if (landmark.scope === "metropolitan") {
				for (const field of ["suburbId", "suburbName", "postcode", "paragraph", "paragraphSource"] as const) {
					if (landmark[field] === null)
						ctx.addIssue({
							code: "custom",
							message: `metropolitan landmark ${landmark.id} is missing ${field}`,
						});
				}
			}
		}
	});
export type LandmarksFile = z.infer<typeof landmarksFile>;

/** True when the marker's zoom tier has arrived. Regional records never show. */
export const visibleAtZoom = (landmark: Landmark, zoom: number): boolean =>
	landmark.scope === "metropolitan" && zoom >= landmark.minZoom;

/**
 * Illustration height on the map: about 32 px when landmarks first
 * appear at zoom 12.5, growing to about 41 px at street zoom. The
 * owner found the original roughly-twice-this size too big on the
 * live map (2026-12-31) and asked for about 50% smaller; growth
 * stays gentle and capped, label one line at every zoom.
 */
export function iconHeightForZoom(zoom: number): number {
	/* Landmarks never render below zoom 12.5; the 22 px floor only
	   keeps the formula total for callers measuring ahead of tier. */
	const height = 22 + (zoom - 8.5) * 2.5;
	return Math.round(Math.min(42, Math.max(22, height)));
}

/**
 * A name reduced for matching: lower case, punctuation dropped, spaces
 * collapsed — "Melbourne Cricket Ground (MCG)" and the search index's
 * "Melbourne Cricket Ground" meet here once the parenthetical is also
 * offered as its own form (see landmarkNames).
 */
export const normaliseName = (name: string): string =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim()
		.replace(/\s+/g, " ");

/**
 * Every name a landmark answers to, normalised: the full name, the
 * name without its parenthetical ("Melbourne Cricket Ground"), the
 * parenthetical itself ("MCG"), the short label and the aliases.
 * Search matching and the search-index de-duplication share this list,
 * so the curated landmark always stands in for its OSM twin.
 */
export function landmarkNames(landmark: Landmark): string[] {
	const names = [landmark.name, landmark.shortLabel, ...landmark.aliases];
	const parenthetical = landmark.name.match(/\(([^)]+)\)/);
	if (parenthetical) {
		names.push(landmark.name.replace(/\s*\([^)]+\)\s*/, " ").trim());
		names.push(parenthetical[1]);
	}
	return [...new Set(names.map(normaliseName).filter((name) => name.length > 0))];
}

/**
 * How a landmark matches a search needle (already trimmed and
 * lower-cased): "starts" when any of its names starts with the needle
 * — an alias like "MCG" or "Eureka" enters the starts tier, so the
 * short name people actually type wins — "contains" when a name merely
 * contains it, null when nothing matches. The suburb a landmark sits
 * in is deliberately not matched: "carlton" must keep ranking the
 * Carlton suburb (and its gardens) ahead of the museum that sits there.
 */
export function landmarkMatchTier(landmark: Landmark, needle: string): "starts" | "contains" | null {
	const normalisedNeedle = normaliseName(needle);
	if (!normalisedNeedle) return null;
	let contains = false;
	for (const name of landmarkNames(landmark)) {
		if (name.startsWith(normalisedNeedle)) return "starts";
		if (name.includes(normalisedNeedle)) contains = true;
	}
	return contains ? "contains" : null;
}

/* ---- the shared store: the map layer and the search box read one copy ---- */

type LandmarksState = {
	/** metropolitan landmarks only, highest priority first; empty until loaded */
	landmarks: Landmark[];
	/** the landmark whose tap card is open, if any */
	openId: string | null;
	setLandmarks: (landmarks: Landmark[]) => void;
	openLandmark: (id: string) => void;
	closeLandmark: () => void;
};

export const useLandmarks = create<LandmarksState>((set) => ({
	landmarks: [],
	openId: null,
	setLandmarks: (landmarks) => set({ landmarks }),
	openLandmark: (openId) => set({ openId }),
	closeLandmark: () => set({ openId: null }),
}));

let landmarksFileCache: Landmark[] | null | undefined;

/**
 * Load landmarks.json once, only when first needed. Resolves to the
 * metropolitan landmarks (regional records dropped, priority order);
 * a missing or malformed file resolves to an empty list — fail-closed,
 * no fabricated landmark ever renders.
 */
export async function loadLandmarks(): Promise<Landmark[]> {
	if (landmarksFileCache === undefined) {
		const raw = await fetchDataJson(DATA.landmarks);
		if (raw === null) {
			landmarksFileCache = null;
		} else {
			const parsed = landmarksFile.safeParse(raw);
			if (parsed.success) {
				landmarksFileCache = parsed.data.landmarks
					.filter((landmark) => landmark.scope === "metropolitan")
					.sort((a, b) => b.priority - a.priority);
			} else {
				landmarksFileCache = null;
				console.error(`${DATA.landmarks} fails the landmarks contract`, parsed.error);
			}
		}
		if (landmarksFileCache !== null) useLandmarks.getState().setLandmarks(landmarksFileCache);
	}
	return landmarksFileCache ?? [];
}

/** Test hook: drop the cached file and the store between isolated cases. */
export function __resetLandmarksForTests(): void {
	landmarksFileCache = undefined;
	useLandmarks.setState({ landmarks: [], openId: null });
}

/**
 * The landmarks for a component, loading the file on first use. Pass
 * `enabled: false` to hold the fetch back (the map layer while the
 * Landmarks overlay is off — the opening view must not pay for a
 * hidden layer).
 */
export function useLandmarksData(enabled = true): Landmark[] {
	const landmarks = useLandmarks((s) => s.landmarks);
	useEffect(() => {
		if (enabled) void loadLandmarks();
	}, [enabled]);
	return landmarks;
}

/* ---- the fly-to event ----
   Dispatched on `window` by the search box, exactly like flyToPlace
   (searchIndex.ts): the map's landmark card listens, opens the card
   and flies. The event name mirrors FLY_TO_LANDMARK_EVENT in
   src/map/flyTo.ts (kept a literal here so the features chunk never
   imports map code). */
export function flyToLandmark(landmark: Landmark): void {
	window.dispatchEvent(
		new CustomEvent("urbanica:fly-to-landmark", {
			detail: { id: landmark.id, lng: landmark.lng, lat: landmark.lat },
		}),
	);
}
