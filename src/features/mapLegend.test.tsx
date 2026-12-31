// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultOverlays, useOverlays } from "../core/store";
import { MapLegend } from "./ScopeCard";
import { useLandUseLayer } from "./landUse";
import { useSeifaLayer } from "./seifa";

/**
 * The floating map key after the release merge: the map-detail round's
 * overlay control (orchestrator/CONTRACTS-DETAIL §9 rows — the layers
 * switch and their symbols) with main's socio-economic profile group
 * appended beneath them: the SEIFA round's switch and, while it is on,
 * its five band rows, the missing-data row and the note. The static
 * pre-v1.3 symbol groups stay retired (the release merge `b70b8e0e`:
 * the round's swatches already explain the symbols the map paints), so
 * this file pins the merged shape — §9 rows first, the SEIFA group
 * after — and the switch behaviour legendDetail.test.tsx covered on
 * main before the static groups were retired.
 */

beforeEach(() => {
	localStorage.clear();
	useOverlays.setState({ overlays: defaultOverlays() });
	useSeifaLayer.setState({ on: false });
	useLandUseLayer.setState({ on: false });
});

afterEach(() => {
	cleanup();
	localStorage.clear();
	useSeifaLayer.setState({ on: false });
	useLandUseLayer.setState({ on: false });
});

describe("the floating map key (§9 rows + the boundary group + the socio-economic group)", () => {
	it("holds the round's overlay rows with the boundary and socio-economic groups beneath them", () => {
		const { container } = render(<MapLegend />);
		const body = container.querySelector<HTMLElement>(".u-map-legend-body");
		expect(body).not.toBeNull();
		const rows = [...(body?.querySelectorAll<HTMLElement>(".u-layer-row[data-overlay]") ?? [])];
		expect(rows.filter((row) => !row.classList.contains("u-layer-sub")).map((row) => row.dataset.overlay)).toEqual([
			"streets",
			"transit",
			"shopping",
			"landmarks",
			"parks",
			"taxi",
			"services",
			"facilities",
		]);
		/* the Melbourne boundary group joins the key after the §9 rows
		   (boundary-toggle feature), the area-character group after it: the
		   land-use and socio-economic switches, one choropleth at a time */
		const groups = [...(body?.querySelectorAll<HTMLElement>(".u-legend-group") ?? [])];
		expect(groups.map((group) => group.dataset.group)).toEqual(["melbourne-boundaries", "area-character"]);
		expect(groups[0].querySelector("h3.u-legend-heading")?.textContent).toBe("Melbourne boundaries");
		expect(body?.querySelector<HTMLInputElement>('input[data-testid="overlay-melbourne-city"]')).not.toBeNull();
		expect(body?.querySelector<HTMLInputElement>('input[data-testid="overlay-greater-melbourne"]')).not.toBeNull();
		expect(groups[1].querySelector("h3.u-legend-heading")?.textContent).toBe("Area character");
		expect(body?.querySelector<HTMLInputElement>('input[data-testid="land-use-switch"]')).not.toBeNull();
		expect(body?.querySelector<HTMLInputElement>('input[data-testid="seifa-switch"]')).not.toBeNull();
	});

	it("the boundary switches are off by default; ticking one writes its store flag, persists it and shows its note", () => {
		const { container } = render(<MapLegend />);
		const body = container.querySelector<HTMLElement>(".u-map-legend-body");
		/* off by default: the boundary overlays are opt-in emphases (the
		   owner's "off - on by toggle") and the calm map opens clean */
		expect(body?.querySelector('[data-entry="melbourne-city-note"]')).toBeNull();
		expect(body?.querySelector('[data-entry="greater-melbourne-note"]')).toBeNull();
		const melbourne = body?.querySelector<HTMLInputElement>('input[data-testid="overlay-melbourne-city"]');
		const greater = body?.querySelector<HTMLInputElement>('input[data-testid="overlay-greater-melbourne"]');
		if (!melbourne || !greater) throw new Error("the boundary switches did not render");
		expect(melbourne.checked).toBe(false);
		expect(greater.checked).toBe(false);
		/* the City of Melbourne switch writes the store flag and persists
		   the choice per device like every overlay group */
		fireEvent.click(melbourne);
		expect(useOverlays.getState().overlays.melbourneCity).toBe(true);
		expect(useOverlays.getState().overlays.greaterMelbourne).toBe(false);
		expect(JSON.parse(localStorage.getItem("urbanica.overlays.v1") ?? "null").melbourneCity).toBe(true);
		/* the note explains what the overlay shows while it is on; the
		   Greater Melbourne switch stays independent */
		expect(body?.querySelector('[data-entry="melbourne-city-note"]')).not.toBeNull();
		expect(body?.textContent).toContain("The City of Melbourne council boundary");
		expect(body?.querySelector('[data-entry="greater-melbourne-note"]')).toBeNull();
		fireEvent.click(greater as HTMLInputElement);
		expect(useOverlays.getState().overlays.greaterMelbourne).toBe(true);
		expect(body?.textContent).toContain("Greater Melbourne — tinted and edged more strongly");
	});

	it("the socio-economic switch is off by default; ticking it shows the five bands, the missing row and the note", () => {
		const { container } = render(<MapLegend />);
		const body = container.querySelector<HTMLElement>(".u-map-legend-body");
		/* off by default: the calm map is the first impression (main's round) */
		expect(body?.querySelector('[data-entry="seifa-highest"]')).toBeNull();
		const toggle = body?.querySelector<HTMLInputElement>('input[data-testid="seifa-switch"]');
		if (!toggle) throw new Error("the seifa switch did not render");
		expect(toggle.checked).toBe(false);
		fireEvent.click(toggle);
		expect(useSeifaLayer.getState().on).toBe(true);
		/* the bands render in decile order — highest first, like the map's
		   five teal bands — then the missing fill and the note row */
		const entries = [...(body?.querySelectorAll<HTMLElement>("[data-entry^='seifa-']") ?? [])].map(
			(el) => el.dataset.entry,
		);
		expect(entries).toEqual([
			"seifa-switch",
			"seifa-highest",
			"seifa-upper-middle",
			"seifa-middle",
			"seifa-lower-middle",
			"seifa-lowest",
			"seifa-missing",
			"seifa-note",
		]);
		expect(body?.textContent).toContain("Upper-income · deciles 9–10");
		expect(body?.textContent).toContain("No ABS score");
	});
});
