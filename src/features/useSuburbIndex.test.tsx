// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	renderHook,
	waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLandmarks } from "./landmarks";
import Home from "./Home";
import { SearchBox } from "./SearchBox";
import { useSuburbIndex } from "./useSuburbIndex";

const { sample, loadSuburbIndex } = vi.hoisted(() => {
	const sample = [
		{ suburbId: "carlton", name: "Carlton", inner: true },
		{ suburbId: "fitzroy", name: "Fitzroy", inner: true },
		{ suburbId: "pakenham", name: "Pakenham", inner: false },
	];
	return { sample, loadSuburbIndex: vi.fn(async () => sample) };
});

vi.mock("./suburbs", () => ({ loadSuburbIndex }));

/** MapView's shell while it loads: not ready, its overlay a status region. */
let shell: HTMLElement;
let overlay: HTMLElement;

const mapReports = (state: "ready" | "failed"): void => {
	act(() => {
		if (state === "ready") shell.setAttribute("data-map-ready", "true");
		else overlay.setAttribute("role", "alert");
	});
};

/** Lets mutation records and promise jobs queued so far run before returning. */
const settled = async (): Promise<void> => {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
	});
};

beforeEach(() => {
	vi.mocked(loadSuburbIndex).mockClear();
	shell = document.createElement("div");
	shell.className = "map-shell";
	shell.setAttribute("data-map-ready", "false");
	overlay = document.createElement("div");
	overlay.className = "map-loading-overlay";
	overlay.setAttribute("role", "status");
	shell.append(overlay);
	document.body.append(shell);
});

afterEach(() => {
	cleanup();
	shell.remove();
	useLandmarks.setState({ landmarks: [], openId: null });
});

describe("useSuburbIndex — the request waits for the map", () => {
	it("does not request the index while the map shell is loading", async () => {
		const { result } = renderHook(() => useSuburbIndex());
		await settled();
		expect(loadSuburbIndex).not.toHaveBeenCalled();
		expect(result.current[0]).toEqual([]);
	});

	it("ignores other attribute changes on the shell", async () => {
		const { result } = renderHook(() => useSuburbIndex());
		act(() => {
			shell.setAttribute("data-zoom-band", "overview");
			overlay.setAttribute("aria-busy", "true");
			overlay.removeAttribute("role");
		});
		await settled();
		expect(loadSuburbIndex).not.toHaveBeenCalled();
		expect(result.current[0]).toEqual([]);
	});

	it("requests once when the shell reports ready, lists the suburbs and stops observing", async () => {
		const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
		try {
			const { result } = renderHook(() => useSuburbIndex());
			mapReports("ready");
			await waitFor(() => {
				expect(result.current[0]).toBe(sample);
			});
			expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
			expect(disconnect).toHaveBeenCalled();
			/* the request is out: later shell changes ask for nothing more */
			act(() => shell.setAttribute("data-map-ready", "false"));
			await settled();
			expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
		} finally {
			disconnect.mockRestore();
		}
	});

	it("requests when the map fails: the loading overlay turns into an alert", async () => {
		const { result } = renderHook(() => useSuburbIndex());
		mapReports("failed");
		await waitFor(() => {
			expect(result.current[0]).toBe(sample);
		});
		expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
	});

	it("is released by request() before the map settles, and the map settling later adds nothing", async () => {
		const { result } = renderHook(() => useSuburbIndex());
		const request = result.current[1];
		act(() => request());
		await waitFor(() => {
			expect(result.current[0]).toBe(sample);
		});
		expect(result.current[1]).toBe(request);
		mapReports("ready");
		act(() => request());
		await settled();
		expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
	});

	it("requests at once when there is no map shell on the page", async () => {
		shell.remove();
		const { result } = renderHook(() => useSuburbIndex());
		await waitFor(() => {
			expect(result.current[0]).toBe(sample);
		});
		expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
	});

	it.each(["ready", "failed"] as const)(
		"requests at once when the map has already settled (%s) before the hook mounts",
		async (state) => {
			mapReports(state);
			const { result } = renderHook(() => useSuburbIndex());
			await waitFor(() => {
				expect(result.current[0]).toBe(sample);
			});
			expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
		},
	);
});

