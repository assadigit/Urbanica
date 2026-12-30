// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The shell's brand teal (visual-fidelity round, palette §2 `accentTeal`).
 * The token belongs to Agent B's map theme and is not on every branch this
 * shell builds against, so the bridge reads it by key: absent → the CSS
 * literal in tokens.css applies; present → it is published as
 * `--u-map-teal` on the root element.
 */
afterEach(() => {
	cleanup();
	vi.doUnmock("../map/theme");
	vi.resetModules();
	document.documentElement.style.removeProperty("--u-map-teal");
});

describe("brandTeal", () => {
	it("is undefined while the map theme has no accentTeal token (tokens.css supplies the value)", async () => {
		vi.doMock("../map/theme", async (importOriginal) => {
			const actual = await importOriginal<typeof import("../map/theme")>();
			const withoutTeal: Record<string, unknown> = { ...actual.theme };
			delete withoutTeal.accentTeal;
			return { theme: withoutTeal };
		});
		vi.resetModules();
		const { brandTeal } = await import("./brand");
		expect(brandTeal).toBeUndefined();
	});

	it("reads theme.accentTeal once the token lands and copies it onto :root as --u-map-teal", async () => {
		vi.doMock("../map/theme", async (importOriginal) => {
			const actual = await importOriginal<typeof import("../map/theme")>();
			return { theme: { ...actual.theme, accentTeal: "#0a7a8c" } };
		});
		vi.resetModules();
		const { brandTeal, syncBrandTeal } = await import("./brand");
		expect(brandTeal).toBe("#0a7a8c");
		syncBrandTeal(document.documentElement);
		expect(document.documentElement.style.getPropertyValue("--u-map-teal")).toBe("#0a7a8c");
	});

	it("does not write an inline value while the token is absent, so the token literal wins", async () => {
		vi.doMock("../map/theme", async (importOriginal) => {
			const actual = await importOriginal<typeof import("../map/theme")>();
			const withoutTeal: Record<string, unknown> = { ...actual.theme };
			delete withoutTeal.accentTeal;
			return { theme: withoutTeal };
		});
		vi.resetModules();
		const { syncBrandTeal } = await import("./brand");
		syncBrandTeal(document.documentElement);
		expect(document.documentElement.style.getPropertyValue("--u-map-teal")).toBe("");
	});

	it("is published by the map screen on mount (Home)", async () => {
		vi.doMock("../map/theme", async (importOriginal) => {
			const actual = await importOriginal<typeof import("../map/theme")>();
			return { theme: { ...actual.theme, accentTeal: "#0a7a8c" } };
		});
		vi.resetModules();
		const { default: Home } = await import("../features/Home");
		render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);
		expect(document.documentElement.style.getPropertyValue("--u-map-teal")).toBe("#0a7a8c");
	});
});

describe("LogoMark", () => {
	it("is decorative: the wordmark link keeps the name 'Urbanica' alone", async () => {
		const { default: Home } = await import("../features/Home");
		const { getAllByRole } = render(
			<MemoryRouter>
				<Home />
			</MemoryRouter>,
		);
		const logo = getAllByRole("link", { name: "Urbanica" });
		expect(logo).toHaveLength(1);
		const mark = logo[0].querySelector("svg.u-logo-mark");
		expect(mark?.getAttribute("aria-hidden")).toBe("true");
		expect(mark?.getAttribute("focusable")).toBe("false");
		/* two peaks, drawn as strokes (the colour comes from CSS) */
		expect(mark?.querySelectorAll("path.u-logo-peak").length).toBe(2);
	});
});
