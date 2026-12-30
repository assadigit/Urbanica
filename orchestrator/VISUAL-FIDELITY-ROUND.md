# Round 2 — Visual Fidelity & Spec Compliance (orchestrator brief)

**Base:** `main` `ed4de8e` (geographic-integrity round promoted 2026-12-29). **Integration branch:** `integration/visual-fidelity`. **Contract:** `geo-map/1.0` + this amendment. Ownership and rules: `orchestrator/OWNERSHIP-MANIFEST.md`, `orchestrator/AGENT-RULES.md` (same lanes; branch names `agent/b-map-fidelity`, `agent/c-ui-fidelity`, `agent/e-qa-fidelity`).

## 1. Why this round exists

The owner compared the live map with `visual/urbanica-visual-concept.png` and found it "bland and black and white". Diagnosis on `main` (Playwright against the built app, 2026-12-29):

- **Regression (must fix first).** `src/map/style.ts` → `sources()` never registers the `water` and `parks` sources, while `buildStyle()` adds their layers as soon as the scenery arrives. MapLibre rejects the diffed style (`layers[8]: source "water" not found`, `layers[10]: source "parks" not found`), so the whole update aborts: **Port Phillip Bay, Western Port, every park, the regional context and the station dots have not rendered since PR #37.** The verified style after load contains only background, fade, LGAs, suburbs, streets and the perimeter.
- **Palette.** Active land is `#f4f6f8` on a `#ffffff` canvas — nearly indistinguishable; council labels and markers are pure near-black. The concept (mood reference only, never a data source) is a warm atlas: ivory land, blue water, green parks, teal perimeter, navy labels, a target-style central-city marker.

The spec requires the colour, not just the concept: `spec.md` §9.2 "Light, restrained land palette; subtly differentiated green/neutral land and parks … Preserve actual Port Phillip Bay and Western Port geometry"; `docs/SPEC.md` "water, main parks everywhere".

## 2. Palette amendment (CONTRACTS §5.6 — names are the contract; Agent B sets the values in `src/map/theme.ts`, Agent C imports them)

| Token | Meaning | Target value | Constraint |
|---|---|---|---|
| `canvas` | page/outside-metro canvas | `#ffffff` | unchanged |
| `land` | active 31-LGA land | warm ivory `#f5f4ec` | must read distinctly from the white canvas at every zoom (the perimeter plus this tone = "open") |
| `water` | bays, rivers, lakes | soft blue `#cfe2f5` | visible at the overview; never covered by the fade |
| `waterLine` | river/shore line | `#a9c9e8` | |
| `park` | parks and reserves | `#cfe6c4` | visible at the overview |
| `regionalLand` / `regionalOutline` | out-of-scope context | `#eef0f3` / `#dde2e7` | faintly visible within ~10–15 km outside the perimeter, dissolving to white with distance |
| `perimeter` | derived metropolitan perimeter | `#1f7a8c` | crisp at every zoom; a very soft outer shadow is allowed, no glow |
| `councilLabel` | council names | deep navy `#1d2f4e` | ≥ 4.5:1 on land, water, park and regional fills; semibold |
| `label` | locality names | `#5c6270` | unchanged (≥ 4.5:1 everywhere) |
| `centralCity` / `centralCityInk` | central-city marker and callout | navy `#1f3a5f` | target marker (ring + dot) and a navy pill with white text; restrained |
| `centreDot` | activity-centre marker | `#1f3a5f` with white halo | |
| `lockLabel` | "Outside MVP coverage" lock marker and text | `#6b7280` | ≥ 4.5:1 on white; sparse (≤ 3), never inside active coverage |
| `accentTeal` | logo mark and brand dot in the shell | `#1f7a8c` | Agent C |

Everything else in `docs/UI-UX-LAWS.md` still applies: white/soft-white UI surfaces, no neon, no dark vignette, no blur, no hard gradient bands, no decorative clutter, geometry never altered by a treatment.

## 3. Deliverables by lane

**Agent B — map (`src/map/**`, `src/layers/**`, `index.html`)**
1. Register the `water` and `parks` sources; add a unit test that, for a full `MapData`, every layer in `buildStyle()` references a source that exists in the style (and that water/parks layers exist when their data is present).
2. Apply the palette amendment; make sure water and parks paint at the overview and at every zoom, above the fade; keep the perimeter crisp above everything.
3. Regional context faintly visible near the perimeter (verify on a screenshot by sampling pixels, not from parameters).
4. Central-city target marker + navy pill callout; navy semibold council labels; activity-centre dots in navy.
5. Up to three restrained lock markers with the text "Outside MVP coverage" on regional LGAs adjacent to the perimeter (e.g. Mitchell, Macedon Ranges, Greater Geelong), `aria-label="Outside current MVP coverage"`, fading with the regional context; never inside active coverage.
6. Zoom controls as round white buttons with a soft shadow, plus a "Metropolitan view" reset button (fits the derived boundary; accessible name; reduced motion honoured).
7. Stretch: raise desktop council labels at 1280×800 to ≥ 29 with leader lines for the small inner LGAs.
8. Evidence: before/after screenshots at 1280×800, 1024×768 and 390×844; pixel samples proving water (Port Phillip Bay ≈ 144.95, −38.30), a park (Royal Park ≈ 144.955, −37.781) and regional context (Mitchell ≈ 144.72, −37.40 just north of the perimeter) render; all gates green.

**Agent C — shell (`src/design/**`, `src/features/**`, `src/i18n/**`, `src/app/**`)**
1. Header: a small teal logo mark (inline SVG, decorative) before the wordmark; brand dot in `accentTeal`.
2. Scope card: a restrained inline-SVG skyline strip at the top (decorative, `aria-hidden`), a "31 council areas" pill with a location-pin icon shown only when the data has exactly 31 councils, the existing legend (swatches import `theme`), the council index and key centres.
3. Keep white surfaces, quiet borders, ≥ 44 px targets, WCAG AA. Evidence screenshots at the three viewports.

**Agent E — QA (`tests/**`, `playwright.config.ts`, `scripts/e2e/**`, `docs/QA-REPORT.md`, `docs/qa/**`)**
1. Add gates that would have caught the regression: after settle at the overview, pixel-sample the canvas for water, park and regional-context colours at the coordinates above (tolerance bands documented); keep the DOM hook gates.
2. Contrast of every new colour against every fill; accessible names of the lock markers and the reset button; reduced motion.
3. Write `docs/SPEC-COMPLIANCE.md`: every requirement of `spec.md` §8, §9, §10, §14 and `docs/UI-UX-LAWS.md` §2–§8 as a row — status `pass` / `partial` / `fail` / `blocked`, the evidence (test id, screenshot, file) and the honest note. No row may say pass without evidence produced on this branch.
4. Re-run the full suite; refresh `docs/qa/`; update `docs/QA-REPORT.md`.

**Orchestrator**: reviews, merges, runs the full gates, promotes to `main` (deploy via CI), verifies live, corrects the previous report's over-claims.
