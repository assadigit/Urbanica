/**
 * Which council is selected on the map (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md
 * §4). Map-local on purpose: the shared store (src/core/store.ts) holds the
 * suburb hover and selection and is orchestrator-owned, while this state only
 * drives map paint and the council name overlay. A council becomes selected
 * when the Councils list's `urbanica:fly-to-lga` event resolves to a camera;
 * it stays selected through ordinary pan and zoom, and clears —
 * deterministically — when another geographic target is explicitly chosen:
 * a key centre, a suburb, or the "Metropolitan view" reset.
 */
import { create } from "zustand";

export type CouncilSelectionAction =
	| { type: "council"; lgaId: string }
	| { type: "centre" }
	| { type: "suburb" }
	| { type: "reset" };

/**
 * The pure transition: the next selected council id for the current one and
 * an action. Picking the same council again is a no-op; an unknown-shaped
 * action leaves the state alone (the caller resolves ids before dispatching).
 */
export function nextSelectedLga(
	current: string | null,
	action: CouncilSelectionAction,
): string | null {
	switch (action.type) {
		case "council":
			return typeof action.lgaId === "string" && action.lgaId !== ""
				? action.lgaId
				: current;
		case "centre":
		case "suburb":
		case "reset":
			return null;
		default:
			return current;
	}
}

type CouncilSelectionState = {
	/** the `lgaId` of the highlighted council, or null when none is */
	selectedLgaId: string | null;
	/** highlight this council (transfers the highlight from any other) */
	select: (lgaId: string) => void;
	/** remove the highlight */
	clear: () => void;
};

export const useCouncilSelection = create<CouncilSelectionState>()((set, get) => ({
	selectedLgaId: null,
	select: (lgaId) => {
		const next = nextSelectedLga(get().selectedLgaId, { type: "council", lgaId });
		if (next !== get().selectedLgaId) set({ selectedLgaId: next });
	},
	clear: () => {
		if (get().selectedLgaId !== null) set({ selectedLgaId: null });
	},
}));

export default useCouncilSelection;
