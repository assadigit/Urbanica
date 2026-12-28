# QA Report — Geographic Integrity & Map Experience pack (Agent E)

**Session 2 — integrated pass.** Final numbers come from `agent/e-qa` with `origin/integration/geographic-integrity` at `20122d5` (PR #42, Agent B's polish round) merged in (`20ff94e`) plus the gate adaptations `24dd5f8`. Every number below was measured on that tree in this session; nothing is claimed that was not run.

## 1. Environment

| Item | Value |
|---|---|
| Tree | `agent/e-qa` = contract `249615f` + integration `20122d5` (A #38/#40, D #36, B #37/#42, C #35/#39) + E's commits |
| Node / npm | v24.24.0 / 11.21.3 |
| Playwright | 1.66.1 · Chromium **161.0.8219.4** · Firefox **162.0.1** (installed this session, 0.6 GB) · WebKit 2413 installed but **cannot launch** in the sandbox (missing `libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libgstgl-1.0.so.0`, `libgstcodecparsers-1.0.so.0` — system packages outside this lane; CI covers WebKit) |
| Sandbox | Linux 5.10 x86_64, 2 CPUs, 8 GB shared with the other lanes; 1.8 GB disk free after the browser install |
| Test server | `scripts/e2e/serve.mjs` on port **4180** (4173/4174 are held by other lanes; 4190 is a WHATWG bad port). Firefox ran on a manual `Xvfb :99` display (`xvfb-run` needs `xauth`, which is not installed) — the same recipe as CI's `xvfb-run` |

## 2. Session-1 baseline (contract commit `249615f`, original harness) — kept for comparison

`npm run lint` 93 files / 4 warnings / 0 errors · `npm test` 28 files / 232 tests · `npm run build` exit 0 (`index` 378.68 KB, `MapCanvas` 1,068.94 KB) · Chromium e2e 18 passed / 2 skipped · budget gate 4 runs: 1 failed (> 6 s, number not captured), then 4979 / 4857 / 4334 ms. The legacy opening showed 68 / 52 / 19 locality labels at 1280 / 1024 / 390 (evidence `docs/progress/evidence/E-QA/249615f-baseline-*.png`).

## 3. Gates on the final tree (integrated numbers)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — **147 files, 0 errors, 1 warning** (`src/layers/precincts/Labels.tsx:11` unused import — Agent B's file, not fixed by this lane) |
| `npm test` | exit 0 — **44 files, 403 tests passed, 1 skipped, 0 failed** (the skip is Agent D's own gate for the absent `central-city-context.geojson`; none of E's gates skip) |
| `npm run build` | exit 0 — `index-CL328e7K.js` **396,532 bytes** (+17.9 KB vs baseline: C's shell), `MapCanvas-CBuOGZmz.js` **1,088,814 bytes** (+19.9 KB: B's layers); `dist/data` now includes `lgas` 206 KB, `metro-boundary` 74 KB, `regional-context` 137 KB, `strategic-centres` 13 KB, `metadata` 12 KB, `qa-report` 26 KB, `suburbs` 655 KB |
| `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone` | exit 0 — **55 passed, 0 failed, 3 skipped** (4.3 min; the skips are by design: phone targets on desktop, the Chromium-only budget on the phone projects is run separately, the station drag on phones) |
| `DISPLAY=:99 E2E_PORT=4180 npx playwright test --project=firefox-desktop --project=firefox-phone` (Xvfb) | exit 0 — **54 passed, 0 failed, 4 skipped** (3.6 min) |
| WebKit projects | **not run** — the browser cannot launch here (see §1) |
| budget gate ×3 (`tests/e2e/budget.e2e.ts --project=chromium-phone`, main content = overview council labels + callout) | **5467 ms · 5483 ms · 5600 ms** — all pass (< 6000 ms); headroom 400–530 ms against 1000–1700 ms at baseline (§7) |
| `node scripts/e2e/visual.mjs --port 4180` | **28 captured, 0 unavailable, 0 errors** — 28 PNGs, 5.31 MB, largest 324,307 bytes (`docs/qa/manifest.json`) |
| `npx vitest run tests/fail-closed.test.ts` | **passed** against Agent A's real builder: the poisoned LGA layer yields `critical gate failed: lga-completeness — {"expected":31,"received":31,"missing":["YARRA RANGES"],"duplicated":[],"unexpected":["MITCHELL"]}`, exit 1, every `public/data` file byte-identical |

### 3.1 Data gates (vitest)

`tests/geography.test.ts` **25 passed**: the 31 LGAs with the §3.2 names (`Merri-bek`, `Merri-bek City`, `Yarra Ranges Shire`), the perimeter as their union (area within 0.5 %, bbox within 1e-4°, every LGA and locality vertex inside-or-on, independent mapshaper re-dissolve within 1 % each way), regional context (17 LGAs) never reaching inside coverage, 546 localities with the Vicmap identity and the 14 fringe Vicnames ids of BASELINE §6 (Warburton, Powelltown, Flinders, Cape Schanck, Yarra Junction, … — all absent from the legacy file), `wallan`/`kilmore`/`seymour` absent (A's qa-report logs the 37 m² Wallan sliver), `metadata.json` with Agent A's canonical keys (§3.5 information complete; the locality query is bbox-derived: 752 candidates, all received, `OBJECTID`s unique), `qa-report.json` with every §3.6 section, and the §1 size budgets. Little River (Greater Geelong) straddles the perimeter — 37.4 % of it lies inside Wyndham; A logs it as a partial locality and only the inside part ships, which the containment gate confirms.

`tests/context-data.test.ts` **7 passed**: `strategic-centres.geojson` (11 points: 9 existing centres, 1 future, 1 `central_city` anchor; https sources; retrieval dates; existing points inside the perimeter; `sourceDate` at month precision). `central-city-context.geojson` is **not shipped** — an accepted, documented limitation (Hoddle Grid Plan figure and City of Melbourne pages unreachable; `docs/CONTEXT-SOURCES.md` §4, `orchestrator/SPEC-CORRECTIONS.md`). Per the orchestrator's decision its three gates assert the fallback contract when the file is absent: the block is recorded in `docs/CONTEXT-SOURCES.md`; exactly one `central_city` feature exists, named as an anchor ("Melbourne central city", no boundary claim) and placed inside the Melbourne LGA and the perimeter; and the overview `.cbd-callout` is a point anchor with `data-geometry-kind="point"` and `data-geometry-status="official_source"` (e2e). When the file ships, the same gates run the full CONTRACTS §4.1 checks instead.

### 3.2 Visual manifest against CONTRACTS §7 and UI-UX-LAWS §8

| State | 1280×800 | 1024×768 | 390×844 |
|---|---|---|---|
| overview | band overview · **27 council labels** · **0 locality** · callout "Melbourne central city" (point, official_source) · **10 existing + 1 future** markers · 7 centre labels | 18 · 0 · callout · 10 + 1 · 3 | **13** · **0** · callout · **10** + 1 · 3 |
| transition | 17 council labels all `is-dim` · 49 locality labels entering · callout · 7 markers | 22 dim · 26 · callout · 9 | 3 dim · 27 · callout hidden (collision) · 3 |
| locality-inner (Carlton) | band locality · **25 locality labels** · 0 council | locality · 23 · 0 | locality · 5 · 0 |
| locality-fringe | **Warburton**, locality band, 13 labels | Warburton · 10 | Warburton · 6 |
| selected (Carlton) | detail band, the selected label, callout | same | same |
| legend-open, council-index, key-centres | captured | captured | captured (in the expanded sheet) |
| reduced motion (overview, locality-inner) | 27 / 0 and 25 — identical to the normal-motion shots | — | 13 / 0 and 5 |

§7 floors: desktop ≥ 20 council, 0 locality, callout, ≥ 8 existing markers — met; phone ≥ 10 council, 0 locality, callout, ≥ 6 markers — met; locality band in inner Melbourne ≥ 20 locality labels on desktop — met. §8 checklist, reviewed on the captures: white/soft-white dominant; no blurred regional basemap under text; regional context dissolves to white toward the edges with no hard band or dark vignette; the active perimeter is sharp and continuous; council labels own the overview while locality labels stay hidden; the CBD anchor callout and the strategic-centre context are visible and correctly named ("locality anchor point, not a boundary" in the legend); Cobblebank renders as a dashed muted ring and the legend carries the "Future … planned place marker" entry; the phone keeps the context through the callout, the markers and the Key centres list.

## 4. Triage of the failures seen on the merged tree

(a) expectation legitimately superseded · (b) product regression · (c) harness issue.

| Gate | Symptom | Cat. | Resolution |
|---|---|---|---|
| central-city-context ×3 (vitest) | file absent | (a) orchestrator decision 1 | fallback-contract assertions, no skip (§3.1) |
| strategic-centres provenance (vitest) | `sourceDate: "2025-03"` | (a) | §4.2 fixes no format; a publication month is honest precision — accepted |
| metadata.json source keys (vitest) | `catalogUrl` key; `ReferenceError: isHttpsUrl` (E's own missing import) | (c) + (a) A's canonical keys | pinned to A's keys; import fixed; locality count = bbox-derived candidates |
| shell surfaces (a11y, overview, visual) | `getByTestId` resolved to the panel **and** sheet copies; `type="search"` is role `searchbox`; disclosures open by default so Enter closes them; phone surfaces sit in the collapsed sheet | (c) | visible instance (`filter({ visible: true })`), labelled input, flip-both-ways keyboard check, `expandSheet` |
| future centres distinct (overview) | the dashed ring is drawn on `.centre-marker-dot` | (c) | style signature includes the dot child |
| reduced motion (a11y) | 13 "animations" = MapLibre's 0.01 ms font-size reflow transitions; one zoom step from the opening stays in the overview band (§5.4: opening z ≈ 8.3–9.3 / 7.2–7.8) | (c) | ignore ≤ 50 ms transitions; step to the transition band |
| choosing a council (overview) | Yarra Ranges fits below z 9.5, so the band stays overview although the camera moved (27 → 20 council labels, the label centred in the free area) | (c) | observed through the fitted council's label and the council count |
| attribution (overview) | control collapsed to ⓘ; wording is the orchestrator's splice ("Locality, council and metropolitan perimeter boundaries: Vicmap …", no literal "Vicmap Admin" / "LGA") | (a) + (c) | open ⓘ; assert the spliced wording (Vicmap, council boundaries, the 31-council dissolve, Plan for Victoria) |
| app.e2e "thin the labels" (phone) | 5 locality labels at the inner-Melbourne locality band; the legacy floor (> 8) came from the old opening | (a) §7 sets no phone locality floor | floor ≥ 3, the drop and the recovery are checked |
| flyto ×3, overview locality-band, deep link (pre-#42 tree) | selection camera / deep-link root cause | (b) **fixed by Agent B's PR #42** | green on the final tree |
| map-label contrast (pre-#42 tree) | `.centre-label` below 4.5:1 on the regional tone | (b) **fixed by PR #42** | re-measured in §5 |
| Firefox desktop: "thin the labels", locality floor 19 vs 20 | the selection flight was still running when the driver clicked (software rendering), so zoom clicks were overridden and labels were counted mid-flight | (c) | `settleCamera` waits for the band and the selected label's transform to settle; Firefox now 54/54 |

**No product regression remains open on the final tree.** Observations that are not failures are listed in §7.

## 5. Accessibility findings (final tree)

| Check | Result |
|---|---|
| Contrast, map labels (computed colour vs surface) | locality `#5c6270` (PR #42): **5.75** on land `#f7f8fa`, 5.35 regional `#eef0f3`, **4.88 water `#dce7f2`, 4.74 parks `#d5e8cf`** — session 1 measured `#6b7280` at 4.55 / 4.23 / **3.86 / 3.75** (below AA over water and parks). Council `#1d1d1f` 15.84 on land; centre labels `#3a3a3c` 10.68; future centre label `#5c6270` 5.75 |
| Contrast, UI text (nearest opaque surface) | all measured ≥ 4.5:1 (muted `#6e6e73` 5.07 on white, 4.66 on `#f5f5f7`) |
| Targets ≥ 44 px (phone) | zoom buttons, sheet toggle, map-key toggle, list entries and centre markers all ≥ 44×44 |
| Focus visibility | Tab reaches the zoom buttons with a visible outline; disclosures toggle from the keyboard both ways |
| Accessible names | zoom buttons, search combobox, skip link, sheet toggle, map-key / council / key-centres toggles, "Show {name} on the map" entries, labelled "Filter councils" input |
| Reduced motion | overview floors hold; zoom buttons still move the camera; no overlay animation runs (B sets `transition: none` for `.lga-label` and `.zoom-button` under reduce; MapLibre's reflow transitions excluded) |
| Keyboard list alternative | search combobox: ArrowDown/Enter picks, Escape clears; council index and key centres are button lists |

## 6. Visual harness

`npm run build && node scripts/e2e/visual.mjs --port 4180` (subsets: `--only`, `--viewports`). States per §7 / §8 plus reduced-motion pairs; the manifest records the commit, environment and the observed §5.2 hooks per shot. Evidence copies: `docs/progress/evidence/E-QA/24dd5f8-*.png` (final tree) and `249615f-baseline-*.png` (session 1).

## 7. Observations and remaining risks (not failures)

1. **Budget headroom shrank**: 5467 / 5483 / 5600 ms against 4334–4979 ms at baseline. The opening now fetches the LGA, perimeter, regional-context and centres files beside a larger `suburbs.geojson` (655 KB vs 429 KB). A noisier CI runner could cross 6 s; worth a look by A/B (e.g. the regional-context file is not needed for the first paint).
2. **Phone locality density**: 5 locality labels in inner Melbourne at the locality band on 390×844 (25 on desktop; the legacy opening showed 19). §7 sets no phone floor; recorded for B's calibration.
3. **Lint warning** in `src/layers/precincts/Labels.tsx:11` (unused `useEffect`) — Agent B.
4. **WebKit** is unverified locally; CI's WebKit projects are the only evidence.
5. The callout is a **point anchor** this round; the Hoddle Grid outline stays blocked as documented by Agent D.

## 8. Superseded legacy assertions (unchanged from session 1)

| # | Legacy assertion | Contract clause | Replacement |
|---|---|---|---|
| 1 | `app.e2e.ts` "> 60 / > 8 locality labels at the opening, incl. Carlton" | §5.3, §5.4, §7 | overview band, ≥ 20 / ≥ 10 council labels, 0 locality labels, one callout |
| 2 | `app.e2e.ts` "Carlton label visible at the opening" (click test precondition) | §5.4 | reach inner Melbourne through the search box, clear, then hover → select → Escape |
| 3 | `app.e2e.ts` "zoom-in from the opening drops the label count" | §5.3 | same drop/recovery in the inner-Melbourne locality band |
| 4 | `flyto.e2e.ts` 1 and 3: "Carlton visible at the opening" | §5.3 | painted canvas / fly and clear; flight and no-move assertions unchanged |
| 5 | `stations.e2e.ts`: "> 60 locality labels at the opening" | §5.3 | painted canvas |
| 6 | `budget.e2e.ts`: "≥ 20 suburb names" | §5.3, §7 | canvas + ≥ 10 council labels + callout; 6 s bar unchanged |

## 9. Tolerances and operational definitions

Unchanged from session 1: perimeter tolerance 100 m; perimeter = union of the 31 LGAs (area 0.5 %, bbox 1e-4°, vertex containment, mapshaper re-dissolve 1 %); fringe = `suburbId` + BASELINE §6 `vicnamesId`; `wallan`/`kilmore`/`seymour` absent; retrieval dates real, ≥ 2026-01-01, ≤ UTC today + 1 day; `sourceDate` `YYYY-MM` or `YYYY-MM-DD`; existing centres inside-or-within 1 km; a shipped CBD outline < 50 % of the Melbourne LGA; contrast 4.5:1; "visible" = not `display:none` / `visibility:hidden` / opacity 0, with a box.
