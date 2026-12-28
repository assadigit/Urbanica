// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCompactPanel } from "./useCompactPanel";

/** matchMedia stub: jsdom's own matchMedia answers from a fixed viewport,
 * so the hook tests stub it to control the short-window query. */
type Listener = (event: { matches: boolean }) => void;

function stubMatchMedia(initial: boolean) {
	const listeners = new Set<Listener>();
	const mql = {
		matches: initial,
		addEventListener: (_type: string, fn: Listener) => listeners.add(fn),
		removeEventListener: (_type: string, fn: Listener) => listeners.delete(fn),
	};
	vi.stubGlobal("matchMedia", vi.fn(() => mql));
	return {
		/** Simulate crossing the viewport threshold. */
		flip(next: boolean) {
			mql.matches = next;
			for (const fn of listeners) fn({ matches: next });
		},
	};
}

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe("useCompactPanel", () => {
	it("reports true on a short desktop window", () => {
		stubMatchMedia(true);
		const { result } = renderHook(() => useCompactPanel());
		expect(result.current).toBe(true);
	});

	it("reports false on a tall window", () => {
		stubMatchMedia(false);
		const { result } = renderHook(() => useCompactPanel());
		expect(result.current).toBe(false);
	});

	it("reports false when matchMedia is unavailable", () => {
		vi.stubGlobal("matchMedia", undefined);
		const { result } = renderHook(() => useCompactPanel());
		expect(result.current).toBe(false);
	});

	it("follows the window across the threshold", () => {
		const media = stubMatchMedia(false);
		const { result } = renderHook(() => useCompactPanel());
		expect(result.current).toBe(false);
		act(() => media.flip(true));
		expect(result.current).toBe(true);
		act(() => media.flip(false));
		expect(result.current).toBe(false);
	});
});
