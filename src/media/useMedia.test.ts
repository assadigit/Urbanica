// @vitest-environment jsdom
import {
	act,
	cleanup,
	render,
	renderHook,
	waitFor,
} from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { factsFixture, photosFixture } from "./fixtures";
import { MEDIA } from "./schema";
import {
	__resetMediaForTests,
	loadFacts,
	loadPhotos,
	useMedia,
} from "./useMedia";
import { useMediaLayout } from "./useMediaLayout";

type Response = { ok: boolean; json: () => Promise<unknown> };

/** The two media files as the pipeline writes them (or whatever a test passes instead). */
const serve = (
	facts: unknown = factsFixture,
	photos: unknown = photosFixture,
) =>
	vi.fn(
		async (url: string): Promise<Response> => ({
			ok: true,
			json: async () =>
				url === MEDIA.facts ? facts : url === MEDIA.photos ? photos : null,
		}),
	);

const missingFiles = () =>
	vi.fn(async (): Promise<Response> => ({ ok: false, json: async () => null }));

/** matchMedia as src/features/preview.test.tsx stubs it; `fire` reports a new width. */
const matchMedia = (matches: boolean) => {
	const listeners = new Set<(event: { matches: boolean }) => void>();
	const mql = {
		matches,
		addEventListener: (
			_: string,
			fn: (event: { matches: boolean }) => void,
		) => {
			listeners.add(fn);
		},
		removeEventListener: (
			_: string,
			fn: (event: { matches: boolean }) => void,
		) => {
			listeners.delete(fn);
		},
	};
	vi.stubGlobal("matchMedia", () => mql);
	const fire = (next: boolean) => {
		act(() => {
			mql.matches = next;
			for (const fn of listeners) fn({ matches: next });
		});
	};
	return { fire };
};

beforeEach(() => {
	__resetDataLoaderForTests();
	__resetMediaForTests();
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	__resetDataLoaderForTests();
	__resetMediaForTests();
});

describe("loadFacts / loadPhotos", () => {
	it("fetch each file once through the shared loader and hand the same parse to every caller", async () => {
		const fetchMock = serve();
		vi.stubGlobal("fetch", fetchMock);
		const [first, photos] = await Promise.all([loadFacts(), loadPhotos()]);
		expect(first).toEqual(factsFixture);
		expect(photos).toEqual(photosFixture);
		await Promise.all([loadFacts(), loadPhotos()]);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
			MEDIA.facts,
			MEDIA.photos,
		]);
		/* later callers get the same object, never a second parse */
		await expect(loadFacts()).resolves.toBe(first);
	});

	it("resolve null silently when a file is missing", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal("fetch", missingFiles());
		await expect(loadFacts()).resolves.toBeNull();
		await expect(loadPhotos()).resolves.toBeNull();
		expect(error).not.toHaveBeenCalled();
	});

	it("say why once and resolve null when a file fails its contract", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal("fetch", serve({ generated: "nope", suburbs: [] }));
		await expect(loadFacts()).resolves.toBeNull();
		expect(error).toHaveBeenCalledTimes(1);
		expect(String(error.mock.calls[0]?.[0])).toContain(MEDIA.facts);
		/* the other file is unaffected */
		await expect(loadPhotos()).resolves.toEqual(photosFixture);
	});

	it("never reject, even when fetch throws", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new Error("offline");
			}),
		);
		await expect(loadFacts()).resolves.toBeNull();
		await expect(loadPhotos()).resolves.toBeNull();
	});
});

