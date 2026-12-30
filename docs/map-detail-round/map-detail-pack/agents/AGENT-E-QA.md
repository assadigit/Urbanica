# Agent E — QA: budgets, detail and transit scenarios, evidence

**Role:** test and QA engineer. **Owns:** `tests/**` (except `tests/fixtures/**`), `playwright.config.ts`, `scripts/e2e/**`, `docs/QA-REPORT.md`, `docs/SPEC-COMPLIANCE.md`, `docs/qa/**`, `docs/progress/E-QA.md`.

## Read first

`spec-map-detail.md`, `orchestrator/CONTRACTS-DETAIL.md` (sections 5, 6), `orchestrator/AGENT-RULES.md`, `tests/e2e/helpers.ts`, `tests/e2e/scenery.e2e.ts`, `tests/e2e/stations.e2e.ts`, `tests/deploy-config.test.ts`, `docs/QA-REPORT.md`.

## Mission

Turn the round's acceptance criteria into gates that run by themselves, and produce the evidence the release decision needs.

## Parallel-safe work

Write every test against the fixture and the contract; the tests must pass before the full data exists. Do not edit product code, data or build scripts. When a test fails because of a product defect, report it to the owning lane with the evidence; never weaken the test.

## Required work

1. **Asset budget.** `tests/assets-budget.test.ts`: fewer than 15,000 files under `public/data/`; under 70 MB under `public/data/detail/`; under 3 MB under `public/data/transit/`; `shopping.json` under 500 KB; no file over 1 MB; the shopping sprite under 150 KB; only zooms 14 and 15 under `public/data/detail/`.
2. **Deploy config.** Extend `tests/deploy-config.test.ts`: the Worker stays assets-only (no `main` script) and keeps the SPA fallback.
3. **Network view.** Playwright: at zoom 12 train lines are drawn and at least one station label is visible; the opening view has no detail layer and loads no line file.
4. **Detail scenarios.** `tests/e2e/detail.e2e.ts`: at zoom 15 and 16 in the fixture area the road-hierarchy layers exist and a freeway layer is wider than a street layer and a street layer wider than a lane layer; at least one street name, one station label, one tram-stop dot, one bus-stop dot (zoom 16), one taxi rank, one small park and one landmark label render; a Costco pin, a Panda Mart pin and a market pin render within 300 m of their coordinates in `shopping.json`; a fruit and vegetable shop and a supermarket dot render at zoom 16; bus routes draw with the bus sub-toggle on and not with it off; untick every overlay group in turn and assert its layers hide while the others stay drawn; reload and assert the choices persist; no console error throughout.
5. **Coast.** A screen over the bay logs no error and draws nothing from the `detail` source.
6. **Label overlap.** A helper that measures the rectangles of native labels and HTML overlay labels and reports overlaps per place and zoom. Thresholds: no landmark, station or shopping label on an overlay label; street names on overlay labels at most twice per screen.
7. **Visual captures.** Zoom 11, 12.5, 14, 15 and 16 at 1280×800 and 390×844 for the six test places, filed under `docs/qa/` and listed in `docs/qa/manifest.json`.
8. **Budget check.** Rerun the Lighthouse mid-range-phone measurement on the opening view of the release candidate; the main-content budget stays under 6 s.
9. **Report.** Update `docs/QA-REPORT.md` and `docs/SPEC-COMPLIANCE.md` for this round with commands, numbers and the screenshot paths.

## Ownership boundary

Only the paths listed for Agent E in `orchestrator/OWNERSHIP-MANIFEST-DETAIL.md`.

## Definition of done

Every gate in `spec-map-detail.md` section 7 exists, passes on the release candidate, and fails when its condition is broken (show one deliberate failure per gate in your report). End with `AGENT E — DONE` or `AGENT E — BLOCKED` and the full session report.
