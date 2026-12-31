import { create } from "zustand";
/** Council picked from the index: highlighted on the map until another selection replaces it. */
type C = { selectedLgaId: string | null; selectLga: (id: string | null) => void };
export const useCouncilSelection = create<C>((set) => ({
  selectedLgaId: null,
  selectLga: (selectedLgaId) => set({ selectedLgaId }),
}));
type S = { hoveredId: string | null; selectedId: string | null; hover: (id: string | null) => void; select: (id: string | null) => void };
export const useSelection = create<S>((set) => ({
  hoveredId: null, selectedId: null,
  hover: (hoveredId) => set({ hoveredId }),
  select: (selectedId) => { useCouncilSelection.getState().selectLga(null); set({ selectedId }); },
}));

/** Overlay layer control (orchestrator/CONTRACTS-DETAIL.md §9, map-detail round).
 * Every detail layer group is an interactive overlay: Agent C's legend rows write
 * these flags, Agent B applies them to the group's MapLibre layer visibility and
 * lazy-loads the transit line files only while their group is on. The choice
 * persists per device in localStorage, key `urbanica.overlays.v1`.
 *
 * The boundary-toggle feature adds two groups that default OFF (the owner's
 * ask: "off - on by toggle"): `melbourneCity` — the City of Melbourne's
 * municipal boundary set apart from its neighbouring councils — and
 * `greaterMelbourne` — the metropolitan emphasis (the heavier perimeter and
 * the pale tint over the 31 councils). Stored overlays from before the
 * feature fall back per field, so existing visitors see them off. */
export const OVERLAY_STORAGE_KEY = "urbanica.overlays.v1";
/** The Round 4 REQUEST-1 port (owner ruling, 31 December 2026) adds the two
 * newcomer groups: `services` (the everyday-services index — medical
 * centres, banks, community centres, budget gyms, aquatic centres) and
 * `facilities` (the free facilities the tiles now carry — BBQs, outdoor
 * gyms, bicycle repair stands, picnic spots). Both default on like the
 * established detail groups; stored flags from before the port fall back
 * per field, so existing visitors see them on. */
export const OVERLAY_IDS = ["streets", "transit", "bus", "shopping", "landmarks", "parks", "taxi", "services", "facilities", "melbourneCity", "greaterMelbourne"] as const;
export type OverlayId = (typeof OVERLAY_IDS)[number];
export type Overlays = Record<OverlayId, boolean>;

/** The project's phone breakpoint (the bottom sheet replaces the panel at ≤768px):
 * the bus sub-toggle defaults off there and on everywhere else (owner decision,
 * docs/DECISIONS.md "Map detail everywhere", item 3). */
const PHONE_QUERY = "(max-width: 768px)";

/** First-visit defaults: every group on, except bus on phones only and the
 * two boundary overlays off everywhere (they are opt-in emphases). */
export const defaultOverlays = (): Overlays => {
  const phone =
    typeof window !== "undefined" && window.matchMedia !== undefined
      ? window.matchMedia(PHONE_QUERY).matches
      : false;
  return { streets: true, transit: true, bus: !phone, shopping: true, landmarks: true, parks: true, taxi: true, services: true, facilities: true, melbourneCity: false, greaterMelbourne: false };
};

/** The stored flags if the key holds a readable object, otherwise the defaults;
 * unknown or missing fields fall back per field. */
export const readStoredOverlays = (): Overlays => {
  const defaults = defaultOverlays();
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(OVERLAY_STORAGE_KEY) ?? "null");
    if (raw === null || typeof raw !== "object") return defaults;
    const out = { ...defaults };
    for (const id of OVERLAY_IDS) if (typeof (raw as Record<string, unknown>)[id] === "boolean")
      out[id] = (raw as Record<string, boolean>)[id];
    return out;
  } catch {
    return defaults;
  }
};

type OverlayState = {
  overlays: Overlays;
  /** sets one group's flag and persists every flag under `urbanica.overlays.v1` */
  setOverlay: (id: OverlayId, value: boolean) => void;
};

export const useOverlays = create<OverlayState>((set) => ({
  overlays: readStoredOverlays(),
  setOverlay: (id, value) =>
    set((state) => {
      const overlays = { ...state.overlays, [id]: value };
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem(OVERLAY_STORAGE_KEY, JSON.stringify(overlays));
        } catch {
          // a full or blocked localStorage must not break the map
        }
      }
      return { overlays };
    }),
}));
