import { create } from "zustand";
type S = { hoveredId: string | null; selectedId: string | null; hover: (id: string | null) => void; select: (id: string | null) => void };
export const useSelection = create<S>((set) => ({
  hoveredId: null, selectedId: null,
  hover: (hoveredId) => set({ hoveredId }), select: (selectedId) => set({ selectedId }),
}));
