# QA Report — Geographic Integrity & Map Experience pack (Agent E)

**Session 1 — harness and contract-driven gates.** Every number below was measured in this session on branch `agent/e-qa`; nothing is claimed that was not run. The integrated pass (after A, D, B and C merge) replaces §3 with the final numbers.

## 1. Environment

| Item | Value |
|---|---|
| Branch / base | `agent/e-qa` at contract commit `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` (`geo-map/1.0`); harness commits `c1e6593`, `39160b3`, `d9bd122`, `a212a37`, `a10e630` |
| Node / npm | v24.24.0 / 11.21.3 |
| Playwright | 1.66.1; Chromium **161.0.8219.4** (headless). WebKit and Firefox are not installed in the sandbox — the six-project suite was not run locally |
| Sandbox | Linux 5.10 x86_64, 2 CPUs, 8 GB (shared with the other lanes; timings are noisy) |
| Test server | `scripts/e2e/serve.mjs` (gzip + SPA fallback). Another worktree held 4173/4174 during this session, so the Chromium runs used `E2E_PORT=4190` (Playwright) and `--port 4180` (visual harness). Use **4180** from now on: 4190 is on the WHATWG bad-port list and Node's `fetch` refuses it |

## 2. Baseline on the contract commit — original harness (before any change by Agent E)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 93 files, **4 warnings** (non-null assertions in `tests/e2e/app.e2e.ts`), 0 errors |
| `npm test` | exit 0 — **28 files, 232 tests passed** |
| `npm run build` | exit 0 — `index-fLaVnynX.js` 378.68 KB (116.64 KB gzip), `MapCanvas-Cfp4s6kA.js` 1,068.94 KB (284.36 KB gzip); `dist/data` 3.1 MB |
| `E2E_PORT=4174 npx playwright test --project=chromium-desktop --project=chromium-phone` | exit 0 — **18 passed, 2 skipped** (station gate on the phone projects, by design), 1.5 min |
| `npx playwright test tests/e2e/budget.e2e.ts --project=chromium-phone` (original "≥ 20 suburb names" definition) | 4 runs: 1 failed (> 6 s, number not captured; cold build on the shared sandbox), then **4979 ms, 4857 ms, 4334 ms** — pass |

The baseline matches `orchestrator/BASELINE.md` §3.

## 3. Gates on this branch after the harness work

| Command | Result | Reading |
|---|---|---|
| `npm run lint` | exit 0 — **102 files, 0 errors, 0 warnings** | the 4 baseline warnings left with the `app.e2e.ts` rewrite (null guard instead of `box!`) |
| `npm test` | exit 1 — **31 files: 28 passed, 3 failed; 245 tests passed, 14 failed, 14 blocked** by suite-level missing-file errors | the 28 existing files / 232 tests are unchanged and green; the red is entirely the new data gates waiting for A and D (§5.1) |
| `npm run build` | exit 0 — identical asset hashes to the baseline | no product code touched |
| `E2E_PORT=4190 npx playwright test --project=chromium-desktop --project=chromium-phone` | exit 1 — **11 passed, 44 failed, 3 skipped** (13.2 min); the keyboard-pick test, fixed afterwards, passed in a targeted re-run on both projects (**13 passing** on this branch) | the green tests need no contract hook (deep links, attributions, the adapted fly-to and station gates, keyboard pick + Escape); the red waits for B's hooks and A/D's files (§5.2–5.3) |
| budget gate with the new main-content definition | **red on this branch** — no council labels exist yet | re-measure on the integrated branch; the 6 s bar is unchanged |
| `node scripts/e2e/visual.mjs --port 4180` | **19 captured, 9 unavailable, 0 errors — 19 PNGs, 4.35 MB, largest 408,267 bytes** | `docs/qa/manifest.json`; the captures are the pre-contract baseline (§6) |

## 4. Legacy assertions the contract supersedes

Each change below is the minimum needed to keep a legacy gate meaningful under the contract; every behavioural assertion that the contract does not touch is kept verbatim.

