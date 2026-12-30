// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Icon, type IconSize, type IconTone } from "./Icon";

afterEach(cleanup);

function svg(container: HTMLElement) {
	const el = container.querySelector("svg");
	if (el === null) throw new Error("no svg rendered");
	return el;
}

describe("Icon", () => {
	it("is decorative by default: hidden from assistive technology, not a tab stop, no tooltip", () => {
		const { container, queryAllByRole } = render(<Icon name="search" />);
		const el = svg(container);
		expect(el.getAttribute("aria-hidden")).toBe("true");
		expect(el.getAttribute("focusable")).toBe("false");
		expect(el.hasAttribute("tabindex")).toBe(false);
		expect(el.hasAttribute("role")).toBe(false);
		expect(el.querySelector("title")).toBeNull();
		expect(queryAllByRole("img")).toHaveLength(0);
	});

	it("renders Tabler's outline geometry and inherits colour", () => {
		const { container } = render(<Icon name="close" />);
		const el = svg(container);
		expect(el.getAttribute("viewBox")).toBe("0 0 24 24");
		expect(el.getAttribute("fill")).toBe("none");
		expect(el.getAttribute("stroke")).toBe("currentColor");
		expect(el.getAttribute("stroke-linecap")).toBe("round");
		expect(el.classList.contains("tabler-icon")).toBe(true);
	});

	it("defaults to the md size and the inherit tone", () => {
		const el = svg(render(<Icon name="search" />).container);
		expect(el.classList.contains("u-icon")).toBe(true);
		expect(el.classList.contains("u-icon-md")).toBe(true);
		for (const cls of ["u-icon-xs", "u-icon-sm", "u-icon-lg", "u-icon-muted", "u-icon-accent"]) {
			expect(el.classList.contains(cls)).toBe(false);
		}
	});

	const sizes: [IconSize, string][] = [
		["xs", "u-icon-xs"],
		["sm", "u-icon-sm"],
		["md", "u-icon-md"],
		["lg", "u-icon-lg"],
		["xl", "u-icon-xl"],
		["2xl", "u-icon-2xl"],
	];
	it.each(sizes)("size %s maps to the %s class", (size, cls) => {
		const el = svg(render(<Icon name="search" size={size} />).container);
		expect(el.classList.contains(cls)).toBe(true);
		const others = sizes.map(([, c]) => c).filter((c) => c !== cls);
		for (const other of others) expect(el.classList.contains(other)).toBe(false);
	});

	const tones: [IconTone, string][] = [
		["muted", "u-icon-muted"],
		["normal", "u-icon-normal"],
		["accent", "u-icon-accent"],
	];
	it.each(tones)("tone %s maps to the %s class", (tone, cls) => {
		const el = svg(render(<Icon name="search" tone={tone} />).container);
		expect(el.classList.contains(cls)).toBe(true);
	});

	it("a title makes it a named image instead of decorative", () => {
		const { container, getByRole } = render(<Icon name="search" title="Search suburbs" />);
		const el = svg(container);
		expect(getByRole("img", { name: "Search suburbs" })).toBe(el);
		expect(el.hasAttribute("aria-hidden")).toBe(false);
		expect(el.getAttribute("focusable")).toBe("false");
	});

	it("inside a named control it stays decorative: the name is the control's, with no second image", () => {
		const { getByRole, queryAllByRole } = render(
			<button type="button" aria-label="Clear the selected suburb">
				<Icon name="close" size="lg" />
			</button>,
		);
		expect(getByRole("button", { name: "Clear the selected suburb" })).toBeTruthy();
		expect(queryAllByRole("img")).toHaveLength(0);
	});

	it("appends the caller's class", () => {
		const el = svg(render(<Icon name="chevronDown" className="u-chevron" />).container);
		expect(el.classList.contains("u-chevron")).toBe(true);
		expect(el.classList.contains("u-icon")).toBe(true);
	});

	it("rejects props that would bypass the tokens (checked by the compiler)", () => {
		// Created, not rendered: an unregistered name has no component to render.
		// @ts-expect-error stroke is not a prop — the token in icons.css decides the weight
		const stroke = <Icon name="search" stroke={3} />;
		// @ts-expect-error pixel sizes are not a prop — use a size token
		const pixels = <Icon name="search" size={22} />;
		// @ts-expect-error colour is not a prop — inherit it or use a tone
		const colour = <Icon name="search" color="red" />;
		// @ts-expect-error only registered names render — no arbitrary glyphs
		const unknown = <Icon name="tram" />;
		expect([stroke, pixels, colour, unknown]).toHaveLength(4);
	});
});
