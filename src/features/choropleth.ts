import { create } from "zustand";

/**
 * The two suburb choropleths — socio-economic profile and land-use
 * character — shade the same suburb polygons, so only one is ever
 * on at a time: turning one on turns the other off, and the map key
 * swaps its legend section to match. Both are off by default, so
 * the calm map is the first impression. Switching never touches
 * the camera or the selection (those live in other stores).
 */
type LayerState = { on: boolean; setOn: (on: boolean) => void };

export const useSeifaLayer = create<LayerState>((set) => ({
	on: false,
	setOn: (on) => {
		set({ on });
		if (on) useLandUseLayer.setState({ on: false });
	},
}));

export const useLandUseLayer = create<LayerState>((set) => ({
	on: false,
	setOn: (on) => {
		set({ on });
		if (on) useSeifaLayer.setState({ on: false });
	},
}));