| # | Legacy assertion (file) | Contract clause | What replaced it |
|---|---|---|---|
| 1 | `app.e2e.ts` "opens on inner Melbourne with real suburb names": > 60 (desktop) / > 8 (phone) visible `.suburb-label` at `/`, including "Carlton" | §5.3 overview band — "No locality labels"; §5.4 opening view — full metropolitan overview; §7 floors | "opens on the metropolitan overview": `data-zoom-band="overview"`, ≥ 20 / ≥ 10 `.lga-label[data-lga-id]`, **0** `.suburb-label`, one `.cbd-callout` |
| 2 | `app.e2e.ts` "clicking a suburb locks it; Escape clears": precondition — Carlton's label visible at the opening | §5.4 | the camera reaches inner Melbourne at the locality band through the search box, then Escape clears; hover → select → Escape assertions unchanged |
| 3 | `app.e2e.ts` "zoom buttons zoom the map and thin the labels": > 8 labels at `/` and the count **drops** after zoom-in from the opening | §5.3 — the overview shows 0 locality labels and zooming in adds them | the same drop/rise assertions run in the inner-Melbourne locality band |
| 4 | `flyto.e2e.ts` tests 1 and 3: wait for "Carlton" visible at `/` | §5.3 | test 1 waits for the painted canvas; test 3 flies to Carlton and clears the selection so Carlton is fully in view and unselected; the flight, free-area and no-move assertions are unchanged |
| 5 | `stations.e2e.ts`: wait for > 60 `.suburb-label` at `/` | §5.3 | wait for the painted canvas; the search → zoom → drag → station-name assertions are unchanged |
| 6 | `budget.e2e.ts`: main content = canvas + ≥ 20 `.suburb-label` | §5.3 / §7 — locality labels are hidden at the overview; the overview's main content is the council labels and the CBD callout | canvas + ≥ 10 visible `.lga-label[data-lga-id]` + the visible callout (the phone floors); 6 s bar, profile and measurement unchanged |

Not changed: `tests/e2e/flyto.e2e.ts` test 2 (deep link), the deep-link and attribution tests of `app.e2e.ts`, `tests/data.test.ts`, and every gate under `src/**` and `scripts/data/**`.

## 5. What waits for which lane

### 5.1 Agent A — geography (`tests/geography.test.ts`, `tests/fail-closed.test.ts`)
- `config/city.json`: the four legacy knobs (`metro.extraLgasInsideUrbanGrowthBoundary`, `metro.bboxWgs84`, `dropBelowAreaM2`, `sources.urbanGrowthArea`) must be gone (§2).
- `lgas.geojson`, `metro-boundary.geojson`, `regional-context-lgas.geojson`, `metadata.json`, `qa-report.json` are absent → 3 suite-level errors + the size budgets. `suburbs.geojson` lacks the source-identity properties, the fringe localities Warburton, Powelltown, Flinders, Cape Schanck and Yarra Junction, and carries `little-river` (Greater Geelong).
- The fail-closed gate fails on "builder must exist" until `scripts/data/build-geography.mjs` lands; the poisoning (a stub Vicmap Admin server answering the LGA layer with 30 canonical LGAs + MITCHELL) is then to be confirmed against A's real query interface.

### 5.2 Agent D — context data (`tests/context-data.test.ts`)
- `central-city-context.geojson` and `strategic-centres.geojson` are absent (6 gates). `central-precincts.geojson` is optional by contract and passes when absent.

### 5.3 Agent B — map layers (`tests/e2e/overview.e2e.ts`, `tests/e2e/a11y.e2e.ts`, the budget gate)
- `[data-testid="map"]` carries no `data-zoom-band` (29 e2e failures name it directly); no `.lga-label`, `.cbd-callout`, `.centre-marker`, `.centre-label` exist, so the §7 floors, the identity checks, the band transitions, the marker target sizes and the map-label contrast cannot be evaluated yet. The other failures fail on `/data/lgas.geojson` / `/data/strategic-centres.geojson` not being served (8) or on the budget's council labels.
- The attribution test additionally expects "Vicmap Admin" + "LGA" (§5.7).

### 5.4 Agent C — shell (`tests/e2e/overview.e2e.ts`, `tests/e2e/a11y.e2e.ts`)
- `scope-card`, `council-index`, `key-centres` are not rendered (the visual harness records them as unavailable). The gates use C's declared `data-testid`s plus the contract's accessible names ("Show {name} on the map", "Filter councils").

## 6. Visual harness

```bash
npm run build && node scripts/e2e/visual.mjs --port 4180     # writes docs/qa/*.png + manifest.json
node scripts/e2e/visual.mjs --only overview,transition --viewports desktop,phone   # subsets
```

States (CONTRACTS §7, UI-UX-LAWS §8): `overview`, `transition`, `locality-inner`, `locality-fringe` (Warburton → Flinders → Sorrento fallback, recorded), `selected` (Carlton through the search box), `legend-open`, `council-index`, `key-centres`, plus `overview` and `locality-inner` under `prefers-reduced-motion` on desktop and phone. Every shot records the observed §5.2 hooks in the manifest; a surface the build does not render is `unavailable`, never faked. Limits: each PNG < 400 KB, the set < 10 MB.

Baseline captures on `249615f` (`docs/qa/`, evidence copies in `docs/progress/evidence/E-QA/`): the legacy inner-Melbourne opening with 68 / 52 / 19 locality labels (1280 / 1024 / 390), no council labels, no callout, no markers; legend, council index and key centres unavailable; the fringe shot is Sorrento.

