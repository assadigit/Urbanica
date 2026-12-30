import { create } from "zustand";

/**
 * The three suburb choropleths — socio-economic profile, land-use
 * character and walkability — shade the same suburb polygons, so only
 * one is ever on at a time: turning one on turns the others off, and
 * the map key swaps its legend section to match. All are off by
 * default, so the calm map is the first impression. Switching never
 * touches the camera or the selection (those live in other stores).
 */
type LayerState = { on: boolean; setOn: (on: boolean) => void };

const stores: { setState: (partial: { on: boolean }) => void }[] = [];

function choroplethStore() {
	const store = create<LayerState>((set) => ({
		on: false,
		setOn: (on) => {
			set({ on });
			if (on) {
				for (const other of stores) {
					if (other !== store) other.setState({ on: false });
				}
			}
		},
	}));
	stores.push(store);
	return store;
}

export const useSeifaLayer = choroplethStore();
export const useLandUseLayer = choroplethStore();
export const useWalkabilityLayer = choroplethStore();
