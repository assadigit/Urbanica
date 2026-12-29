// @vitest-environment jsdom
import type { ReactElement } from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDataLoaderForTests } from "../core/loader";
import { QuickFacts } from "./QuickFacts";
import { factsFixture, photosFixture } from "./fixtures";
import { MEDIA } from "./schema";
import { COMPACT_LINE_BUDGET, locationLine } from "./strings";
import { SuburbMedia } from "./SuburbMedia";
import { __resetMediaForTests } from "./useMedia";

/*
	The compact face steps down until D's "Read the full guide" button is
	inside the panel again (useCompactFit). jsdom lays nothing out, so the
	geometry is stubbed: every element's box comes from two numbers — the
	panel's bottom and the button's bottom — and the test moves the button.
*/

type Response = { ok: boolean; json: () => Promise<unknown> };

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

const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
	});

const windowWidth = (matches: boolean) => {
	const mql = {
		matches,
		addEventListener: () => {},
		removeEventListener: () => {},
	};
	vi.stubGlobal("matchMedia", () => mql);
};

/*
	The stubbed layout: the panel's bottom edge, where the button sits without
	the block, and what each step of the block adds above it (measured in the
	browser: 29 px for two lines, 14.4 px for one).
*/
let layout = { panelBottom: 610, buttonBottom: 575, twoLines: 29, oneLine: 14.4 };
const stubLayout = () =>
	vi
		.spyOn(HTMLElement.prototype, "getBoundingClientRect")
		.mockImplementation(function (this: HTMLElement) {
			let bottom = layout.panelBottom;
			if (this.classList.contains("u-preview-more")) {
				const step = document.querySelector<HTMLElement>('[data-testid="suburb-media"]')?.dataset.fit ?? "2";
				const added =
					step === "0" ? layout.twoLines : step === "1" ? layout.oneLine : 0;
				bottom = layout.buttonBottom + added;
			}
			return { bottom, top: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) };
		});

/** D's panel around the block: the name, the block, the guide button. */
function Panel({ suburbId }: { suburbId: string }) {
	return (
		<div data-testid="preview-panel" className="u-panel-compact">
			<h2>{suburbId}</h2>
			<SuburbMedia suburbId={suburbId} compact />
			<a className="u-btn u-btn-primary u-preview-more" href="/x">
				Read the full guide
			</a>
		</div>
	);
}

let fetchMock: ReturnType<typeof serve>;

beforeEach(() => {
	__resetDataLoaderForTests();
	__resetMediaForTests();
	fetchMock = serve();
	vi.stubGlobal("fetch", fetchMock);
	windowWidth(false);
	layout = { panelBottom: 610, buttonBottom: 575, twoLines: 29, oneLine: 14.4 };
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	__resetDataLoaderForTests();
	__resetMediaForTests();
});

async function show(suburbId: string, ui?: ReactElement) {
	const view = render(ui ?? <Panel suburbId={suburbId} />);
	await waitFor(() => {
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
	await settle();
	await settle();
	return view;
}

const media = (container: HTMLElement) =>
	container.querySelector<HTMLElement>('[data-testid="suburb-media"]');

describe("the compact face fits D's panel (useCompactFit)", () => {
	it("keeps the two-line facts while the guide button stays inside the panel", async () => {
		stubLayout();
		const { container } = await show("carlton");
		const block = media(container);
		expect(block?.dataset.fit).toBe("0");
		expect(block?.hasAttribute("hidden")).toBe(false);
		expect(block?.textContent).toContain("3 km north of the city");
		expect(block?.textContent).toContain("City of Melbourne");
		expect(block?.textContent).toContain("Facts: Wikipedia");
	});

	it("steps down to one line, then to nothing, when the button is pushed out", async () => {
		stubLayout();
		// the two-line block pushes the button past the panel (595 + 29 > 610); one line leaves it inside (595 + 14.4)
		layout = { panelBottom: 610, buttonBottom: 595, twoLines: 29, oneLine: 14.4 };
		const { container } = await show("carlton");
		const one = media(container);
		expect(one?.dataset.fit).toBe("1");
		expect(one?.hasAttribute("hidden")).toBe(false);
		expect(one?.textContent).toBe("3 km north of the city · Facts: Wikipedia");
	});

	it("shows nothing when even one line pushes the button out", async () => {
		stubLayout();
		layout = { panelBottom: 610, buttonBottom: 600, twoLines: 29, oneLine: 14.4 };
		const { container } = await show("carlton");
		const none = media(container);
		expect(none?.dataset.fit).toBe("2");
		expect(none?.hasAttribute("hidden")).toBe(true);
		expect(none?.textContent).toBe("");
	});

	it("measures afresh for the next suburb", async () => {
		stubLayout();
		layout = { panelBottom: 610, buttonBottom: 600, twoLines: 29, oneLine: 14.4 };
		const { container, rerender } = await show("carlton");
		expect(media(container)?.dataset.fit).toBe("2");
		// a panel with room again (a taller window): the block is shown in full again
		layout = { panelBottom: 610, buttonBottom: 575, twoLines: 29, oneLine: 14.4 };
		fetchMock.mockClear();
		rerender(<Panel suburbId="melbourne" />);
		await settle();
		await settle();
		expect(media(container)?.dataset.fit).toBe("0");
		expect(media(container)?.textContent).toContain("City of Melbourne");
	});

	it("never hides the block outside a panel with a guide button", async () => {
		stubLayout();
		layout = { panelBottom: 0, buttonBottom: 1000, twoLines: 29, oneLine: 14.4 };
		const { container } = await show("carlton", <SuburbMedia suburbId="carlton" compact />);
		expect(media(container)?.dataset.fit).toBe("0");
		expect(media(container)?.hasAttribute("hidden")).toBe(false);
	});
});

describe("the one-line budget", () => {
	it("keeps the distance and drops the LGA and postcodes; the CBD falls back to its population line", () => {
		const carlton = factsFixture.suburbs.carlton;
		const melbourne = factsFixture.suburbs.melbourne;
		if (!carlton || !melbourne) throw new Error("fixtures");
		expect(locationLine(carlton, COMPACT_LINE_BUDGET)).toBe(
			"3 km north of the city",
		);
		expect(locationLine(melbourne, COMPACT_LINE_BUDGET)).toBe("");
		const { container } = render(
			<QuickFacts facts={melbourne} variant="compact" budget={COMPACT_LINE_BUDGET} />,
		);
		expect(container.textContent).toContain("Facts: Wikipedia");
		expect(container.textContent).not.toContain("City of Melbourne");
	});
});
