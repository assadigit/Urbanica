import { create } from "zustand";
type S = { hoveredId: string | null; selectedId: string | null; hover: (id: string | null) => void; select: (id: string | null) => void };
export const useSelection = create<S>((set) => ({
  hoveredId: null, selectedId: null,
  hover: (hoveredId) => set({ hoveredId }), select: (selectedId) => set({ selectedId }),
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
