// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { factsFixture, photosFixture } from "./fixtures";
import { MEDIA } from "./schema";
import { SuburbMedia } from "./SuburbMedia";
import { __resetMediaForTests } from "./useMedia";

type Response = { ok: boolean; json: () => Promise<unknown> };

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

const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
	});

const block = (container: HTMLElement) =>
	container.querySelector<HTMLElement>('[data-testid="suburb-media"]');

const line = (container: HTMLElement, selector: string) =>
	container.querySelector(selector)?.textContent;

/** matchMedia as src/features/preview.test.tsx stubs it (phone-sized when `matches`). */
const windowWidth = (matches: boolean) => {
	const mql = {
		matches,
		addEventListener: () => {},
		removeEventListener: () => {},
	};
	vi.stubGlobal("matchMedia", () => mql);
};

const melbourne = photosFixture.photos.melbourne;
const carlton = photosFixture.photos.carlton;
const factsUrl = factsFixture.suburbs.melbourne?.source;

let fetchMock: ReturnType<typeof serve>;

beforeEach(() => {
	__resetDataLoaderForTests();
	__resetMediaForTests();
	fetchMock = serve();
	vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	__resetDataLoaderForTests();
	__resetMediaForTests();
});

async function show(
	suburbId: string,
	props: { compact?: boolean; page?: boolean } = {},
) {
	const view = render(<SuburbMedia suburbId={suburbId} {...props} />);
	await waitFor(() => {
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
	await settle();
	return view;
}

const linksOf = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLAnchorElement>("a")).map((a) => ({
		href: a.getAttribute("href"),
		text: a.textContent,
		rel: a.getAttribute("rel"),
		target: a.getAttribute("target"),
	}));

describe("the photo in each face", () => {
	/* melbourne's entry has no variantWidths, so these also cover the
	   fallback widths (500 and 960 — the large variant of every tier since
	   29 December 2026). */
	it("panel (desktop panel): a full-width 3 / 1 banner, lazy, with both sizes in the srcSet", async () => {
		const { container } = await show("melbourne");
		expect(block(container)?.dataset.variant).toBe("panel");
		const img = container.querySelector<HTMLImageElement>("img.u-media-image");
		expect(img?.getAttribute("src")).toBe(melbourne?.variants["1280"]);
		expect(img?.getAttribute("srcset")).toBe(
			`${melbourne?.variants["480"]} 500w, ${melbourne?.variants["1280"]} 960w`,
		);
		expect(img?.getAttribute("sizes")).toBe("(max-width: 768px) 100vw, 304px");
		expect(img?.getAttribute("alt")).toBe(melbourne?.description);
		expect(img?.getAttribute("width")).toBe(String(melbourne?.width));
		expect(img?.getAttribute("height")).toBe(String(melbourne?.height));
		expect(img?.getAttribute("decoding")).toBe("async");
		expect(img?.getAttribute("loading")).toBe("lazy");
		expect(container.querySelectorAll("img")).toHaveLength(1);
	});

	it("banner (phone sheet): 2.2 / 1 box, lazy, with both sizes in the srcSet", async () => {
		windowWidth(true);
		const { container } = await show("melbourne");
		expect(block(container)?.dataset.variant).toBe("banner");
		const img = container.querySelector<HTMLImageElement>("img.u-media-image");
		expect(img?.getAttribute("src")).toBe(melbourne?.variants["1280"]);
		expect(img?.getAttribute("srcset")).toBe(
			`${melbourne?.variants["480"]} 500w, ${melbourne?.variants["1280"]} 960w`,
		);
		expect(img?.getAttribute("sizes")).toBe("(max-width: 768px) 100vw, 350px");
		expect(img?.getAttribute("loading")).toBe("lazy");
		expect(img?.getAttribute("decoding")).toBe("async");
		expect(img?.getAttribute("alt")).toBe(melbourne?.description);
		expect(img?.getAttribute("width")).toBe(String(melbourne?.width));
	});

	it("page: the large photo, eager, sized to the 780 px column", async () => {
		const { container } = await show("melbourne", { page: true });
		const img = container.querySelector<HTMLImageElement>("img.u-media-image");
		expect(img?.getAttribute("srcset")).toBe(
			`${melbourne?.variants["480"]} 500w, ${melbourne?.variants["1280"]} 960w`,
		);
		expect(img?.getAttribute("sizes")).toBe("(max-width: 900px) 100vw, 740px");
		expect(img?.getAttribute("loading")).toBe("eager");
		expect(img?.getAttribute("alt")).toBe(melbourne?.description);
	});

	it("srcSet descriptors state the real widths from variantWidths", async () => {
		/* Wikimedia renders only certain widths: the files ship at 500 and
		   960 px, so a "1280" descriptor would make the browser pick the
		   wrong candidate. */
		expect(carlton?.variantWidths).toEqual({ "480": 500, "1280": 960 });
		const { container } = await show("carlton", { page: true });
		expect(
			container.querySelector("img.u-media-image")?.getAttribute("srcset"),
		).toBe(
			`${carlton?.variants["480"]} 500w, ${carlton?.variants["1280"]} 960w`,
		);
	});

	it("an original narrower than the requested width ships at its own width", async () => {
		const spare = photosFixture.photos.spare;
		const { container } = await show("spare", { page: true });
		expect(
			container.querySelector("img.u-media-image")?.getAttribute("srcset"),
		).toBe(`${spare?.variants["480"]} 500w, ${spare?.variants["1280"]} 840w`);
	});

	it("compact (short desktop window): no photo at all", async () => {
		const { container } = await show("melbourne", { compact: true });
		expect(block(container)?.dataset.variant).toBe("compact");
		expect(container.querySelector("img")).toBeNull();
	});
});

describe("the credit under every photo", () => {
	it("wraps so a separator never ends a line alone and no name or licence breaks inside", async () => {
		/* Seen in the browser: "CC BY-SA" / "2.0" split across lines, and a
		   bare " · " ending a line. Each separator is now attached to the
		   link it introduces: "· " and the link share one .u-media-nowrap
		   span (media.css keeps them, and every credit link, on one line),
		   while the separator's leading space stays outside the span as the
		   line's break point — wrapping the whole separator left no break
		   point at all, and the credit became one overflowing line. */
		const { container } = await show("melbourne", { page: true });
		const units = Array.from(
			container.querySelectorAll(".u-media-credit .u-media-nowrap"),
		);
		expect(units.map((unit) => unit.textContent)).toEqual([
			"· Wikimedia Commons",
			"· CC BY-SA 4.0",
			"· Facts: Wikipedia",
		]);
		for (const unit of units) {
			expect(unit.textContent.startsWith("· ")).toBe(true);
			expect(unit.querySelector("a")).not.toBeNull();
			/* The break space sits right before each unit. */
			expect(unit.previousSibling?.textContent).toBe(" ");
		}
		/* Every credit link sits inside such a unit. */
		const outside = Array.from(
			container.querySelectorAll(".u-media-credit a"),
		).filter((a) => a.closest(".u-media-nowrap") === null);
		expect(outside).toHaveLength(0);
		/* The text still reads with the full separator, and "Photo:" keeps
		   hold of the artist's first word (a non-breaking space). */
		const text = container.querySelector(".u-media-credit")?.textContent;
		expect(text).toBe(
			"Photo:\u00a0Sample Artist · Wikimedia Commons · CC BY-SA 4.0 · Facts: Wikipedia",
		);
		/* Without a photo the facts credit has no separator to carry. */
		const noPhoto = await show("tooradin");
		expect(
			noPhoto.container.querySelector(".u-media-credit")?.textContent,
		).toBe("Facts: Wikipedia");
		expect(
			noPhoto.container.querySelector(".u-media-credit .u-media-nowrap"),
		).toBeNull();
	});

	it("names the artist, links the Commons file page and the licence, then credits the facts — new tab like D's", async () => {
		const { container } = await show("melbourne");
		const credit = container.querySelector(".u-media-credit");
		expect(credit?.textContent).toBe(
			"Photo:\u00a0Sample Artist · Wikimedia Commons · CC BY-SA 4.0 · Facts: Wikipedia",
		);
		expect(linksOf(container)).toEqual([
			{
				href: melbourne?.page,
				text: "Wikimedia Commons",
				rel: "noreferrer",
				target: "_blank",
			},
			{
				href: melbourne?.licenceUrl,
				text: "CC BY-SA 4.0",
				rel: "noreferrer",
				target: "_blank",
			},
			{
				href: factsUrl,
				text: "Facts: Wikipedia",
				rel: "noreferrer",
				target: "_blank",
			},
		]);
		expect(container.querySelectorAll(".u-media-credit")).toHaveLength(1);
	});

	it.each([
		["banner", true, {}],
		["page", false, { page: true }],
	] as const)("%s: the same credit line", async (_name, phone, props) => {
		windowWidth(phone);
		const { container } = await show("melbourne", props);
		expect(container.querySelector("img")).not.toBeNull();
		expect(container.querySelector(".u-media-credit")?.textContent).toBe(
			"Photo:\u00a0Sample Artist · Wikimedia Commons · CC BY-SA 4.0 · Facts: Wikipedia",
		);
		expect(linksOf(container).map((link) => link.text)).toEqual([
			"Wikimedia Commons",
			"CC BY-SA 4.0",
			"Facts: Wikipedia",
		]);
	});

	it("a photo whose suburb has no facts to show: the photo credit alone", async () => {
		const { container } = await show("spare", { page: true });
		const spare = photosFixture.photos.spare;
		expect(container.querySelector("img")?.getAttribute("alt")).toBe(
			spare?.description,
		);
		expect(container.querySelector(".u-media-credit")?.textContent).toBe(
			"Photo:\u00a0A Third Artist · Wikimedia Commons · CC0",
		);
		expect(linksOf(container)).toEqual([
			{
				href: spare?.page,
				text: "Wikimedia Commons",
				rel: "noreferrer",
				target: "_blank",
			},
			{
				href: spare?.licenceUrl,
				text: "CC0",
				rel: "noreferrer",
				target: "_blank",
			},
		]);
	});

	it("another licence, verbatim", async () => {
		const { container } = await show("carlton", { page: true });
		expect(container.querySelector(".u-media-credit")?.textContent).toBe(
			"Photo:\u00a0Another Photographer · Wikimedia Commons · CC BY 2.0 · Facts: Wikipedia",
		);
		expect(
			container.querySelector(
				'a[href="https://creativecommons.org/licenses/by/2.0/"]',
			),
		).not.toBeNull();
		expect(carlton).toBeDefined();
		expect(line(container, ".u-media-facts")).toBe(
			"3 km north of the city · City of Melbourne",
		);
		expect(line(container, ".u-media-facts-small")).toBe(
			"16,559 people (2021 census) · 2.1 km²",
		);
	});
});

describe("a suburb without a usable free photo", () => {
	it("panel: no image, the facts and the facts credit", async () => {
		const { container } = await show("brighton");
		expect(container.querySelector("img")).toBeNull();
		expect(line(container, ".u-media-facts")).toBe(
			"11 km south-east of the city · City of Bayside · Postcode 3186",
		);
		expect(container.querySelector(".u-media-credit")?.textContent).toBe(
			"Facts: Wikipedia",
		);
	});

	it("banner: no image and no placeholder — the facts still show", async () => {
		windowWidth(true);
		const { container } = await show("brighton");
		expect(block(container)?.dataset.variant).toBe("banner");
		expect(container.querySelector("img")).toBeNull();
		expect(
			container.querySelector('[data-testid="photo-placeholder"]'),
		).toBeNull();
		expect(line(container, ".u-media-facts-small")).toBe(
			"23,252 people (2021 census) · 8.2 km²",
		);
	});

	it("page: the calm placeholder band with its line, and the facts credit", async () => {
		const { container } = await show("brighton", { page: true });
		expect(container.querySelector("img")).toBeNull();
		const band = container.querySelector('[data-testid="photo-placeholder"]');
		expect(band?.textContent).toBe("No free photo yet");
		expect(container.querySelector(".u-media-credit")?.textContent).toBe(
			"Facts: Wikipedia",
		);
		expect(linksOf(container)).toEqual([
			{
				href: factsFixture.suburbs.brighton?.source,
				text: "Facts: Wikipedia",
				rel: "noreferrer",
				target: "_blank",
			},
		]);
	});

	it("in neither file: nothing in any face", async () => {
		const faces = [
			{ props: { compact: true }, phone: false },
			{ props: {}, phone: false },
			{ props: { page: true }, phone: false },
			{ props: {}, phone: true },
		];
		for (const { props, phone } of faces) {
			windowWidth(phone);
			const { container, unmount } = await show("nowhere", props);
			expect(block(container)).toBeNull();
			expect(container.textContent).toBe("");
			unmount();
		}
	});
});

describe("loading", () => {
	it("fetches the two files exactly once on first mount, never again on re-render or a second mount", async () => {
		windowWidth(false);
		const page = render(<span>page open</span>);
		await settle();
		expect(fetchMock).not.toHaveBeenCalled();
		page.unmount();

		const first = render(<SuburbMedia suburbId="melbourne" />);
		await waitFor(() => {
			expect(first.container.querySelector("img")).not.toBeNull();
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
			MEDIA.facts,
			MEDIA.photos,
		]);

		first.rerender(<SuburbMedia suburbId="carlton" />);
		await settle();
		expect(first.container.querySelector("img")?.getAttribute("alt")).toBe(
			carlton?.description,
		);
		expect(fetchMock).toHaveBeenCalledTimes(2);

		first.unmount();
		const second = render(<SuburbMedia suburbId="melbourne" />);
		await settle();
		expect(second.container.querySelector("img")).not.toBeNull();
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("an empty but valid file simply has nothing to show and logs nothing", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		fetchMock = serve(
			{ generated: "2026-12-29T04:00:00.000Z", source: "x", suburbs: {} },
			{ generated: "2026-12-29T04:00:00.000Z", photos: {} },
		);
		vi.stubGlobal("fetch", fetchMock);
		const { container } = await show("brighton");
		expect(block(container)).toBeNull();
		expect(error).not.toHaveBeenCalled();
	});

	it("a file of the wrong shape is invalid: logs once and shows nothing for what it carried", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		fetchMock = serve({ suburbs: [] });
		vi.stubGlobal("fetch", fetchMock);
		const { container } = await show("brighton");
		expect(block(container)).toBeNull();
		expect(error).toHaveBeenCalledTimes(1);
	});

	it("invalid JSON renders nothing and does not throw", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		fetchMock = serve({ suburbs: "nope" }, { photos: 42 });
		vi.stubGlobal("fetch", fetchMock);
		expect(() =>
			render(<SuburbMedia suburbId="melbourne" page />),
		).not.toThrow();
		const { container } = await show("melbourne", { page: true });
		expect(block(container)).toBeNull();
		expect(container.textContent).toBe("");
		expect(error).toHaveBeenCalledTimes(2);
		expect(String(error.mock.calls[0]?.[0])).toContain(MEDIA.facts);
		expect(String(error.mock.calls[1]?.[0])).toContain(MEDIA.photos);
	});

	it("missing files render nothing, without an error", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async (): Promise<Response> => ({ ok: false, json: async () => null }),
			),
		);
		const { container } = render(<SuburbMedia suburbId="melbourne" />);
		await settle();
		expect(block(container)).toBeNull();
		expect(error).not.toHaveBeenCalled();
	});

	it("keeps the photo when only the facts file is invalid, and logs once", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		fetchMock = serve({ suburbs: "nope" });
		vi.stubGlobal("fetch", fetchMock);
		const { container } = await show("melbourne");
		expect(container.querySelector("img")).not.toBeNull();
		expect(container.querySelector(".u-media-facts")).toBeNull();
		expect(container.querySelector(".u-media-credit")?.textContent).toBe(
			"Photo:\u00a0Sample Artist · Wikimedia Commons · CC BY-SA 4.0",
		);
		expect(error).toHaveBeenCalledTimes(1);
	});
});
