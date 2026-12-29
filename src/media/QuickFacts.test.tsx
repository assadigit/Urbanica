// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { factsFixture, photosFixture } from "./fixtures";
import { QuickFacts } from "./QuickFacts";
import { MEDIA, type SuburbFacts } from "./schema";
import { SuburbMedia } from "./SuburbMedia";
import { __resetMediaForTests } from "./useMedia";

type Response = { ok: boolean; json: () => Promise<unknown> };

/** The two media files as the pipeline writes them. */
const serve = () =>
	vi.fn(
		async (url: string): Promise<Response> => ({
			ok: true,
			json: async () =>
				url === MEDIA.facts
					? factsFixture
					: url === MEDIA.photos
						? photosFixture
						: null,
		}),
	);

/** Let pending promises (the fetches and their state updates) settle. */
const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
	});

const fact = (id: string): SuburbFacts =>
	factsFixture.suburbs[id] as SuburbFacts;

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

const EXAMPLE_LINE_1 =
	"11 km south-east of the city · City of Bayside · Postcode 3186";
const EXAMPLE_LINE_2 = "23,252 people (2021 census) · 8.2 km²";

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

/** Mount one block, wait for both files to resolve, hand back the render. */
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

describe("QuickFacts on its own", () => {
	it.each(["thumb", "banner", "page"] as const)(
		"%s: the two lines",
		(variant) => {
			const { container } = render(
				<QuickFacts facts={fact("brighton")} variant={variant} />,
			);
			expect(line(container, ".u-media-facts")).toBe(EXAMPLE_LINE_1);
			expect(line(container, ".u-media-facts-small")).toBe(EXAMPLE_LINE_2);
		},
	);

	it("compact: only the first line, with its credit inline at the end", () => {
		const { container } = render(
			<QuickFacts facts={fact("brighton")} variant="compact" />,
		);
		const facts = container.querySelector(".u-media-facts");
		expect(facts?.textContent).toBe(`${EXAMPLE_LINE_1} · Facts: Wikipedia`);
		expect(container.querySelector(".u-media-facts-small")).toBeNull();
		expect(facts?.querySelector("a")?.getAttribute("href")).toBe(
			fact("brighton").source,
		);
	});

	it("leaves an empty line out instead of rendering a dangling separator", () => {
		const { container } = render(
			<QuickFacts facts={fact("tooradin")} variant="page" />,
		);
		expect(container.querySelector(".u-media-facts")?.textContent).toBe(
			"65 km south-east of the city",
		);
		expect(container.querySelector(".u-media-facts-small")).toBeNull();
	});

	it("never renders a heading", () => {
		for (const variant of ["compact", "thumb", "banner", "page"] as const) {
			const { container } = render(
				<QuickFacts facts={fact("brighton")} variant={variant} />,
			);
			expect(container.querySelectorAll("h1,h2,h3,h4,h5,h6")).toHaveLength(0);
		}
	});
});

