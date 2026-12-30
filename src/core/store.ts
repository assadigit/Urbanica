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
/**
 * The bus-route switch of the legend (orchestrator/CONTRACTS-DETAIL.md §8):
 * on for desktop viewports (≥ 768 px) and off for phones, decided once when
 * the store is created; the legend's checkbox changes it.
 */
type T = { busRoutes: boolean; setBusRoutes: (on: boolean) => void };
const wideViewport = typeof window === "undefined" || window.innerWidth >= 768;
export const useTransit = create<T>((set) => ({
  busRoutes: wideViewport,
  setBusRoutes: (busRoutes) => set({ busRoutes }),
}));