## 7. Tolerances and operational definitions (declared once)

| Gate | Definition |
|---|---|
| Perimeter tolerance | 100 m: clipped localities share the perimeter edge and separately simplified products move shared edges by tens of metres; a real regional leak is kilometres |
| Perimeter = union of the 31 LGAs | area within 0.5 % of the LGA sum; bbox within 1e-4°; every LGA and locality vertex inside-or-on; an independent mapshaper `-dissolve` of `lgas.geojson` clipped by the shipped perimeter within 1 % each way |
| Regional context is context only | no regional vertex strictly inside the perimeter (deeper than the tolerance) |
| Fringe regression | `suburbId` present **and** `vicnamesId` equal to the BASELINE §6 value |
| Regional exclusions | `wallan`, `kilmore`, `seymour` absent; Little River is covered by the general containment gate (it may legitimately straddle the perimeter — to confirm in A's qa-report on integration) |
| Context retrieval dates | real `YYYY-MM-DD`, ≥ 2026-01-01, ≤ UTC today + 1 day |
| Existing centre inside coverage | point inside-or-within 1 km of the perimeter (digitised points) |
| CBD not an LGA proxy | area < 50 % of the Melbourne LGA |
| Contrast | 4.5:1 (WCAG 2.2 AA, normal text): UI text vs its nearest opaque background (axe's method); map labels vs the map shell's `--u-land` / regional tone + white |
| Visible element | not `display:none` / `visibility:hidden` / opacity 0, with a non-empty box |

## 8. Findings in other lanes (path, expected vs actual, reproduction)

1. **`config/city.json` (A)** — expected (§2): no `metro.extraLgasInsideUrbanGrowthBoundary`, `metro.bboxWgs84`, `dropBelowAreaM2`, `sources.urbanGrowthArea`; actual: all four present. Repro: `npx vitest run tests/geography.test.ts -t "legacy coverage knobs"`.
2. **`public/data/suburbs.geojson` (A, legacy file)** — expected: `warburton`, `powelltown`, `flinders`, `cape-schanck`, `yarra-junction` present with their Vicnames ids and `localityName/gazettedName/vicnamesId/pfi/ufi` on every feature; actual: those five are absent (the fixed bbox), properties are `{suburbId, name, inner}` only, and `little-river` (Greater Geelong) is present. Repro: `npx vitest run tests/geography.test.ts -t "fringe regression|source identity"`.
3. **`src/map/MapView.tsx`, `src/map/MapCanvas.tsx` (B)** — expected (§5.2): `data-zoom-band` on `[data-testid="map"]`, `.lga-label[data-lga-id]`, `.cbd-callout[data-geometry-status]`, `.centre-marker[data-centre-id][data-status]`; actual: none rendered. Repro: `E2E_PORT=4180 npx playwright test tests/e2e/overview.e2e.ts --project=chromium-desktop`.
4. **`src/features/Home.tsx` (C)** — expected (§6): scope card, council index, key centres; copy "Metropolitan Melbourne" (never "Greater Melbourne"); actual: none of the three surfaces, and the panel reads "489 suburbs across greater Melbourne" (C's branch already changes the string). Repro: `E2E_PORT=4180 npx playwright test tests/e2e/overview.e2e.ts -g "scope card"`.
5. **`src/map/MapView.css` (B, observation for the label calibration)** — `.suburb-label` `#6b7280` measures 4.55:1 on land `#f7f8fa` (AA, barely), 4.23:1 on the regional tone `#eef0f3`, 3.86:1 over water `#dce7f2` and 3.75:1 over parks `#d5e8cf`. Locality labels only pass AA on the active-land tone.
6. **Process hazard (orchestrator, `orchestrator/AGENT-RULES.md` §5)** — the rule suggests `pkill -f serve.mjs`. Observed: lane B's shell ran `pkill -f "serve.mjs --port 4174"`, which killed lane E's Playwright server mid-run (connection-refused cascade) and then served B's build on the same port. REQUEST: per-lane ports, kill by PID (`kill %1`), never `pkill -f serve.mjs`.

## 9. Limitations of this session

- WebKit and Firefox were not run (not installed); the new gates avoid canvas input and should be engine-safe, but that is unverified.
- `metadata.json` `sources` entries and `qa-report.json` sections are matched by key patterns because §3.5/§3.6 do not fix key names; pin them to A's names on integration.
- The contract says centre layers are non-interactive (§5.1) yet gives centre markers a 44 px tap target on phone (§5.2); the phone target gate checks the marker box as §5.2 says. Clarification requested.
