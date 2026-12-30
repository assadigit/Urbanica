/**
 * A test double for the react-map-gl `MapRef`, enough for the measure
 * components: a linear projection (1° = 1000 px, y downwards), event
 * registration and the few map methods the bridge uses. Production code
 * never imports this file.
 */
import { act } from "@testing-library/react";
import type { LngLat } from "../map/geometry";

export const VIEWPORT = { width: 800, height: 600 };

const DEG = 1000;

export type FakeMap = {
	on: (type: string, listener: (event: unknown) => void) => void;
	off: (type: string, listener: (event: unknown) => void) => void;
	project: (lngLat: LngLat) => { x: number; y: number };
	unproject: (point: [number, number]) => { lng: number; lat: number };
	/** one real, focusable element for the whole test */
	getCanvas: () => HTMLCanvasElement;
	getContainer: () => { classList: { add: (name: string) => void; remove: (name: string) => void } };
	/**
	 * The MapLibre Map, as the real react-map-gl ref exposes it: the ref
	 * copies the Map's function methods only, and the interaction handlers
	 * (doubleClickZoom & co) live on the Map itself — they are NOT on the
	 * ref (createRef in @vis.gl/react-maplibre). The double reproduces that
	 * shape so a component reaching for `ref.doubleClickZoom` fails here
	 * exactly as it would in the browser.
	 */
	getMap: () => {
		doubleClickZoom: {
			isEnabled: () => boolean;
			disable: () => void;
			enable: () => void;
		};
	};
	getCenter: () => { lng: number; lat: number };
	/** test access: the listeners registered through on() */
	listeners: Map<string, Set<(event: unknown) => void>>;
	/** test access: spies */
	calls: { disable: number; enable: number };
	/** the classes currently on the map container */
	classes: Set<string>;
};

export function createFakeMap(): FakeMap {
	const listeners = new Map<string, Set<(event: unknown) => void>>();
	const calls = { disable: 0, enable: 0 };
	const classes = new Set<string>();
	let enabled = true;
	const canvas = document.createElement("canvas");
	canvas.tabIndex = 0;
	Object.defineProperties(canvas, {
		clientWidth: { value: VIEWPORT.width },
		clientHeight: { value: VIEWPORT.height },
	});
	const map: FakeMap = {
		listeners,
		calls,
		classes,
		on: (type, listener) => {
			if (!listeners.has(type)) listeners.set(type, new Set());
			listeners.get(type)?.add(listener);
		},
		off: (type, listener) => {
			listeners.get(type)?.delete(listener);
		},
		project: ([lng, lat]) => ({ x: lng * DEG, y: -lat * DEG }),
		unproject: ([x, y]) => ({ lng: x / DEG, lat: -y / DEG }),
		getCanvas: () => canvas,
		getContainer: () => ({
			classList: {
				add: (name) => {
					classes.add(name);
				},
				remove: (name) => {
					classes.delete(name);
				},
			},
		}),
		getMap: () => ({
			doubleClickZoom: {
				isEnabled: () => enabled,
				disable: () => {
					enabled = false;
					calls.disable += 1;
				},
				enable: () => {
					enabled = true;
					calls.enable += 1;
				},
			},
		}),
		getCenter: () => ({ lng: 0.4, lat: -0.3 }),
	};
	return map;
}

/** Fire a registered map event (for example "click") on the fake map, inside React's act(). */
export function emitMapEvent(
	map: FakeMap,
	type: string,
	event: Record<string, unknown>,
): void {
	act(() => {
		for (const listener of map.listeners.get(type) ?? []) listener(event);
	});
}

/** A map click at screen pixels, as MapLibre shapes it. */
export const clickAt = (
	map: FakeMap,
	x: number,
	y: number,
): void => {
	const { lng, lat } = map.unproject([x, y]);
	emitMapEvent(map, "click", { point: { x, y }, lngLat: { lng, lat } });
};

/** The screen position of a lng/lat pair under the fake projection. */
export const screenOf = ([lng, lat]: LngLat): { x: number; y: number } => ({
	x: lng * DEG,
	y: -lat * DEG,
});