describe("useMedia", () => {
	it("loads while it must, then hands the suburb its facts and photo", async () => {
		vi.stubGlobal("fetch", serve());
		const { result } = renderHook(() => useMedia("brighton"));
		expect(result.current).toEqual({ facts: null, photo: null, loading: true });
		await waitFor(() => {
			expect(result.current.loading).toBe(false);
		});
		/* brighton has facts and no photo */
		expect(result.current.facts).toEqual(factsFixture.suburbs.brighton);
		expect(result.current.photo).toBeNull();
	});

	it("renders nothing for a suburb in neither file", async () => {
		vi.stubGlobal("fetch", serve());
		const { result } = renderHook(() => useMedia("nowhere"));
		await waitFor(() => {
			expect(result.current.loading).toBe(false);
		});
		expect(result.current).toEqual({
			facts: null,
			photo: null,
			loading: false,
		});
	});

	it("loads both files exactly once: not before a mount, never on re-render or a second mount", async () => {
		const fetchMock = serve();
		vi.stubGlobal("fetch", fetchMock);
		matchMedia(false); // desktop window, so no jsdom surprise

		/* Nothing mounted: nothing fetched (the page opening loads no media). */
		const page = render(createElement("span", null, "page open"));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(fetchMock).not.toHaveBeenCalled();
		page.unmount();

		/* First mount: both files, once. (renderHook flushes effects, so the
		   requests are already out by the time it returns.) */
		const { result, rerender, unmount } = renderHook(({ id }) => useMedia(id), {
			initialProps: { id: "brighton" },
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
		await waitFor(() => {
			expect(result.current.facts?.lga).toBe("City of Bayside");
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);

		/* Another suburb on the same mount: the cached files answer. */
		rerender({ id: "melbourne" });
		expect(result.current.facts?.lga).toBe(
			"City of Melbourne, City of Port Phillip",
		);
		expect(result.current.loading).toBe(false);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(fetchMock).toHaveBeenCalledTimes(2);

		/* A second mount: from the cache. */
		unmount();
		const second = renderHook(() => useMedia("carlton"));
		await waitFor(() => {
			expect(second.result.current.photo).not.toBeNull();
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("a later mount starts with the files in hand — no loading flash", async () => {
		vi.stubGlobal("fetch", serve());
		const first = renderHook(() => useMedia("brighton"));
		await waitFor(() => {
			expect(first.result.current.loading).toBe(false);
		});
		first.unmount();
		const second = renderHook(() => useMedia("melbourne"));
		expect(second.result.current.loading).toBe(false);
		expect(second.result.current.photo).toEqual(photosFixture.photos.melbourne);
	});

	it("one invalid file leaves the other working", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal("fetch", serve({ suburbs: "nope" }));
		const { result } = renderHook(() => useMedia("melbourne"));
		await waitFor(() => {
			expect(result.current.loading).toBe(false);
		});
		expect(result.current.facts).toBeNull();
		expect(result.current.photo).toEqual(photosFixture.photos.melbourne);
		expect(error).toHaveBeenCalledTimes(1);
	});

	it("never reads an inherited property as a suburb", async () => {
		vi.stubGlobal("fetch", serve());
		for (const id of ["constructor", "__proto__", "toString"]) {
			const { result, unmount } = renderHook(() => useMedia(id));
			await waitFor(() => {
				expect(result.current.loading).toBe(false);
			});
			expect(result.current).toEqual({
				facts: null,
				photo: null,
				loading: false,
			});
			unmount();
		}
	});

	it("keeps loading nothing into the page when no files exist, without an error", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal("fetch", missingFiles());
		const { result } = renderHook(() => useMedia("brighton"));
		await waitFor(() => {
			expect(result.current.loading).toBe(false);
		});
		expect(result.current).toEqual({
			facts: null,
			photo: null,
			loading: false,
		});
		expect(error).not.toHaveBeenCalled();
	});
});

describe("useMediaLayout", () => {
	it("treats a missing matchMedia as a desktop window (old engines)", () => {
		vi.stubGlobal("matchMedia", undefined);
		expect(typeof window.matchMedia).toBe("undefined");
		const { result } = renderHook(() => useMediaLayout());
		expect(result.current).toBe("desktop");
	});

	it("reads jsdom's own matchMedia as a desktop window (1024 px viewport)", () => {
		expect(window.matchMedia("(max-width: 768px)").matches).toBe(false);
		const { result } = renderHook(() => useMediaLayout());
		expect(result.current).toBe("desktop");
	});

	it("returns banner when matchMedia reports a phone-sized window", () => {
		matchMedia(true);
		const { result } = renderHook(() => useMediaLayout());
		expect(result.current).toBe("banner");
	});

	it("returns desktop on a wider window", () => {
		matchMedia(false);
		const { result } = renderHook(() => useMediaLayout());
		expect(result.current).toBe("desktop");
	});

	it("follows the media query as the window changes", () => {
		const { fire } = matchMedia(true);
		const { result } = renderHook(() => useMediaLayout());
		expect(result.current).toBe("banner");
		fire(false);
		expect(result.current).toBe("desktop");
		fire(true);
		expect(result.current).toBe("banner");
	});
});
