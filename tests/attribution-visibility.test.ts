/**
 * Round 5: the map attribution (the credits) must be visible from the
 * moment the control mounts — never gated on the map's `load` event.
 *
 * The regression this pins: main b22c8945 hid `.maplibregl-ctrl-attrib`
 * with `display:none` until `.map-shell[data-map-ready="true"]` flipped,
 * and `data-map-ready` is set by the map's `load` handler. On WebKit in
 * CI that event fires 9–12 s late, so the WebKit e2e attribution gate
 * failed the full 10 s window while the control sat mounted and hidden
 * (docs/QA-REPORT.md round 5; the artifact's DOM snapshot shows the
 * element resolving hidden for all 17 polls).
 *
 * Credits are a standing surface, not a post-load decoration: a slow or
 * partly failed map must still show them. The anti-flash work the round-4
 * CSS was doing stays — the loading veil covers the control until lift,
 * and AttributionCollapsed keeps it collapsed — only the `load` gate is
 * forbidden. The stylesheet is read as text (the same readFileSync
 * pattern as tests/geography.test.ts, outside the app's tsc scope;
 * vitest stubs `*.css?raw` imports, so the file is read directly), and
 * the gate fails at the source if any rule hides the attribution while
 * the map is not ready.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(
	new URL("../src/map/MapView.css", import.meta.url),
	"utf8",
);

describe("attribution visibility (MapView.css)", () => {
	it("never hides the attribution control while the map is not ready", () => {
		expect(css).not.toContain(
			'[data-map-ready="false"] .maplibregl-ctrl-attrib',
		);
	});

	it("still caps the compact control so the credit line cannot spill", () => {
		expect(css).toContain(".map-shell .maplibregl-ctrl-attrib");
		expect(css).toMatch(
			/\.map-shell \.maplibregl-ctrl-attrib[^}]*max-block-size/,
		);
	});
});