describe("Home — the suburb index behind the search box and the panel", () => {
	const renderHome = () =>
		render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);

	it("does not request the suburb index during the first paint while the map loads", async () => {
		/* The boundaries file (168 KB gzip) must not share the opening's
		   pipe (tests/e2e/budget.e2e.ts); it used to be requested here, at
		   mount, ahead of the canvas chunk. */
		const { container } = renderHome();
		await settled();
		expect(loadSuburbIndex).not.toHaveBeenCalled();
		expect(container.textContent).not.toContain(
			"suburbs across Metropolitan Melbourne",
		);
	});

	it("requests the index when the map reports ready, and the panel counts the suburbs", async () => {
		const { container } = renderHome();
		mapReports("ready");
		await waitFor(() => {
			expect(container.textContent).toContain(
				"3 suburbs across Metropolitan Melbourne",
			);
		});
		expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
	});

	it("releases the request when the map fails, as search never depended on the map", async () => {
		const { container } = renderHome();
		mapReports("failed");
		await waitFor(() => {
			expect(container.textContent).toContain(
				"3 suburbs across Metropolitan Melbourne",
			);
		});
		expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
	});

	it("releases the request when the visitor focuses the search box before the map is ready", async () => {
		const { container } = renderHome();
		const input = container.querySelector<HTMLInputElement>("#u-search");
		if (!(input instanceof HTMLInputElement))
			throw new Error("search input missing");
		fireEvent.focus(input);
		await waitFor(() => {
			expect(container.textContent).toContain(
				"3 suburbs across Metropolitan Melbourne",
			);
		});
		expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
		/* the suburbs are then listed: the query runs against them */
		expect(container.querySelectorAll('[role="option"]')).toHaveLength(
			sample.length,
		);
	});

	it("releases the request on the search box's first change too, exactly once", async () => {
		const { container } = renderHome();
		const input = container.querySelector<HTMLInputElement>("#u-search");
		if (!(input instanceof HTMLInputElement))
			throw new Error("search input missing");
		fireEvent.change(input, { target: { value: "car" } });
		await waitFor(() => {
			expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
		});
		fireEvent.change(input, { target: { value: "carl" } });
		mapReports("ready");
		await settled();
		expect(loadSuburbIndex).toHaveBeenCalledTimes(1);
		await waitFor(() => {
			expect(container.querySelectorAll('[role="option"]')).toHaveLength(1);
		});
	});
});

describe("SearchBox — the landmark option's text", () => {
	it("reads suburb, VIC and postcode with the formatter's wrapped line", () => {
		/* The Biome reflow of the option row wrapped "VIC {postcode}" and put
		   the separating space into a {" "}; the option still reads
		   "East Melbourne VIC 3002". */
		useLandmarks.setState({
			landmarks: [
				{
					id: "melbourne-cricket-ground",
					name: "Melbourne Cricket Ground (MCG)",
					shortLabel: "MCG",
					aliases: ["the 'G"],
					category: "stadium",
					lat: -37.819909,
					lng: 144.983225,
					suburbId: "east-melbourne",
					suburbName: "East Melbourne",
					postcode: "3002",
					address: "Brunton Avenue, East Melbourne VIC 3002",
					scope: "metropolitan",
					priority: 95,
					minZoom: 0,
					image: "/landmarks/melbourne-cricket-ground.webp",
					paragraph: "A paragraph.",
					paragraphSource: "https://www.mcg.org.au/about",
					coordinateSource: "https://www.openstreetmap.org/way/210337258",
					sourceDate: "2026-12-30",
					status: "draft",
				},
			],
		});
		render(
			<MemoryRouter>
				<SearchBox suburbs={[]} inputId="u-search" />
			</MemoryRouter>,
		);
		const input = document.querySelector<HTMLInputElement>("#u-search");
		if (!(input instanceof HTMLInputElement))
			throw new Error("search input missing");
		fireEvent.change(input, { target: { value: "mcg" } });
		const options = [...document.querySelectorAll('[role="option"]')];
		expect(options).toHaveLength(1);
		expect(options[0].querySelector(".u-option-context")?.textContent).toBe(
			"East Melbourne VIC 3002",
		);
	});
});