describe("the facts lines in each face of SuburbMedia", () => {
	it("thumb (desktop panel): both lines, exactly", async () => {
		const { container } = await show("brighton");
		expect(block(container)?.dataset.variant).toBe("thumb");
		expect(line(container, ".u-media-facts")).toBe(EXAMPLE_LINE_1);
		expect(line(container, ".u-media-facts-small")).toBe(EXAMPLE_LINE_2);
	});

	it("banner (phone sheet): both lines, exactly", async () => {
		windowWidth(true);
		const { container } = await show("brighton");
		expect(block(container)?.dataset.variant).toBe("banner");
		expect(line(container, ".u-media-facts")).toBe(EXAMPLE_LINE_1);
		expect(line(container, ".u-media-facts-small")).toBe(EXAMPLE_LINE_2);
	});

	it("page (the suburb full page): both lines, exactly", async () => {
		const { container } = await show("brighton", { page: true });
		expect(block(container)?.dataset.variant).toBe("page");
		expect(line(container, ".u-media-facts")).toBe(EXAMPLE_LINE_1);
		expect(line(container, ".u-media-facts-small")).toBe(EXAMPLE_LINE_2);
	});

	it("page wins over a phone-sized window and the compact flag", async () => {
		windowWidth(true);
		const { container } = await show("brighton", { page: true, compact: true });
		expect(block(container)?.dataset.variant).toBe("page");
	});

	it("compact (short desktop window): only the first line with its credit inline", async () => {
		const { container } = await show("brighton", { compact: true });
		expect(block(container)?.dataset.variant).toBe("compact");
		expect(container.querySelectorAll(".u-media-facts")).toHaveLength(1);
		expect(line(container, ".u-media-facts")).toBe(
			`${EXAMPLE_LINE_1} · Facts: Wikipedia`,
		);
		expect(container.querySelector(".u-media-facts-small")).toBeNull();
		expect(container.querySelector(".u-media-credit")).toBeNull();
		const link = container.querySelector<HTMLAnchorElement>(".u-media-facts a");
		expect(link?.textContent).toBe("Facts: Wikipedia");
		expect(link?.getAttribute("href")).toBe(fact("brighton").source);
		expect(link?.getAttribute("rel")).toBe("noreferrer");
		expect(link?.getAttribute("target")).toBe("_blank");
		/* The separator travels with its link (its break space stays outside),
		   so it never ends a line alone. */
		const unit = container.querySelector(".u-media-facts .u-media-nowrap");
		expect(unit?.textContent).toBe("· Facts: Wikipedia");
		expect(unit?.previousSibling?.textContent).toBe(" ");
	});

	it("the CBD line on the page: no distance part, its multi-LGA string", async () => {
		const { container } = await show("melbourne", { page: true });
		expect(line(container, ".u-media-facts")).toBe(
			"City of Melbourne, City of Port Phillip",
		);
		expect(line(container, ".u-media-facts-small")).toBe(
			"54,941 people (2021 census) · 6.5 km²",
		);
	});

	it("the CBD in the narrow faces: the two LGAs, which fit the budget", async () => {
		const compact = await show("melbourne", { compact: true });
		expect(line(compact.container, ".u-media-facts")).toBe(
			"City of Melbourne, City of Port Phillip · Facts: Wikipedia",
		);
		/* The compact credit still renders. */
		const credit =
			compact.container.querySelector<HTMLAnchorElement>(".u-media-facts a");
		expect(credit?.textContent).toBe("Facts: Wikipedia");
		expect(credit?.getAttribute("href")).toBe(fact("melbourne").source);
		compact.unmount();
		const thumb = await show("melbourne");
		expect(line(thumb.container, ".u-media-facts")).toBe(
			"City of Melbourne, City of Port Phillip",
		);
		expect(
			thumb.container.querySelector(".u-media-facts-small"),
		).not.toBeNull();
	});

	it("a multi-LGA string gives way to the postcode in the narrow faces, and stays whole elsewhere", async () => {
		/* bundoora: "16 km north-east of the city · City of Banyule, City of
		   Darebin, City of Whittlesea · Postcode 3083" (79 characters). */
		const compact = await show("bundoora", { compact: true });
		expect(line(compact.container, ".u-media-facts")).toBe(
			"16 km north-east of the city · Postcode 3083 · Facts: Wikipedia",
		);
		expect(
			compact.container.querySelector(".u-media-facts a")?.textContent,
		).toBe("Facts: Wikipedia");
		compact.unmount();

		const thumb = await show("bundoora");
		expect(line(thumb.container, ".u-media-facts")).toBe(
			"16 km north-east of the city · Postcode 3083",
		);
		thumb.unmount();

		/* The phone sheet and the page show every part. */
		const full =
			"16 km north-east of the city · City of Banyule, City of Darebin, City of Whittlesea · Postcode 3083";
		windowWidth(true);
		const phone = await show("bundoora");
		expect(block(phone.container)?.dataset.variant).toBe("banner");
		expect(line(phone.container, ".u-media-facts")).toBe(full);
		phone.unmount();

		const page = await show("bundoora", { page: true });
		expect(line(page.container, ".u-media-facts")).toBe(full);
	});

	it("a population year that is not a census reads as a plain year", async () => {
		const { container } = await show("somerville", { page: true });
		expect(line(container, ".u-media-facts-small")).toBe(
			"19,370 people (2025) · 38 km²",
		);
		expect(container.textContent).not.toContain("census");
	});

	it("a suburb with only some facts: no dangling separator, and still its credit", async () => {
		const { container } = await show("tooradin");
		expect(line(container, ".u-media-facts")).toBe(
			"65 km south-east of the city",
		);
		expect(container.querySelector(".u-media-facts-small")).toBeNull();
		expect(container.querySelector(".u-media-credit")?.textContent).toBe(
			"Facts: Wikipedia",
		);
	});

	it("facts with nothing to say show no lines and no facts credit", async () => {
		const { container } = await show("spare", { page: true });
		expect(container.querySelector(".u-media-facts")).toBeNull();
		expect(container.querySelector(".u-media-facts-small")).toBeNull();
		expect(
			container.querySelector(".u-media-credit")?.textContent,
		).not.toContain("Facts");
	});

	it("compact with nothing to say renders nothing, photo or not", async () => {
		const { container } = await show("spare", { compact: true });
		expect(block(container)).toBeNull();
		expect(container.querySelector("img")).toBeNull();
	});

	it("no facts at all (and no photo) renders nothing", async () => {
		const { container } = await show("nowhere", { page: true });
		expect(block(container)).toBeNull();
		expect(container.textContent).toBe("");
	});

	it("renders nothing while the files load — no placeholder — and the lines once they land", async () => {
		const releases: Array<() => void> = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string): Promise<Response> => {
				await new Promise<void>((resolve) => {
					releases.push(resolve);
				});
				return {
					ok: true,
					json: async () =>
						url === MEDIA.facts ? factsFixture : photosFixture,
				};
			}),
		);
		const { container } = render(<SuburbMedia suburbId="brighton" />);
		/* Both requests are out once the lazy block has mounted. */
		await waitFor(() => {
			expect(releases).toHaveLength(2);
		});
		expect(block(container)).toBeNull();
		expect(container.textContent).toBe("");
		for (const release of releases) release();
		await settle();
		expect(line(container, ".u-media-facts")).toBe(EXAMPLE_LINE_1);
	});

	it("never renders a heading in any face", async () => {
		const faces = [
			{ props: { compact: true }, phone: false },
			{ props: {}, phone: false },
			{ props: { page: true }, phone: false },
			{ props: {}, phone: true },
		];
		for (const { props, phone } of faces) {
			windowWidth(phone);
			const { container, unmount } = await show("melbourne", props);
			expect(container.querySelectorAll("h1,h2,h3,h4,h5,h6")).toHaveLength(0);
			unmount();
		}
	});
});

describe("the lazy wrapper (SuburbMedia.tsx)", () => {
	it("renders nothing synchronously, then the block with its facts text once the chunk and the files land", async () => {
		const { container } = render(<SuburbMedia suburbId="brighton" />);
		/* The Suspense fallback is null and the data has not loaded: no
		   element at all, so D's layout cannot shift for a placeholder. */
		expect(container.textContent).toBe("");
		expect(container.firstElementChild).toBeNull();
		await waitFor(() => {
			expect(line(container, ".u-media-facts")).toBe(EXAMPLE_LINE_1);
		});
		expect(block(container)?.dataset.variant).toBe("thumb");
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("passes its props through to the block: compact and page", async () => {
		const compact = render(<SuburbMedia suburbId="brighton" compact />);
		await waitFor(() => {
			expect(block(compact.container)?.dataset.variant).toBe("compact");
		});
		expect(compact.container.querySelector(".u-media-facts-small")).toBeNull();
		const full = render(<SuburbMedia suburbId="brighton" page />);
		await waitFor(() => {
			expect(block(full.container)?.dataset.variant).toBe("page");
		});
		expect(line(full.container, ".u-media-facts-small")).toBe(EXAMPLE_LINE_2);
	});
});
