# Agent C — UI shell, surfaces & responsive UX

Branch `agent/c-ui-shell` · worktree `worktrees/c-ui-shell` · base: contract commit `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` (`geo-map/1.0`) on `integration/geographic-integrity`.

Report format: `orchestrator/AGENT-RULES.md` §6. This file belongs to this agent only.

## Session 1 (2026-12-29)

### AGENT C — DONE

### 1. Audit of the shell before any change (measured, not guessed)

Method: production build of the contract commit served with `scripts/e2e/serve.mjs` (gzip, SPA fallback), driven by Playwright Chromium 1.66.1 at 1280×800, 1024×768 and 390×844 (DPR 1). Numbers are `getComputedStyle` / `getBoundingClientRect` readings; scratch scripts kept in `/tmp`, not committed. Gates on the untouched branch: `npm run lint` 93 files / 4 pre-existing warnings (all in `tests/e2e`) / 0 errors; `npm test` 28 files / 232 tests; `npm run build` ok.

**Layout (as found).** Header 0→68 px at every size; desktop panel x 16, y 76, 344 px wide (16+344+16 = 376 ≤ 380 reserved); phone peek 102 px (≤ 120 reserved); zoom buttons 44×44. These footprints already sat inside CONTRACTS §5.4 and are kept.

**Violations found (`docs/UI-UX-LAWS.md` §1, §6, §7; `spec.md` §9.2):** (1) a transparent header — the wordmark sat directly on the map canvas with land/water/park fills behind it; (2) translucent, blurred surfaces — `--u-panel: rgba(255,255,255,0.94)` + `backdrop-filter: blur(10–12px)` on the panel, sheet, search field and popup; (3) heavy elevation `0 12px 32px rgba(0,0,0,0.14)` / `0 -10px 40px rgba(0,0,0,0.16)`; (4) no scope card, legend, council index, key-centres list or methodology; (5) `home.count` said "greater Melbourne" (the ABS GCCSA, `spec.md` §2.4); (6) the phone peek repeated the wordmark instead of naming the coverage; (7) 11 px tile labels/chips in the compact panel; (8) a search field with no search affordance. No non-text or motion defects: 44 px targets, global `:focus-visible`, reduced-motion kill-switch, logical properties, text 16.8:1 and muted 5.07:1.

### 2. Base / branch / worktree

Base `249615f` (contract commit; `origin/integration/geographic-integrity` has since gained `522905c`, an orchestrator docs-only commit, not merged here). Branch `agent/c-ui-shell`, worktree `/home/z/projects/draft-99711593-56ba-4631-935e-32f2e858a9d2/worktrees/c-ui-shell`.

### 3. Files created / modified (all inside the C row of the ownership manifest)

Created: `src/design/Chevron.tsx`; `src/features/scope.ts` (loaders, fly-to events, deferred hook), `ScopeCard.tsx`, `CouncilIndex.tsx`, `KeyCentres.tsx`, `Methodology.tsx`; tests `src/features/scope.test.ts`, `scopeCard.test.tsx`, `councilIndex.test.tsx`, `keyCentres.test.tsx`, `methodology.test.tsx`; `docs/progress/evidence/C-UI-SHELL/*.png` (10).
Modified: `src/design/tokens.css`, `src/design/ui.css`, `src/features/Home.tsx`, `PreviewPanel.tsx`, `BottomSheet.tsx`, `SearchBox.tsx`, `src/i18n/en.ts`, `src/i18n/index.test.ts`, `src/features/home.test.tsx`, `preview.test.tsx`, `rent.test.tsx`, this file.

### 4. Summary and design / data decisions

- **Surfaces.** `--u-panel` is opaque white; every `backdrop-filter` removed; elevation `0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06)`; solid hairlines `--u-border #d2d2d7`, `--u-divider #e8e8ed`; new `--u-radius-control 12px`; chips are a quiet soft-white fill. The header is a solid white bar (68 px, hairline drawn as a shadow so it adds no height). The search field is soft-white with a magnifier icon. System font stack and the SPEC colours are unchanged. No gradient, overlay or vignette was added in `src/design`/`src/features` — the fade stays B's.
- **Scope card / legend** (`ScopeCard`): desktop inside the left panel (open at the opening view, collapsed to a 44 px "Map key & coverage" row once a suburb shows); phone inside the sheet's empty state (and as the collapsed row under a selected suburb). Entries per CONTRACTS §6: active coverage (says "31 council areas" only when the index holds exactly 31), regional context, each central-city feature named from the data with official/indicative from `geometryStatus`, existing centre (only when one exists), future centre (only with a `status:"future"` feature). No Urban Growth Boundary entry. Swatches import `theme` (`perimeter`, `regionalLand`/`regionalOutline`, `centralCity`/`centralCityFill`, `centreDot`, `centreFuture`) through CSS custom properties — never a literal — and differ in shape as well as colour.
- **Council index** (`CouncilIndex`): `loadCouncilIndex()` reads `fetchDataJson(DATA.lgas)` into `{ lgaId, name, officialName }` (sorted by name; `[]` when absent or malformed, which hides the control); filter field + native-button rows; a pick dispatches `urbanica:fly-to-lga` with `{ lgaId }` on `window`. **Key centres** (`KeyCentres`): from `DATA.strategicCentres`, existing/future marked by text ("Existing centre" / "Future centre · planned"), a pick dispatches `urbanica:fly-to-centre` with `{ centreId }`. Neither touches the selection store. On phone a pick collapses the sheet and moves focus to its toggle so the flown-to area is visible.
- **Data loading is deferred** (`afterOpening`: `load` + 1500 ms, or immediately when a list is opened). The budget gate measures canvas + 20 labels on Slow 4G; ~160 KB gzip of council/context data requested at mount would share the pipe with the MapLibre chunk. The legend shows neutral copy until the data lands, so the opening view is never wrong, only not yet complete. Every file goes through the shared loader, so B's copies are never a second download.
- **Methodology** (`Methodology`): spec §2.2 wording ("Coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs …" — the number dropped when the index is not the 31), bounded localities only, official vs indicative overlays, `metadata.json` `generatedAt` (UTC) when present. "locality" here; "suburb" stays in search copy.
- **Copy.** `home.count` → "{count} suburbs across Metropolitan Melbourne". The phone peek title is "Metropolitan Melbourne" (the wordmark is already in the header). "Outside MVP coverage" is used; nothing says "locked".
- **Accessibility.** 44 px minimum on every control and row (measured on visible targets: min 44 px, 0 below, at 1280×800 / 1024×768 / 390×844); visible focus via the global ring; `aria-live` narrowed to the suburb content so the scope card is not re-announced; `role="list"` kept on purpose with a biome-ignore (the global `list-style: none` drops list semantics in Safari).

**New i18n keys (25):** `scope.title`, `scope.legendLabel`, `scope.active`, `scope.activeUncounted`, `scope.regional`, `scope.centralCity`, `scope.geometryOfficial`, `scope.geometryIndicative`, `scope.centre`, `scope.centreFuture`, `councils.titleCount`, `councils.filter`, `councils.filterPlaceholder`, `councils.noMatch`, `councils.show`, `centres.titleCount`, `centres.existing`, `centres.future`, `centres.show`, `methodology.title`, `methodology.perimeter`, `methodology.perimeterUncounted`, `methodology.localities`, `methodology.context`, `methodology.generated`. Changed: `home.count`.

**Legend copy (as rendered with full data):** "Metropolitan Melbourne — 31 council areas (active coverage)" · "Outside MVP coverage — regional context" · "{name} — central-city overlay" + "Official source geometry" | "Indicative derived extent" · "Metropolitan Activity Centre — strategic place marker, not a boundary" · "Future Metropolitan Activity Centre — planned place marker, not a boundary".

**Pre-existing tests changed, and why:** `preview.test.tsx` / `rent.test.tsx` pass the new `scope` prop; one assertion in `preview.test.tsx` moved from expecting "Urbanica" in the empty peek to expecting "Metropolitan Melbourne" (deliberate copy change above); `src/i18n/index.test.ts` expects the new `home.count` and gained five completeness gates (every `t()` key exists, every key is used, no empty string, placeholders declared, source tree read).

### 5. Commands run and results (final tree)

- `npx tsc --noEmit` — exit 0.
- `npm run lint` — 104 files, **4 warnings, 0 errors** (the 4 are the pre-existing `tests/e2e` non-null assertions; none in C paths).
- `npm test` — **33 files, 289 tests passed** (232 at baseline; +57, all in C paths).
- `npm run build` — ok (`index` 389.67 kB / 119.45 kB gzip; `MapCanvas` 1,068.47 kB / 284.13 kB gzip).
- `node scripts/e2e/serve.mjs --port 4173` + Playwright Chromium scratch scripts (audit, evidence, target measurement) — zero page/console errors recorded during the evidence run.
- `npx playwright test tests/e2e/budget.e2e.ts --project=chromium-phone` (E's main-content budget gate, one run, this branch): **main content reached in 4879 ms, budget 6000 ms — passed**.
- Not run by me: the other Playwright e2e suites under `tests/e2e` (E's harness) — see §10.

### 6. Tests, screenshots and evidence

Unit tests listed in §3. Screenshots (`docs/progress/evidence/C-UI-SHELL/`, Chromium, DPR 1, each < 400 KB, largest 273 KB): `after-1280x800-opening`, `after-1280x800-council-index`, `after-1280x800-selected`, `after-1024x768-opening`, `after-1024x768-key-centres-methodology`, `after-390x844-opening`, `after-390x844-sheet-legend`, `after-390x844-council-index`, `after-390x844-key-centres`, `after-390x844-selected`. **They were captured on this branch, where the real `lgas.geojson`, `strategic-centres.geojson`, `central-city-context.geojson` and `metadata.json` do not exist: the files were injected with Playwright `page.route()` from a `/tmp` script; nothing was written under `public/data/`.** The injected council names are the canonical 31 from `config/city.json`; their geometry, the nine centres ("Alpha centre (synthetic)" …), the future centre and the Hoddle Grid entry with `geometryStatus: official_source` are synthetic and not geographic data.

### 7. Sources, dates, metadata

No geographic claim is made from the screenshots. The shell reads only the CONTRACTS §1 files and copies the spec's wording; the one external fact used is the canonical 31-name list in `config/city.json` (source: `orchestrator/CONTRACTS.md` §2).

### 8. Commits and pull request

`730847a` docs(progress): audit · `bcd869c` ui: surfaces, scope card, council index, key centres, methodology, deferred scope data · `bd45014`, `d5ee617`, `d0df851` tests · `cd70483` legend trim, evidence and this report. PR #35 against `integration/geographic-integrity`: https://github.com/assadigit/Urbanica/pull/35

### 9. REQUESTs

- **REQUEST Agent B (events):** listen for `urbanica:fly-to-lga` (`detail.lgaId`) and `urbanica:fly-to-centre` (`detail.centreId`) on `window` (CONTRACTS §6) — fit the LGA polygon; centre zoom ≈ 13 with reduced motion honoured. Neither changes the store. Until then the lists dispatch and nothing moves.
- **REQUEST Agent B (reservations):** keep the §5.4 reservations; measured chrome footprints are header 68 px, panel 16→360 px, phone peek 102 px, so the existing left 380 / top 70 / bottom 120 numbers hold.
- **REQUEST Agent B / orchestrator (attribution wording):** the map attribution should reuse the shell's sentence "Coverage perimeter derived from the official boundaries of the 31 metropolitan LGAs" and name "Vicmap Admin LGA boundaries (© The State of Victoria, CC BY 4.0)" plus D's context rows; `src/i18n/en.ts` `methodology.*` is the canonical text.
- **REQUEST orchestrator (`src/core/loader.ts`, optional):** allow a low fetch priority for non-critical datasets, e.g. `fetch(url, { priority: "low" })` behind an options argument, so deferred files never compete with the map bundle even when a visitor opens a list early. No change needed for this PR to work.
- **REQUEST Agent E:** when re-baselining the budget gate after B's opening files land, note that the shell's scope files are requested only after `load` + `SCOPE_LOAD_GRACE_MS` (1500 ms, `src/features/scope.ts`) and add no bytes to the opening path.

### 10. Risks and follow-up

- The legend's count/CBD/future entries appear about 1.5 s after load (deferred load); the rows exist from first paint with neutral copy.
- On this branch the map still opens on inner Melbourne and has no white fade (B's work); the panel is opaque so nothing bleeds through, but it covers some locality labels at this opening view. This resolves with B's metropolitan overview and the left-380 reservation.
- I ran only the budget gate from E's e2e suite (4879 ms on this branch, with no real `lgas.geojson`/context files to download). The deferral is also covered by unit tests (`afterOpening`, `useScopeData`, Home). The number to trust is E's on the integrated branch, where B's opening files add their own bytes.
- Three deliberate `biome-ignore lint/a11y/noRedundantRoles` suppressions (`role="list"` on `<ul>`) carry their reason inline.

### 11. Next step once upstream PRs merge

Merge `origin/integration/geographic-integrity` into `agent/c-ui-shell`; re-capture the ten evidence screenshots against the real files (no `page.route`); check the legend's CBD status text and the future-centre entry against the real `geometryStatus` / `status` values; confirm in Chromium that a council or centre pick moves the map (B's listener); run `npm run lint`, `npm test`, `npm run build` and E's budget gate on the merged tree.

## Session 2 (2026-12-29) — integration round against the real files

### AGENT C — DONE (one gate red on the merged tree, not in C's paths — see §5)

**Merge.** `git merge origin/integration/geographic-integrity` → `6976324` (brings Agent A's PR #38: `lgas.geojson` 31, `metro-boundary.geojson`, `regional-context-lgas.geojson`, `suburbs.geojson` 546 localities, `metadata.json`, `qa-report.json`, and Agent D's `strategic-centres.geojson` 11 features). No conflicts. Agent B's PR #37 is not merged; the shell works with and without it (the fly-to events dispatch; nothing listens yet).

**Verified against the real files (Chromium, no injection):** the legend reads "Metropolitan Melbourne — 31 council areas (active coverage)"; the key-centres list shows the 9 existing centres plus Cobblebank as "Future centre · planned" and "Melbourne central city" as "Existing centre"; with `central-city-context.geojson` absent the central-city legend entry degrades to "Melbourne central city — locality anchor point, not a boundary" (sourced from the `placeType: "central_city"` centre, swatch in `theme.centralCity`, `data-geometry-status="anchor"`) and no Hoddle Grid text appears anywhere; the methodology block reads `generatedAt` ("Boundary data built on 28 December 2026.") and `counts.localitiesPublished` ("546 bounded localities with an official boundary are shown (metadata.json); not every neighbourhood has one."). `loadBuildDate` became `loadBuildMetadata` → `{ generatedAt, localities }`; `KeyCentre` carries `placeType`.

**New i18n keys:** `scope.centralCityAnchor`, `methodology.localityCount`, `credits.lga`, `credits.centreMarkers`, `credits.centreAnchors`, and the three keys Agent B consumes — `map.centreFlyTo` ("Fly to {name}"), `map.centreFuture` ("Future metropolitan activity centre"), `map.leader` ("Central city"). The completeness test pins B's three by exact text and exempts them from the usage check (B's map reads them).

**Credits.** A's LGA line and D's two centre lines are in the full credits verbatim from `scripts/data/SOURCES-rows.md` and `scripts/context/SOURCES-rows.md` (panel full variant, phone sheet, suburb page). `credits.vicmap` now reads "Water and parks: …" because locality boundaries moved to A's line. The one-line summary (`credits.summary`, the collapsed phone peek and the compact panel) is **unchanged**: adding Plan for Victoria's attribution overflows the 350 px peek line (it would ellipsize the OSM credit) or grows the peek to B's full 120 px reservation. Decision requested below.

**Evidence (re-captured against the real files, no `page.route`):** `docs/progress/evidence/C-UI-SHELL/real-*.png` — 10 files, largest 272 KB; the synthetic `after-*.png` set was removed. Checked: chrome sits only on opaque white surfaces (header bar, panel, sheet); no control or text over map detail; visible control targets ≥ 44 px (measured, min 44 px, 0 below); global `:focus-visible` ring. One pre-existing observation: when the panel reaches its height cap (1024×768 with lists open), MapLibre's attribution bar is painted over the panel's last ~14 px.

**Gates (merged tree):** `npx tsc --noEmit` exit 0 · `npm run lint` 4 warnings (pre-existing `tests/e2e`), 0 errors · `npm test` 35 files, 324 passed, 1 skipped (a merged-in data test) · `npm run build` ok · `npx playwright test --project=chromium-desktop --project=chromium-phone`: **17 passed, 2 skipped (the desktop budget skip is by design), 1 failed** — the budget gate: main content 7311 ms > 6000 ms on `chromium-phone`. Attribution run: the same gate with the shell's scope fetch deferred to 600 s measures **7134 ms**, so the overshoot is the merged data path (A's `suburbs.geojson` grew 429 → 930 KB raw and is preloaded for the opening), not the shell (≤ ~180 ms, within noise). This is a regression, not a superseded gate. Before the merge the same gate measured 4879 ms on this branch.

**REQUESTs (added):** (1) A / B / E — bring the budget gate back under 6000 ms on the integration branch (opening-file size, preload order or parse cost of the 930 KB `suburbs.geojson`); C's scope files are off that path. (2) Agent B — give `.map-shell` its own stacking context (e.g. `isolation: isolate` / a z-index) so MapLibre's attribution can never paint over the chrome; alternatively C can lower the compact panel cap by ~24 px. (3) Orchestrator — decide the one-line summary: keep it as is (Vicmap covers the © State of Victoria attribution) or let the phone peek grow to two lines.

**Next:** when PR #37 merges, merge again, confirm a council or centre pick moves the map, re-capture the evidence on the metropolitan overview, and re-run the Chromium projects and the budget gate.

## Session 3 (2026-12-29) — round 2: visual fidelity (shell)

### AGENT C — DONE

**Base / branch / worktree.** Base `0c6a432` (`main`, = `origin/integration/visual-fidelity`; includes the round-2 brief). Branch `agent/c-ui-fidelity`, worktree `worktrees/c3-shell`. PR against `integration/visual-fidelity` (§8).

### Files (all inside the C row of the ownership manifest)

Created: `src/design/LogoMark.tsx` (the teal mark), `src/design/Skyline.tsx` (decorative strip), `src/design/Pin.tsx` (pill icon), `src/design/brand.ts` (brand-teal bridge), `src/design/brand.test.tsx`, `docs/progress/evidence/C-UI-SHELL/r2/*.png` (10).
Modified: `src/design/tokens.css`, `src/design/ui.css`, `src/features/Home.tsx`, `src/features/ScopeCard.tsx`, `src/features/SuburbPage.tsx` (the same mark on the page's wordmark), `src/features/scopeCard.test.tsx`, `src/i18n/en.ts`, `src/i18n/index.test.ts`, this file.

### What changed and why (VISUAL-FIDELITY-ROUND.md §3 "Agent C")

1. **Header.** A small inline-SVG mark before the wordmark: two stroked peaks in the brand teal (the far peak at half opacity), 26×26 px, `aria-hidden`, `focusable="false"` — the link's accessible name stays "Urbanica". The brand dot uses the same teal (was the blue accent). Wordmark and search are unchanged. The suburb page's wordmark carries the same mark.
2. **Scope card.** The open card now opens with a **skyline band**: an abstract city in four tints of the brand teal on a soft-white rounded band, inline SVG, `aria-hidden`, no text, no `<title>`/`<desc>`, 52 px tall (brief: ≤ 72) at every container width. The SVG is a 760×72 drawing, bottom-anchored and cropped to the band's width (`xMidYMax slice`), so the 310 px desktop panel, the 350 px phone sheet and a 728 px tablet sheet all show one height of the same street. The **"{count} council areas" pill** (location-pin icon, pale-teal fill, teal ink) is laid over the band's lower-left, so strip + pill cost the panel one row. The pill renders **only while `scope.covered`** (the council index holds exactly 31 entries — the existing flag from `loadScopeData`); with 30, 32 or 0 councils there is no pill and the legend keeps its neutral copy "Metropolitan Melbourne (active coverage)". Then the existing legend (swatches still import `theme`), council index, key centres and methodology. **No Urban Growth Boundary entry.** The band sits inside the collapsible body, so the "Map key & coverage" toggle never moves when the card opens or closes, and a selected suburb's collapsed card gains no height.
3. **Spacing.** To keep the open card inside the compact panel's height cap at 1280×800 with the band added, the card's own spacing was tightened by 22 px (above the divider 12→8, below it 4→2, body gap 8→6, legend row gap 2→0 and trailing padding 4→0). Row padding and every 44 px target are unchanged.
4. **i18n.** New keys: `scope.pillCount` ("{count} council areas"), and the two keys Agent B's map will read — `map.resetView` ("Metropolitan view"), `map.lockOutsideCoverage` ("Outside MVP coverage"). The completeness test pins both by exact text and exempts them from the usage check (B consumes them), and declares the `pillCount` placeholder.

**The `accentTeal` token (REQUEST, see §9).** `theme.accentTeal` is not on this branch, so `tokens.css` defines `--u-map-teal: #1f7a8c` (the palette amendment's value, same as the perimeter) plus `--u-teal-soft: #e7f1f3` and `--u-teal-ink: #14505c` for the pill. `src/design/brand.ts` reads the theme by key: while the token is absent the CSS literal applies (verified here); once Agent B's `theme.accentTeal` lands, `Home` copies it onto `:root` as `--u-map-teal`, so the mark, the dot, the pill and the skyline follow the map's calibrated value with no follow-up edit. The token path is verified only against a mocked theme in a unit test — the real token is not on this branch.

**Surfaces, targets, focus (measured in Chromium at 1280×800 / 1024×768 / 390×844, DPR 1, `getComputedStyle` + `getBoundingClientRect`; E's `uiContrast` algorithm).**
- Pill: 132×24 px, text 12 px semibold, `rgb(20,80,92)` on `rgb(231,241,243)` = **7.84:1** (the raw teal `#1f7a8c` would be 4.33:1 on that fill, hence the darker ink; on white the teal is 4.98:1).
- Text contrast in the card and lists: minimum **5.07:1** (the muted `#6e6e73` eyebrow / hint / toggle text), body text 16.83:1; every value ≥ 4.5:1. The skyline and the mark are decoration (WCAG 1.4.11 exempts pure decoration and logotypes) and are hidden from assistive technology.
- Targets: scope-card, council and key-centres toggles 44 px tall; council and centre rows 54.6 px; council filter 44 px; logo link 119.6×44; sheet toggle 390×53; map zoom buttons 44×44 (B's, unchanged). Nothing below 44 px.
- Focus: the global `:focus-visible` ring (2 px solid `rgb(26,92,255)`, offset 2 px) shows on the scope toggle when reached from the keyboard (`r2-1280x800-legend-open.png`).
- Logical CSS properties only; no new transition or animation (the reduced-motion kill-switch is untouched); white / soft-white surfaces, existing hairlines and the existing two-layer shadow — no new border or shadow token.
- Panel height: at **1280×800** the opening panel is 708 px of content in a 708 px cap — fits, no scroll. At **1024×768** the content is 708 px in a 680 px cap: the panel scrolls by 28 px and "Data & methodology" is the row below the fold (before this round the same panel had 12 px of headroom; the band + pill account for the rest). The phone sheet scrolls by design.

### Commands run and results (final tree `f018ef6`)

- `npm run lint` — 152 files, **0 errors, 0 warnings**, exit 0.
- `npm test` — **45 files, 413 passed, 1 skipped**, exit 0 (this PR adds 10 tests: `brand.test.tsx` ×5, `scopeCard.test.tsx` ×5).
- `npm run build` — ok (`index` 400.42 kB / 122.46 kB gzip; `MapCanvas` 1,088.81 kB / 289.56 kB gzip).
- `E2E_PORT=4187 npx playwright test --project=chromium-desktop --project=chromium-phone` (Playwright's own server on 4187): **54 passed, 3 skipped, 1 failed** (6.8 min). The same command on the base commit `0c6a432`: **54 passed, 3 skipped, 1 failed** (5.6 min). The one failure is the same test on both — `budget.e2e.ts` "main content is within 6 s" on `chromium-phone` (branch 15456 ms, base 8324 ms in the full runs). **Regression: none. Superseded / known: 1** — the budget gate that already fails on `main` (session 2, REQUEST 1). Because the two full-run numbers differ, the gate was re-run alone, alternating branch and base, twice each: branch **7012 / 7984 ms**, base **7509 / 8557 ms** — the branch is not slower than the base; the full-run spread is sandbox load (load average ≈ 3.6 on 2 CPUs while other lanes ran). Skips are by design: the desktop budget gate, the desktop copy of the phone-only target gate, the phone station gate.
- Evidence capture (`node /tmp/c3/evidence.mjs`, a scratch Playwright script against `serve.mjs --port 4187`): 0 uncaught page errors. Console: 6 errors per page, identical on the base — MapLibre `layers[8]/[9]: source "water" not found`, `layers[10]: source "parks" not found` (the regression Agent B fixes this round) and 404s for the optional `/data/central-city-context.geojson` and `/data/central-precincts.geojson` (absent on `main`, fail-closed by design).

### Evidence (`docs/progress/evidence/C-UI-SHELL/r2/`, Chromium 1.66.1, DPR 1, commit `f018ef6`, each < 400 KB, largest 302.7 KB)

`r2-1280x800-opening` (the scope card is open at the opening view, so this is also "legend open"), `r2-1280x800-legend-open` (after a keyboard collapse / re-open: focus ring on the toggle), `r2-1280x800-council-index`, `r2-1280x800-key-centres`, `r2-1024x768-opening`, `r2-1024x768-key-centres` (the panel at its cap), `r2-390x844-opening` (collapsed peek), `r2-390x844-legend-open` (sheet expanded), `r2-390x844-council-index`, `r2-390x844-key-centres`. The round's set lives in the `r2/` subfolder so the folder keeps AGENT-RULES §4's limit of 10 files per folder; the session-2 `real-*.png` set (the before state) stays beside it. The 1024×768 "legend open" and "council index" captures were taken and left out for the same limit — they match the 1280×800 ones apart from the cap.

No geographic claim is made from any screenshot; the skyline is an abstract illustration with no landmark, label or data.

### Commits and pull request

`0922622` ui: teal logo mark, brand dot, skyline band and council-areas pill · `f018ef6` tests: brand teal bridge, logo mark, skyline band and pill; pin map.resetView and map.lockOutsideCoverage · `99f30ce` docs(progress): round-2 evidence and session 3 report. PR #44 against `integration/visual-fidelity`: https://github.com/assadigit/Urbanica/pull/44

### REQUESTs

- **REQUEST orchestrator (merge check):** after Agent B's PR lands, confirm `theme.accentTeal` exists in `src/map/theme.ts`; `src/design/brand.ts` then publishes it as `--u-map-teal` on `:root` automatically. If B's value is not `#1f7a8c`, the pill's `--u-teal-soft` / `--u-teal-ink` tints in `tokens.css` should be re-derived to keep ≥ 4.5:1.
- **REQUEST Agent B:** `map.resetView` and `map.lockOutsideCoverage` are in `src/i18n/en.ts` for `t()`; nothing else in the shell needs to change for them.
- **REQUEST orchestrator (optional, panel cap at 1024×768):** the opening panel now scrolls by 28 px at 1024×768. If that is unwanted, the band can drop to 44 px (`ui.css .u-skyband`) at the cost of a shorter strip; I kept 52 px for legibility of the silhouette.

### Risks and follow-up

- The pill appears ~1.5 s after load with the rest of the scope data (deferred load, unchanged); the band is drawn from first paint.
- The `brandTeal` token path is unit-tested with a mocked theme only (see above).
- Browser coverage: all measurements and screenshots are Chromium only (WebKit / Firefox projects not run this session).

### Next step once upstream PRs merge

Merge `origin/integration/visual-fidelity` into `agent/c-ui-fidelity`; confirm in Chromium that `--u-map-teal` on `:root` equals `theme.accentTeal`; re-run lint, test, build and the two Chromium projects; re-capture the `r2/` set on the merged tree (the map behind the shell will have changed).

## Session 3 (2026-12-29) — Tabler icon system (docs/ICON-SYSTEM-SPEC.md)

### AGENT C — BLOCKED on one REQUEST (dependency); implementation complete and validated, not mergeable until the package is approved

**Gate.** PR #48 (`integration/visual-fidelity → main`) merged at 03:15 UTC as `e798472` during this session; before that the session was read-only (spec §6.1). No other PR touches the C paths (PR #51, the media lane, is `src/media/**`, `scripts/media/**`, `public/photos/**`).

### 1. Base, branch, worktree

Base `e798472` (`main`, merge of PR #48). Branch `agent/c-icon-system`, worktree `worktrees/c-icon-system`, created from `origin/main`. Lane check: every path below is inside `src/design/**`, `src/features/**`, `docs/progress/C-UI-SHELL.md`, `docs/progress/evidence/C-UI-SHELL/`.

### 2. Files created / modified

Created: `src/design/icons/registry.ts`, `Icon.tsx`, `icons.css`; tests `src/design/icons/Icon.test.tsx`, `registry.test.tsx`, `guard.test.ts`, `icons.css.test.ts`, `src/design/Tile.test.tsx`; evidence `docs/progress/evidence/C-UI-SHELL/icons/*.png` (10).
Modified: `src/design/Chevron.tsx` (same API, Tabler glyph), `src/design/Tile.tsx` (optional `icon` prop), `src/design/ui.css` (icon lane on `.u-tile-label-icon`; two dead lines removed from `.u-iconbtn`), `src/features/SearchBox.tsx`, `SuburbPreview.tsx`, `SuburbPage.tsx` (glyph swaps; `icon={tile}`), this file. Not touched: `tokens.css`, `ScopeCard`, `Home`, `PreviewPanel`, `BottomSheet`, `CouncilIndex`, `KeyCentres`, `Methodology`, `Credits`, every brand mark (`LogoMark`, `Pin`, `Skyline`, `brand.ts`), `src/map/**`, `src/layers/**`, `tests/**`, manifests.

### 3. Design decisions

- **One API:** `<Icon name size tone title className />`. `name` is a TypeScript union derived from the registry (10 names); `size` is a token (`xs` 14, `sm` 16, `md` 18 default, `lg` 20, `xl` 24, `2xl` 32 px); `tone` is `inherit` (default) / `muted` / `normal` / `accent`, each an alias of an existing token; `stroke`, `color` and pixel sizes are deliberately not props (the compiler rejects them). Decorative by default: `aria-hidden="true"`, `focusable="false"`, no `<title>`, no tab stop; `title` switches it to `role="img"` + `aria-label` for a standalone meaningful icon.
- **Tokens** (`icons.css`, imported by `Icon.tsx`): `--u-icon-size-*`, `--u-icon-stroke: 2`, `--u-icon-gap: 6px`. The spec's 1.8 is in Tabler's 24-unit grid and drew 1.20 px at 16 px — washed out beside the current 1.6–1.8 px glyphs (contact sheet, evidence file 10). 2 is the spec's own fallback (§2, §8).
- **Registry** (the only module importing `@tabler/icons-react`, static named imports): `lifestyle` → `IconCoffee`, `affordability` → `IconCurrencyDollar`, `areaType` → `IconHome`, `transport` → `IconBus` (Tabler has no tram glyph), `knownFor` → `IconStar`, `essentials` → `IconChecklist`, `search` → `IconSearch`, `close` → `IconX`, `back` → `IconArrowLeft`, `chevronDown` → `IconChevronDown`. Keys of the six tiles are the tile ids, so `Tile` takes `icon={tile}` and the compiler checks every tile has a glyph. Guard tests: the package is imported only by the registry, no `icons` namespace / `icons-list` / `dynamic-imports`, no filled variant, no inline `<svg>` in `src/design|features|app` outside `LogoMark`, `Pin`, `Skyline`.
- **Tile captions keep their height.** The 16 px icon sits in a reserved inline-start lane, out of the 14 px line box (`.u-tile-label-icon`). Measured in Chromium: tile heights are identical before and after on every surface (1280×800 panel 89.9/107.4 px; 1280×1000 panel 116/137.6 px; 390×844 sheet 116/137.6 px; suburb pages 134/155.6 and 155.6/177.2 px).
- **Kept custom on purpose:** logo mark, brand dot, skyline, sheet grabber; every legend swatch, lock marker, centre marker and MapLibre control (cartographic). `Pin.tsx` (filled, decorative, asserted by `scopeCard.test.tsx`) stays for now.
- **Deliberately not added:** an external-link icon on the suburb page's source links and a clear button in the search field — new affordances, not migrations; waiting for the orchestrator's word.

### 4. Commands run (worktree = base `e798472` + this change; install = the lockfile plus the requested package installed with `--no-save`, because the dependency is not approved yet — CI will be red until it lands)

- `npm run lint` — 167 files, 0 errors (base: 159 files, clean).
- `npm test` — **52 files, 502 passed, 1 skipped** (base: 47 files, 466 passed, 1 skipped; +36 tests in 5 files).
- `npm run build` — ok. Main chunk `index-*.js` 421,398 B / 126,673 B gzip (base 418,430 / 125,666: **+2,968 B raw, +1,007 B gzip**); `index-*.css` +919 B raw, +180 B gzip; `MapCanvas-*.js` unchanged; `grep -o 'svg-0' dist/assets/index-*.js | wc -l` → 10 (= registry size); no chunk named after Tabler.
- `npx playwright test --project=chromium-desktop --project=chromium-phone` — **74 passed, 3 skipped, 1 failed**; the failure is the budget gate below.
- Budget gate (`tests/e2e/budget.e2e.ts`, phone, bar 6000 ms), run alone and interleaved on this loaded 2-CPU sandbox: base 5822 ms (pass) / 6389 ms (fail); this change 6078 / 6107 ms (both over). The base tree's own two runs differ by 567 ms, about 100× the ≈6 ms of wire time +1.2 KB gzip can add, so no regression is attributable — but the gate is at its bar on this machine and must be re-run on a quiet machine and in CI once the dependency lands.
- Not run: WebKit and Firefox projects (CI only).

### 5. Evidence (`docs/progress/evidence/C-UI-SHELL/icons/`, Playwright Chromium, DPR 1, tree = `e798472` + this change, served from `scripts/e2e/serve.mjs`)

01 before / 02 after — floating panel 1280×800 · 03 after, panel 1280×1000: "AFFORDABILITY" overflows its tile with the icon (see §9, ruling 1) · 04 variant with the caption shown as "Rent": fits (a throwaway build; `en.ts` is unchanged in this branch) · 05 phone sheet 390×844 · 06 suburb page 390×844 · 07 search magnifier · 08 preview close · 09 back link · 10 glyph and stroke contact sheet (every tile candidate × 16/18 px × stroke 1.8/2/2.4).

### 6. Icons migrated and excluded

Migrated: disclosure chevron (one component, five call sites unchanged), search magnifier, preview close `×`, back-link glyph, and the six tile captions. Excluded: brand marks and the sheet grabber (custom), legend swatches, lock and centre markers, leader lines and the MapLibre attribution control (cartographic, Agent B), zoom `+`/`−` and the reset frame icon (`src/map/ZoomButtons.tsx`, Agent B — REQUEST 3).

### 7. REQUESTs

- **REQUEST 1 — orchestrator, dependency (the only blocker):** add the exact dependency `@tabler/icons-react` **3.63.0** (licence MIT; published 2026-12-28; `dist.shasum` `c2c9651f37d70a18b57bb39f3d81d19d0722b89b`; `dist.integrity` `sha512-GhdnTa2BjcCWEXCXmoREVQcr3PSpNeH9AqL80ov5CmwFKyGrVs2GSHJh0nisZzcBJgy1Wa0OzrIoJnChpexoWw==`; peer `react >= 16`, satisfied by react 19.3.1; `sideEffects: false`; brings the transitive `@tabler/icons@3.63.0`, ≈13 MB unpacked, never imported at runtime). Command: `npm install --save-exact @tabler/icons-react@3.63.0`. Reason: official tree-shakeable React SVG components for the owner-approved Tabler family (`docs/ICON-SYSTEM-SPEC.md` §1, §6.3). Measured effect: +1,007 B gzip to the main chunk for 10 icons. The spec's observed 3.62.0 is superseded; say if it is preferred.
- **REQUEST 2 — orchestrator, "Affordability" caption ruling:** "AFFORDABILITY" is ≈106 px wide and the tile's content box is 112 px in the full desktop panel (≈120–125 px in the compact one), so a 16 px icon before it overflows at viewport heights above 880 px and sits 9 px from the edge at 1280×800 (evidence 03). Options: (A, recommended) display the caption as "Rent" — the tile shows the Homes Victoria median rent — or "Housing"; one string in `src/i18n/en.ts`, no test depends on it, tile id and SPEC wording unchanged; (B) stack the icon above the caption (tiles ≈19 px taller, against spec §4); (C) no icons in the desktop floating panel (against the spec's acceptance criterion). This branch keeps "Affordability" until the ruling.
- **REQUEST 3 — Agent B:** `src/map/ZoomButtons.tsx` draws `+` (line 90), `−` (line 99) and the `FitIcon` frame (lines 25-44) by hand. Once this lands, render them with `<Icon name="zoomIn" size="xl" />`, `<Icon name="zoomOut" size="xl" />`, `<Icon name="resetView" size="lg" />`; I will register `zoomIn: IconPlus`, `zoomOut: IconMinus`, `resetView: IconFocus2` (all verified in 3.63.0) on request. Names "Zoom in", "Zoom out", "Metropolitan view" and the 44 px targets stay. Note the `FitIcon` SVG is `aria-hidden` and also carries a `<title>` that duplicates the button's `aria-label`.
- **REQUEST 4 — Agent E (`tests/**`):** add `tests/e2e/icons.e2e.ts` on the six projects: each `.u-tile-label` holds one `svg[aria-hidden="true"]` and its text stays on one line inside the tile; tile heights equal a baseline recorded on `main`; the close button resolves exactly once by name; `svg[tabindex]` count 0; no `svg` without `aria-hidden` or `role` inside the preview panel or sheet body; the close button and back link in the ≥44 px check; an icon-contrast check (≥3:1) for icon-only controls — `uiContrast` in `scripts/e2e/lib/dom.mjs` skips elements with empty text (lines 198-199).
- **REQUEST 5 — orchestrator, conventions:** (a) this report is appended to `C-UI-SHELL.md` because the lane check allows no other progress path; confirm, or add `docs/progress/C-ICON-SYSTEM.md` and `docs/progress/evidence/C-ICON-SYSTEM/` to the manifest and `pack.c` in `scripts/ci/lane-check.mjs`. (b) Confirm the PR target (`main`) and whether the icon system lands before, after or beside the legend relocation (`docs/MAP-INTERACTION-AND-LEGEND-SPEC.md`; the two overlap only in `ui.css`, different sections). (c) Say whether the external-link icon on the suburb page's source links is wanted.

### 8. Risks and follow-up

Budget gate at its bar on loaded machines (§4). Platform fonts may widen "AFFORDABILITY" by a few pixels, which is why ruling 2 matters even for the compact panel. Chrome may draw its own × in the council filter (`type="search"`), out of scope here. The `Pin.tsx` in the "31 council areas" pill could move to `IconMapPin` later, once the legend relocation has settled.

### 9. Next step once the dependency is on `main`

Fast-forward this branch to `main`, re-run lint, test, build and the Chromium projects, re-run the budget gate on a quiet machine, apply ruling 2 if it is option A, capture the evidence into the assigned path against the real branch, mark the PR ready. Do not merge or deploy.

### Session 3 addendum (later the same day) — dependency landed; branch merged and re-verified

The owner approved REQUEST 1 and instructed the dependency commit. `npm install --save-exact @tabler/icons-react@3.63.0` was run in a scratch copy of `main`; the commit **`8593d7e`** ("deps: pin @tabler/icons-react 3.63.0 for the icon system (owner-approved)") adds exactly `package.json` (+1 dependency line) and `package-lock.json` (+27 lines: `@tabler/icons-react` 3.63.0, integrity `sha512-GhdnTa2Bjc…`, MIT, and the transitive `@tabler/icons` 3.63.0) and was pushed to `main`. Gates on that tree before committing: lint 203 files clean, 708 tests passed / 2 skipped, build ok.

The branch merged `origin/main` (`c86830a`; brings the media lane, PRs #51/#52 — no conflict; `SuburbPage.tsx` and `SuburbPreview.tsx` auto-merged, both the `Icon` and `SuburbMedia` imports/usages present). Re-run on the merged tree:

- `npm run lint` — 211 files, 0 errors · `npm test` — **744 passed, 2 skipped** (main 708 + this branch's 36) · `npm run build` — ok.
- Bundle vs `main@8593d7e`: main chunk 440,715 → 443,747 B raw, 131,242 → **132,155 B gzip (+913 B)**; CSS +180 B gzip; `MapCanvas` unchanged; `svg-0` count 10; no Tabler-named chunk.
- Re-captured on the merged tree (Chromium, DPR 1): tile heights identical to `main` on every surface (1280×800 89.9/107.4/112.7 · 1280×1000 116/137.6/138.8 · 390×844 116/137.6/138.8 px). The 112.7 px tile and the wrapped "Lifestyle" caption exist on `main` before this branch (media lane) — not caused by the icons. The only this-branch delta remains the "Affordability" caption overflow at 1280×1000 (REQUEST 2, still open).
- Playwright Chromium desktop+phone: **74 passed, 3 skipped, 1 failed** — the budget gate in-suite (6134 ms). Run alone, interleaved with `main`: main 6366 / 6085 ms (both over), this branch **5985 / 5955 ms (both under)** — the gate sits at its bar on `main` itself on this loaded 2-CPU sandbox; the icons (≈5 ms of wire) are not the cause. CI on the PR is the authoritative run.
- Not run locally: WebKit and Firefox (CI only).

PR #53 marked ready for review. Still open: REQUEST 2 (caption ruling — recommended "Rent"), REQUEST 3 (Agent B, zoom controls), REQUEST 4 (Agent E, icons e2e), REQUEST 5 (conventions/sequencing).

### Session 3 addendum 2 — rent-index round merged; icons re-verified on `main@0c76a5c`

The owner's PR #63 (rent index on the affordability tile) landed on `main` while this branch was in review; the branch merged it cleanly (`4f39a1a` — both `icon={tile}` and the new `indexLine` meta coexist). Re-verified on the new base against a fresh build of `main@0c76a5c`:

- `npm run lint` 211 files, 0 errors · `npm test` **746 passed, 2 skipped** · `npm run build` ok · lane check exit 0.
- Bundle vs `main@0c76a5c`: main chunk +3,032 B raw / **+916 B gzip**; CSS +919 B raw / +180 B gzip; `svg-0` count 10; no Tabler-named chunk.
- Browser, same capture on both trees: tile heights identical on every surface (compact panel 89.9/107.4/152.3 · 1280×1000 and phone 116/137.6/178.4 px — the taller tiles and the wrapped "Lifestyle" caption come from the rent-index content, not the icons). The only branch-caused difference remains the "Affordability" caption overflow at 1280×1000 (REQUEST 2 still open). Evidence files 02/03/05 replaced with captures on the new base.
- The earlier CI run on `f17ea74` was cancelled mid-run while the owner was landing PR #63; this push supersedes it.

---

<!-- map-detail round (Round 3, restarted 29 December 2026): the sessions below are the new round's own log, previously kept in a file this round replaced. The history above (through the round-4 selected-label yield) is the canonical earlier record. -->

Branch `agent/c-ui-shell` · worktree `worktrees/c-ui-shell` · base: Session 0 tip `b46c6d3` (`integration/map-detail`). Report format: `orchestrator/AGENT-RULES.md` §6.

## Session 1 (2026-12-30) — AGENT C — DONE (session-1 scope; detail-band visual recheck pending Agent B's layers)

### 1. Status

**AGENT C — DONE** for the parallel-safe session-1 scope: the overlay layer control (all seven contract groups, the bus sub-toggle, the shopping symbol list, per-device persistence), the credits naming DTP GTFS and the OSM detail set, the contract §7 colours as CSS variables, the methodology paragraph, and panel/sheet/search/header checks at both viewports over the base map. Deferred by design (session 2, spec §5): the same checks over Agent B's real detail layers once they reach the integration branch, and the exact-zoom-15 capture (see §10).

### 2. Base / branch / worktree

Base `b46c6d3`; branch `agent/c-ui-shell`; worktree `/home/z/projects/draft-51f2fd8d-b21e-4613-8d0d-76bc63615246/Urbanica/worktrees/c-ui-shell`. Lane paths only (`src/design/**`, `src/features/**`, `src/i18n/**`, `src/app/**`, this file, `docs/progress/evidence/C-UI-SHELL/`). `src/core/store.ts` read, never edited (all seven overlay flags were already there — no REQUEST needed).

### 3. Files created / modified

Created: `src/design/icons/Icon.tsx`, `src/design/icons/registry.ts`, `src/design/icons/icons.css` (the icon-system foundation, API-identical to the unmerged `agent/c-icon-system` branch plus seven layer-control glyphs), `src/design/tokens.test.ts`, `src/features/LayerControl.tsx`, `src/features/LayerSwatches.tsx`, `src/features/layerControl.test.tsx`, evidence PNGs (7 files, `docs/progress/evidence/C-UI-SHELL/s1-*`).
Modified: `src/design/tokens.css` (the `--u-detail-*` colour variables), `src/design/ui.css` (layer-control styles + swatch styles), `src/features/ScopeCard.tsx` (mounts the control above the coverage key), `src/features/Credits.tsx` (+ the GTFS line), `src/features/Methodology.tsx` (+ the data-source paragraph), `src/features/useCompactPanel.ts` (+ `usePhoneLayout`), `src/i18n/en.ts` (layers.*, credits rewording, methodology.detail), `src/features/preview.test.tsx` (credit-count 6→7 with the new line asserted), `src/features/methodology.test.tsx` (+ the paragraph).

### 4. Summary and decisions

- **Layer control** (`src/features/LayerControl.tsx`, CONTRACTS-DETAIL §9): one row per group in the contract's order — Streets & roads, Public transport (containing the Bus routes sub-toggle), Affordable shopping (with market / fruit and vegetable shop / discount chain / supermarket / op shop), Landmarks, Parks, Taxi ranks. Each row is a real `input[type=checkbox]` wrapped in its label (native `aria-checked`, keyboard-operable, the whole row a ≥44 px target), writes `setOverlay` from the Session-0 store, and carries its 20 px Tabler icon plus a swatch in the contract colours (`LayerSwatches.tsx`): the road hierarchy (freeway/street/footpath composite), rail+tram+station, the bus line at its 55 % opacity, the two shopping dot classes, the brand-logo tile (owner decision: chains draw their own logo — the tile is the stand-in, the note says so), the landmark dot, the small-park green, the yellow taxi dot with dark outline.
- **Bus sub-toggle**: nested inside the transit row; while transit is off it renders disabled and shows the effective state (the stored choice survives, so re-enabling transit restores the bus routes) — see REQUEST C-2 for the visibility semantics Agent B should apply.
- **Collapsible**: the control is a disclosure inside the scope card, open by default on tall desktop windows, collapsed to its one title row on the compact panel (≤880 px tall, `useCompactPanel`) and on phones (`usePhoneLayout`, the 768 px sheet breakpoint) — my reading of "collapses to the legend's current footprint on a phone", documented in the component.
- **Off state**: a group's icon and swatch dim to 40 % (a 160 ms transition the global reduced-motion rule in tokens.css disables); the label keeps full contrast.
- **Icons**: first Tabler glyphs in the app. `src/design/icons/` mirrors the unmerged `agent/c-icon-system` branch byte-for-byte (wrapper, tokens, first ten registry keys) so the branches merge cleanly; appended: `roads` (IconRoad), `publicTransport` (IconTrain), `busRoute` (IconBus), `affordableShopping` (IconShoppingBag), `landmark` (IconStar), `parks` (IconTrees), `taxiRank` (**IconCar** — the pinned `@tabler/icons-react` 3.63.0 ships no taxi glyph; verified no export matching /taxi|cab/i; substitution recorded in registry.ts. "tree" → IconTrees follows docs/ICON-SYSTEM-SPEC.md §4).
- **Colour variables**: the contract §7 colours land in `tokens.css` as `--u-detail-*` (list in REQUEST C-1); swatches read them, so legend and B's map share one source. The small-park green `#d9edcf` is my "one step lighter than the Vicmap park green (#cfe6c4)" starting value for B to calibrate.
- **Credits**: `credits.transit` ("Public transport lines: Department of Transport and Planning (GTFS Schedule), CC BY 4.0") added; `credits.osm` reworded to "Stops, roads, parks, shops and landmarks: © OpenStreetMap contributors, Open Database Licence (ODbL)" (replaces the CBD-only "streets, stations, landmarks and bays" wording); the one-line summary now names all three sources; the Vicmap lines are untouched.
- **Methodology**: one paragraph — OSM-built tiles for street/park/landmark/shop detail, DTP GTFS for the lines, "rerun about four times a year" (spec §8's quarterly refresh).
- **Tests** (mine, never weakened): `layerControl.test.tsx` (9 tests: rows/labels/order, real labelled checkboxes, store+localStorage writes and restore, the bus sub-toggle's parent-following, the shopping symbols incl. two logo tiles and three dots, disclosure defaults per viewport incl. a compact-panel case, keyboard path); `tokens.test.ts` (21 contract colours pinned to §7 values); methodology and preview tests extended for the new copy. Note: jsdom's `matchMedia` really evaluates queries (its viewport is 1024×768, which matches the compact query) — the tests stub it explicitly.

### 5. Commands run and results (this sandbox, 2 CPUs)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 215 files, 0 errors, 0 warnings (4 `noDescendingSpecificity` warnings I introduced were fixed by selector reordering) |
| `npm test` | exit 0 — 57 files, **756 passed, 2 skipped** (baseline 724 passed; +32: 10 layer-control, 21 token, 1 methodology) |
| `npm run build` | exit 0 — `index-BZQ7DSNO.js` 457.34 kB (base `b46c6d3`: 445.64 kB — **+11.7 kB**, 7 Tabler glyphs + control + strings; the whole Tabler package would be far larger: tree-shaking works), CSS 24.88 kB (base 20.17 kB), `MapCanvas` chunk unchanged at 1,094.96 kB |
| `node scripts/e2e/serve.mjs --port 4175` + Playwright Chromium | visual checks below; server killed after |

### 6. Evidence (docs/progress/evidence/C-UI-SHELL/, commit `adabf0e`)

`s1-1280x800-cbd-locality-layers-open-adabf0e.png` (205 KB), `s1-1280x800-cbd-locality-off-state-adabf0e.png` (210 KB), `s1-1280x800-cbd-transition-panel-adabf0e.png` (338 KB, clipped to 1000 px — the full-width frame was 459 KB, over the cap), `s1-1280x800-footscray-locality-panel-adabf0e.png` (135 KB), `s1-390x844-cbd-locality-sheet-layers-adabf0e.png` (59 KB), `s1-390x844-cbd-transition-sheet-adabf0e.png` (81 KB), `s1-390x844-footscray-locality-sheet-adabf0e.png` (149 KB).

Measured in-page (Playwright, real Chromium, public interfaces only — search box, zoom buttons, disclosures):

- **44 px targets PASS** at both viewports: 7 toggle rows, minimum row height 44 px; checkbox 18×18; search input 420×44; logo 44 px tall (desktop 1280×800 and phone 390×844, sheet expanded).
- **Contrast PASS**: `.u-layer-name` #1d1d1f on the panel 16.83:1; `.u-layer-kind` #6e6e73 5.07:1 (AA 4.5).
- **Persistence PASS**: untick streets+taxi → `localStorage["urbanica.overlays.v1"]` written → reload → both still unticked.
- **Bus sub-toggle PASS**: transit off → bus input disabled and unchecked while its stored flag survives; transit on → bus restored.
- **Zoom bands reached through the public controls**: the Melbourne/Footscray selection flights land in the locality band (≈12.5); three ±1.0 zoom steps reach the transition band (desktop) — the round's "zoom 12.5" checks ran there. See §10 for the zoom-15 gap.

### 7. Sources

Not applicable (interface lane). The credited sources are the contract's: DTP GTFS Schedule (CC BY 4.0), OpenStreetMap contributors (ODbL), Vicmap lines as before.

### 8. Commits and PR

Commits `adabf0e` (implementation + tests) and `766273a` (this report) on `agent/c-ui-shell`; **PR #69** against `integration/map-detail`: https://github.com/assadigit/Urbanica/pull/69

### 9. REQUESTs

- **REQUEST C-1 (Agent B — colour tokens).** `src/design/tokens.css` now publishes the contract §7 colours as CSS variables; please read or mirror them (the existing `style.test.ts` mirror pattern) so the GL paint expressions and the legend swatches cannot drift: `--u-detail-freeway-casing #d9d4c9`, `--u-detail-arterial-casing #dedad2`, `--u-detail-street-casing #e3e1dc`, `--u-detail-road-line #ffffff`, `--u-detail-lane #e8e6e2`, `--u-detail-footpath #d8d6d2`, `--u-detail-rail #9a968f`, `--u-detail-tram-track #c47a5a`, `--u-detail-tram-line #00754a`, `--u-detail-bus-line #e87722`, `--u-detail-station #1d1d1f`, `--u-detail-tram-stop #00754a`, `--u-detail-bus-stop #e87722`, `--u-detail-taxi #f2b705`, `--u-detail-shopping-owner #7a3ea1`, `--u-detail-shopping-other #b58ac9`, `--u-detail-landmark #5b6b7a`, `--u-detail-landmark-label #3f4247`, `--u-detail-road-name-major #7a7a78`, `--u-detail-road-name-minor #8b8b89`, `--u-detail-park-small #d9edcf` (a starting value — calibrate the small-park green and update the variable + `tokens.test.ts` together; train-line colours stay per-line from GTFS, V/Line dashed 4/3, so they have no variable).
- **REQUEST C-2 (Agent B — overlay application).** Apply `useOverlays` (src/core/store.ts) to the §9 layer lists with `setLayoutProperty`, lazy-load the transit files per group, and draw the two bus layers only while **`overlays.transit && overlays.bus`** (bus is a sub-toggle of public transport; my control disables the bus checkbox and shows the effective state while transit is off, and the stored choice survives). E's gate hooks, should E want them: `input[data-testid="overlay-<id>"]` (real checkboxes, `checked`/`disabled`), `.u-layer-row[data-overlay="<id>"][data-off]`, `data-parent-off` on the bus row.
- **REQUEST C-3 (Agent B or orchestrator — map attribution).** The static attribution line in `src/map/MapView.tsx` (B-owned, outside my paths) still reads "Streets, stations, landmarks and bays: © OpenStreetMap contributors (ODbL)" with no GTFS credit. Proposed: append " · Public transport lines: Department of Transport and Planning (GTFS Schedule), CC BY 4.0" and reword the OSM segment to "Stops, roads, parks, shops and landmarks: © OpenStreetMap contributors (ODbL)" to match `src/i18n/en.ts` (`credits.transit` / `credits.osm`). My changes already cover the panel, the sheet, the suburb page and the summary line.

### 10. Risks, limitations, follow-ups

- **The zoom-15 capture is deferred.** The sandbox's GL renderer degraded mid-session: after ~13:00 local, fresh Playwright contexts stopped painting the MapLibre canvas (waitForFunction timed out at 90 s with "GPU stall due to ReadPixels" warnings; the page, data and DOM chrome all load). All seven screenshots and every measurement above were captured while the canvas painted normally, at the locality band (≈12.5, the selection flight's landing) and the transition band. The panel/sheet/target/contrast checks are zoom-independent DOM facts, so they hold at zoom 15; the visual *over-the-detail-map* recheck belongs to session 2 once Agent B's layers make z12.5 and z15 differ anyway.
- Only public controls can drive the camera (zoom buttons step ±1.0; no numeric zoom hook) — exact 12.5/15 targeting is E's measurement problem with B's layers merged; my bands are reported honestly.
- The control defaults collapsed on the compact panel (≤880 px tall windows, which includes 1280×800) and phones. If the owner prefers always-open on desktop, it is a one-line change in `LayerControl.tsx`.
- The shopping symbol list explains the two dot classes and the logo tiles but not every §2 zoom threshold (dot-from/label-from zooms) — the contract's §9 fixes the rows, not a per-symbol zoom table; raise with the orchestrator if more granularity is wanted.
- `agent/c-icon-system` (unmerged) owns the same `src/design/icons/` files; my copy is byte-identical for the shared parts, so the merge should be a trivial extension of the registry.

### 11. Next step for this lane (after A → B merge into `integration/map-detail`)

Merge `integration/map-detail` into `agent/c-ui-shell`, rebuild, and redo the panel/sheet checks over the real detail layers at zoom 12.5 and 15 over the CBD and Footscray at 1280×800 and 390×844 (the fixture area), with the overlay control open and groups toggled off — verifying the swatches against B's calibrated colours and filing any B-side findings as REQUESTs; then hand E the DOM hooks for the §7 overlay-control gate.

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica. Read `docs/map-detail-round/map-detail-pack/agents/AGENT-C-UI-SHELL.md`, `docs/progress/C-UI-SHELL.md` (your progress file — session 1 built the overlay layer control, credits, colour tokens and the icon foundation) and `orchestrator/CONTRACTS-DETAIL.md` §7 and §9. Work only in your worktree `worktrees/c-ui-shell` on branch `agent/c-ui-shell`; never run npm install; merge `origin/integration/map-detail` (never rebase, never force-push). Session 2 work: (1) merge, rebuild and re-run the panel, sheet, search and header checks at zoom 12.5 and 15 over the CBD and Footscray at 1280×800 and 390×844 now that Agent B's detail layers are on the integration branch — confirm the swatches match B's calibrated colours, filing REQUESTs for anything outside your paths (see REQUESTs C-1..C-3 in the progress file: token mirror, transit&&bus visibility, the MapView.tsx attribution line); (2) check nothing important is hidden behind a panel with the busier map and fix what is yours; (3) update docs/progress/C-UI-SHELL.md with measured results and screenshots under docs/progress/evidence/C-UI-SHELL/ (≤10 files, <400 KB each), commit, push, and open the pull request against `integration/map-detail` with the GitHub API (the `gh` CLI is not installed). End with the AGENT-RULES §6 session report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt.

## Session 2 (2026-12-30) — AGENT C — DONE (session-2 scope; push blocked, commits ready in the worktree)

### 1. Status

**AGENT C — DONE** for the session-2 scope: the panel, sheet, search and header checks over Agent B's real detail layers at zoom 12.5 and 15 at 1280×800 and 390×844 over the CBD and Footscray (fixture-served), the swatch-against-map colour verification (one drift found and fixed in my files: the small-park green now follows B's calibrated `#d5e9cb`), the credits harmonisation B asked for (their REQUEST 3), the overlay-toggle matrix re-run against B's baked visibility (one contract-semantics gap found, filed as REQUEST C-5 to B), and the nothing-hidden-behind-a-panel measurements. **Initially blocked on push** (the prompt's token was dead; reported), then unblocked when the owner reactivated it — see the addendum (§12) for the reconciliation with the parallel session and the re-verification on the merged tree; the pushed branch supersedes the scratch-merge basis of §§4–5.

### 2. Base / branch / worktree

Base: `integration/map-detail` tip `4d057257` (Session 1 REQUEST answers), merged in as `49a56d08` (clean — no shared files). Branch `agent/c-ui-shell`, worktree `worktrees/c-ui-shell` (this sandbox: `/home/z/projects/draft-831a9eb8-3ca4-457c-954e-34f8f2af9bd2/worktrees/c-ui-shell`). **B's PR #68 was still open**, so the checks ran on a scratch worktree (`/tmp/scratch-b`, branch `scratch/c-b-checks`, never pushed) merging `agent/c-ui-shell` with `origin/agent/b-map-layers` (their `893e17f`), built and served with the fixture mounted under `dist/data` (B's session-1 method). Disclosed scratch-only stand-in: B's pushed branch does not compile (`src/map/data.url.test.ts` still references the removed `MapData.streetTiles`; see REQUEST C-4), so the scratch stubs that one test to let the merge build. The stub was never committed to any lane branch.

### 3. Files created / modified (all inside the C row of the manifest)

Modified: `src/design/tokens.css` (`--u-detail-park-small` `#d9edcf` → B's calibrated `#d5e9cb`, comment rewritten), `src/design/tokens.test.ts` (the park value pinned — was a pattern, now an exact assertion), `src/i18n/en.ts` (`credits.summary`, `credits.transit` = B's wording verbatim, `credits.osm` = B's coverage list extended with the round's landmark/shop layers), `src/features/preview.test.tsx` (the two credit assertions follow the new text), `docs/progress/C-UI-SHELL.md` (this report).
Created: `docs/progress/evidence/C-UI-SHELL/s2-*.png` (9 files, listed in §6).
Scratch (never committed): `/tmp/s2-probe.mjs`, `/tmp/s2-gapfill.mjs`, `/tmp/s2-footscray-desktop.mjs`, the stubbed `data.url.test.ts` in `/tmp/scratch-b`.

### 4. Summary and measured findings

- **Exact zooms through public controls, measured (not guessed).** The camera was read through React fiber introspection (`getZoom`/`getStyle`, read-only; never set). Desktop: the City of Yarra council flight clamps at `LGA_FLY_MAX_ZOOM` → **zoom 12.500 exactly**; the "Melbourne central city" key-centre flight lands at `CENTRE_FLY_ZOOM` = 12.000 exactly, and three +1.0 zoom buttons give **15.000 exactly**. Phone: every council fit lands below 12.5 (Yarra 11.676), so the closest reachable at-or-above the 12.5 tram threshold is **12.676** (Yarra flight + one step) — reported as such; z15 is **15.000 exactly** (centre flight + three steps) on both viewports. City of Melbourne's LGA fit lands 12.40 on desktop (not clamped — the LGA spans ~0.12° of longitude), which is why Yarra was used.
- **Tram lines at 12.5 (desktop) and 12.68 (phone): loaded and drawn** — `transit-tram-line` visible, `tram-lines.geojson` fetched at the threshold; train lines from 11; `detail-stop-station` dots visible. B's TransitLoader lazy gates work as designed when a flag is genuinely off: on the phone (bus default off) zero bus bytes were ever fetched.
- **Swatches against B's drawn map — 10 of 11 measured paints match my CSS variables exactly**: freeway/arterial/street casings `#d9d4c9`/`#dedad2`/`#e3e1dc`, road line `#ffffff`, lane `#e8e6e2`, footpath `#d8d6d2`, rail `#9a968f`, tram track `#c47a5a`, tram line `#00754a`, bus line `#e87722`. The one drift — small parks: B draws `#d5e9cb` (calibrated against theme.park), my session-1 starting value was `#d9edcf` — is fixed in my files this session; the rendered swatch now computes `rgb(213,233,203)` = `#d5e9cb`, and pixel analysis of the z15 screenshots finds B's drawn green present with the layers open (desktop 126 px, phone 26 px) and **absent (0 px) with parks unticked** on both viewports. Train-line colours stay per-line from GTFS (no variable, per contract §7).
- **Overlay-toggle matrix over B's baked style** (my REQUEST C-2 mechanism, as blessed by the orchestrator's §9 reword): streets untick → all 8 drawn street layers `visibility: none`, retick → visible (the two road-name layers are B's session-2 work, not yet in the style — the contract §9 id list is what my rows and B's `overlayGroups.ts` already carry); transit untick → all 10 transit layers none; parks untick → `detail-park` none (pixel-proven). Persistence re-proven: taxi untick → `urbanica.overlays.v1` written → reload → the flag survives (`taxiVisAfterReload` — the taxi layer itself is B's session-2, so "missing" is expected, not a persistence failure).
- **REQUEST C-5 (found live, reproduced twice per viewport): the bus sub-toggle semantics do not hold on the map.** With transit unticked and bus's stored flag still on (reachable: tick bus, then untick transit — my control correctly disables the bus row and shows the effective state, `data-parent-off`, input disabled), B's `hiddenLayerIds` only checks each group's own flag, so `transit-bus-line` and `detail-stop-bus` **remain visible**, and `TransitLoader` fetches `bus-lines.geojson` (the 1 MB file) at zoom ≥ 14.5 on `busOn` alone — measured: 1 fetch, both layers visible, desktop; the control and the map disagree. Proposed one-line fixes in §9 REQUESTs below.
- **Credits harmonised** (B's REQUEST 3): `credits.transit` is now B's `MapView.tsx` wording verbatim ("Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning (CC BY 4.0)"); `credits.osm` follows B's coverage list ("Detail map (roads, railway lines, tram tracks, stops, rivers, small parks…)") extended with "landmarks and shops" so the panel names the round's whole scope; `credits.summary` says "Train, tram and bus lines: DTP GTFS (CC BY 4.0)". REQUEST C-6 asks B to drop their stale "Streets, stations, landmarks and bays" segment and mirror the panel wording when their session-2 layers land.
- **Nothing important hidden behind a panel, measured at exactly z15**: desktop header 1280×68, panel 16,76 + 344×714 (fits the 380 px reserve), search 420×44 inside the header, layer-control rows 44/88/44/183/44/44/44 (min 44, the whole row the target), checkbox 18×18, no horizontal overflow; the open control is taller than the panel's client height, so the panel scrolls — every row reachable, and the control defaults collapsed on 1280×800 anyway. Phone at exactly z15, sheet expanded, control open: sheet 390×620 from y=224, 224 px of map visible above it, rows 44/88/44/183/44/44/44, row targets 44×7, sheet body scrolls (2163 content in 619 client; the last two rows need a scroll — normal for a disclosure this tall).
- **Footscray at exactly z15.0 on both viewports.** Phone: 10 z15 tiles fetched, painted (pixel-verified). Desktop: with the panel reserving 376 px, the centre flight places the Footscray point ~190 px east of the canvas centre, so at z15 the un-panned canvas lies wholly west of the fixture's bounds — MapLibre correctly culls out-of-bounds tiles (0 z15 requests, **no console errors**). A real 2×~980 px drag east (public control, as B's session-1 probe) brings the fixture into frame: 8 z15 tiles, painted (street 326 px, railway 111, parks 955, train lines 924 in sampled pixel counts). This is a fixture-coverage fact, not a defect; on production the full set covers it.
- **Console**: desktop 50 / phone 7 errors, **all** tile-404 noise from the 24-tile fixture (the serve script answers unknown `.pbf` with a raw 404 where Cloudflare's SPA fallback answers `200 text/html`; both shapes unit-tested by B's protocol handler and harmless). **Zero JS/page errors** on every run.

### 5. Commands run and results (final tree = agent/c-ui-shell @ f2dec6e2; scratch tree for browser runs)

| Command | Where | Result |
|---|---|---|
| `npm run lint` | my branch | exit 0 — 215 files, 0 errors, 0 warnings |
| `npm test` | my branch | exit 0 — 57 files, **757 passed, 2 skipped** (756 at session 1; +1 from the orchestrator's contracts tests in the merge; my park pin changes no count) |
| `npm run build` | my branch | exit 0 — `tsc --noEmit && vite build` green |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | my branch | exit 0 — no out-of-lane path touched |
| `npm ci` ×2 | fresh sandbox | the merge + scratch worktrees (the pack's "shared install" does not exist in this sandbox) |
| `npx tsc --noEmit` | pristine `origin/agent/b-map-layers` @893e17f | **2 errors — TS2339 `streetTiles` in `src/map/data.url.test.ts`** (REQUEST C-4) |
| `npm test` | scratch merge (mine + B's) | 61 files, 835 passed, 1 failed — the same stale test only; after the scratch-only stub: all green |
| `npm run build` + fixture mount + `node scripts/e2e/serve.mjs --port 4180` + Playwright probe/gap-fill/footscray scripts | scratch merge | the measurements of §4; screenshots in §6 |

### 6. Evidence (docs/progress/evidence/C-UI-SHELL/s2/, commit `0ad3be45` — re-captured on the pushed tree, see §12)

9 files, Chromium headless, DPR 1, each < 400 KB, taken on the final merged tree (`0ad3be45`: the parallel session's session-3 branch + this session's fixes), served with `serve.mjs --fixture tests/fixtures/detail-tiles` (E's fixture-mapped mode):
`s2-1280x800-cbd-z125-layers-open-0ad3be45.png` (324 KB, zoom measured 12.500), `s2-1280x800-cbd-z15-layers-open-0ad3be45.png` (250 KB, 15.000), `s2-1280x800-cbd-z15-parks-off-0ad3be45.png` (259 KB, streets back on, parks unticked — 0 park pixels), `s2-1280x800-footscray-z15-0ad3be45.png` (259 KB, 15.000 after the disclosed drag), `s2-390x844-cbd-locality-layers-open-0ad3be45.png` (62 KB, zoom measured 12.676 — closest reachable ≥ 12.5), `s2-390x844-cbd-z15-layers-open-0ad3be45.png` (104 KB, 15.000), `s2-390x844-cbd-z15-parks-off-0ad3be45.png` (106 KB, 0 park pixels), `s2-390x844-footscray-z15-0ad3be45.png` (220 KB, 15.000), `s2-390x844-cbd-z15-sheet-layers-expanded-0ad3be45.png` (104 KB, sheet + control open, 224 px of map above). The z12.5 frames now carry the rebuilt fixture's real PTV line colours (Hurstbridge blue #15286b, red #be1014, light blue, pink sampled among the saturated pixels) — the earlier placeholder `#0b5cab`/`#8d4b9e` pair is gone.

### 7. Sources

Interface lane — no new external sources. The credited ones are the contract's (DTP GTFS CC BY 4.0; OpenStreetMap contributors ODbL; Vicmap lines as before). Park-green calibration is B's (`agent/b-map-layers` `src/map/theme.ts`, read 30 December 2026).

### 8. Commits and PR

`49a56d08` (merge `integration/map-detail` `4d057257`), `f2dec6e2` (park green + credits), `694fd6b8` (this report + the first evidence set), then after the unblock: `0ad3be45` (merge with the parallel session's `3a4c5d9e` — the park conflict resolved to their mirror-test version, my pin dropped as redundant) and the re-verification commit. **PR #74** against `integration/map-detail` carries the session-2 work: https://github.com/assadigit/Urbanica/pull/74 (PR #69, session 1, was merged as `2896c770` before this push).

### 9. REQUESTs

- **REQUEST C-4 (Agent B — broken build on your branch).** `origin/agent/b-map-layers` @`893e17f` fails `npx tsc --noEmit` (and therefore `npm run build`): `src/map/data.url.test.ts:28-29` references `data.streetTiles`, which your session-1 removed from `MapData` (the CBD street-tile template test). Your session-1 report's "build green" does not reproduce on the pushed branch. Fix in your lane: delete `data.url.test.ts` with the street-tile source, or rewrite it for the detail protocol (the URL-absoluteness property it tested moved to `tileProtocol.url.test.ts`).
- **REQUEST C-5 (Agent B — §9 bus sub-toggle semantics, reproduced live twice per viewport).** With `overlays.transit = false` and `overlays.bus = true` (reachable through my control: tick bus, then untick transit — the bus row disables, `data-parent-off`), (a) `src/map/overlayGroups.ts` `hiddenLayerIds` should hide the `bus` group's layers when `!transit` (today `transit-bus-line` and `detail-stop-bus` stay visible: measured), and (b) `src/map/TransitLoader.tsx`'s bus branch should gate on `transitOn && busOn` (today it fetches the 1 MB `bus-lines.geojson` at zoom ≥ 14.5 on `busOn` alone: measured 1 fetch with transit off). Proposed: `if (!overlays.transit) hidden.add(...OVERLAY_LAYERS.bus)` in `hiddenLayerIds`, and add `transitOn &&` to the bus condition in `TransitLoader`.
- **REQUEST C-6 (Agent B — attribution mirror, your REQUEST 3 answered from my side).** My panel lines now read "Train, tram and bus lines: GTFS Schedule, © Department of Transport and Planning (CC BY 4.0)" (yours verbatim) and "Detail map (roads, railway lines, tram tracks, stops, rivers, small parks, landmarks and shops): © OpenStreetMap contributors, Open Database Licence (ODbL)". Please (1) drop the stale "Streets, stations, landmarks and bays: © OpenStreetMap contributors (ODbL)" segment in `MapView.tsx` `credits.live` (it duplicates the detail-map segment), and (2) when your session-2 landmark and shopping layers land, extend the detail-map coverage list to "…, landmarks and shops" so map and panel match again.
- **REQUEST C-1 follow-through (Agent B / orchestrator — token single source).** B mirrored the §7 values GL-side in `src/map/theme.ts` as requested; 10 of 11 measured paints match my variables byte-for-byte, and the park value now follows B's calibration. Two sources remain (their `theme.ts`, my `tokens.css`) — both pinned to contract §7 by tests on each side (my `tokens.test.ts` pins 22 values incl. the park; their `style.test.ts` mirrors the contract). Keep both pinned; if the contract value ever changes, change the contract first.

### 10. Risks, limitations, follow-ups

- **Push blocked** (see §1): the prompt's fine-grained token is dead; the sandbox's stored credential is read-only for this repo. Everything is committed locally in the worktree; the next session (or the owner) pushes with a live credential — the exact state: `agent/c-ui-shell` = `6edc879` (PR #69) + `49a56d08` (merge) + `f2dec6e2` (fixes) + this report/evidence commit.
- The z15 checks ran over B's **session-1** layers (their PR #68 is unmerged): road names, station/tram-stop labels, taxi ranks, shopping pins and landmark layers are still to come in B's session 2. The toggle matrix covered every §9 layer that exists in the style; the remaining ids are listed in B's `overlayGroups.ts` (already wired to my rows and E's gate).
- The phone's 12.5 check ran at measured 12.676 — the closest at-or-above the 12.5 tram threshold reachable through public controls (integer +1.0 steps; LGA fits never clamp that high at 390 px). If the owner wants exact 12.5 on phones, that is a camera-hook question for B/E's measurement pass, not a UI defect.
- The desktop Footscray shot needed the disclosed drag because the fixture stops at 144.8877° while the panel-free camera keeps the point ~190 px east of the canvas centre — on production the full set covers the view; E's six-place pass should expect the same fixture behaviour in desktop panel layouts.
- The open layer control is taller than the compact panel's client height at 1280×800 (498 px of rows + head in a 714 px panel that also carries the coverage key) — the panel scrolls; the collapsed default keeps the calibrated footprint. If the owner wants the control pinned open, it needs the panel's sticky-scroll treatment — an option, not a defect.
- Console noise: the fixture's 24 tiles mean ~25-50 raw-404 lines per desktop run; Cloudflare answers SPA HTML instead, and the handler covers both. E's e2e server should serve the fixture the Cloudflare way to keep the no-console-error gate meaningful (B noted the same).

### 11. Next step for this lane

1. Push `agent/c-ui-shell` (or hand the worktree's commits to the owner) once a live credential exists; PR #69 then carries session 2.
2. After B's PR #68 **and** their session-2 branch merge into `integration/map-detail`: merge integration again, re-run this probe matrix over the full §9 layer list (road names, station/tram labels, taxi ranks, shopping pins, landmarks), re-verify the swatches (labels/taxi/shopping colours come with them), and confirm the REQUEST C-5/C-6 fixes.
3. After A's PR #70 merges: confirm the real brand-logo sprite and shopping index against my logo-tile copy (the note text in `layers.shopping.logoNote` may then drop "stand-in").
4. Hand E the DOM hooks for the §7 overlay-control gate (they are unchanged from session 1: `input[data-testid="overlay-<id>"]`, `.u-layer-row[data-overlay="<id>"][data-off]`, `data-parent-off` on the bus row) plus this session's measured expectations.

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica. Read `docs/map-detail-round/map-detail-pack/agents/AGENT-C-UI-SHELL.md` and `docs/progress/C-UI-SHELL.md` (your progress file — session 1 built the overlay layer control, credits and colour tokens; session 2 verified them over Agent B's session-1 layers on a scratch merge, fixed the park green to B's `#d5e9cb`, harmonised the credits with B's wording, and filed REQUESTs C-4/C-5/C-6 — but could NOT push: the prompt token was dead; commits `49a56d08`, `f2dec6e2` and the session-2 report/evidence commit are waiting in the worktree). Work in `worktrees/c-ui-shell` on branch `agent/c-ui-shell`; never rebase, never force-push; merge `origin/integration/map-detail` only. Step 0: verify you can push (try `git push` on a throwaway ref; if it fails, report BLOCKED at once — do not repeat the work). Then: (1) push the waiting commits so PR #69 carries session 2, and post the REQUESTs C-4/C-5/C-6 as a PR comment; (2) if B's session-2 layers have merged, merge integration, rebuild, and re-run the session-2 probe matrix (scratch scripts in /tmp are gone — rewrite from the progress file's §4: public-UI driving, fiber camera reads, fixture mount) over the full §9 layer list at exact z12.5 (Yarra council flight) and z15 (Melbourne central city flight + three +1.0 steps) at 1280×800 and 390×844; verify the swatches against every newly drawn layer and file REQUESTs for anything outside your paths; (3) if A's sprite has merged, check the logo-tile note copy; (4) update docs/progress/C-UI-SHELL.md (≤10 new evidence files, <400 KB each), commit, push, and comment on PR #69. End with the AGENT-RULES §6 session report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt.

## Session 2 addendum (2026-12-30, later) — unblocked, reconciled with the parallel session, re-verified on the pushed tree

The owner reactivated the token, so the session-2 work could be pushed — but the world had moved while the push was blocked: **PR #69 was merged** (`2896c770`), B's #68 and A's #70 merged, E's #72 merged (Session 3: `07e499b2`), the fixture was rebuilt from A's published set (real PTV line colours, `fd54664e`), and a **parallel C session** had pushed `3a4c5d9e` to my branch (pure-CSS line swatches, the registry back at its cap, and the small-park green synced to B's `#d5e9cb` with a 13-pair mirror test that reads `src/map/theme.ts` — REQUEST C-1 closed properly).

### Reconciliation (`0ad3be45`, merge of `3a4c5d9e` into my session-2 branch)

- **Park token:** the parallel session and I converged on the same value from opposite directions (they synced to `theme.detailPark`, I had measured the drawn fill) — the merge kept their comment and their mirror test; my single pin assertion dropped as redundant. No behaviour change; `tokens.test.ts` on the pushed tree is theirs.
- **Credits (kept, mine):** the parallel session did not touch the credits, so my harmonisation is still the delta: `credits.transit` = B's `MapView.tsx` wording verbatim; `credits.osm` = B's coverage list + the round's landmarks/shops; `credits.summary` follows. B's `MapView.tsx` on the integration tip still carries both the new segments **and** the stale "Streets, stations, landmarks and bays" segment — REQUEST C-6 below.
- **Evidence:** my first set was captured on the scratch merge with the old SVG swatches; all 9 frames were **re-captured on the pushed tree** into `evidence/C-UI-SHELL/s2/` (the per-folder 10-file convention, like `r2/` and `icons/`), pixel-verified again, and the old set removed.

### Re-verification on the pushed tree (`0ad3be45`, gates + browser)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 237 files, 0 errors, 0 warnings |
| `npm test` | exit 0 — **66 files, 909 passed, 2 skipped** (session-1 baseline on this round was 756; the integration path added the rest) |
| `npm run build` | exit 0 |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 |
| `node scripts/e2e/serve.mjs --port 4180 --fixture tests/fixtures/detail-tiles` + the session-2 probe (both viewports) | every session-2 finding reproduced — and two improved: |

1. **The C-5 repro is now on the integrated tree, not a scratch merge**: with `transit` unticked and `bus` stored on, `transit-bus-line` and `detail-stop-bus` stay `visible` and the 1 MB `bus-lines.geojson` is fetched (measured: 1 fetch, desktop, twice). On the phone (bus default off) zero bus bytes are fetched — the defect only bites the stored-on path. **REQUEST C-5 stands, now against the integration branch.**
2. **Console noise fell to 3 per run** (was 25–50): E's `--fixture` serve mode answers missing tiles the Cloudflare way (SPA-shaped 200), so my "zero JS/page errors, 404s only" finding is now "zero JS/page errors, 3 tile 404s from outside-fixture camera positions" — the gates' no-console-error condition is meaningful again.
3. Exact zooms re-measured: **12.500 / 15.000 desktop, 15.000 phone, 12.676 phone** (closest reachable ≥ 12.5), all through public controls; tram lines load and draw at the threshold; persistence and the 44 px row matrix unchanged; surfaces unchanged (header 1280×68; panel 344×714 at 16,76; sheet 390×620 from y=224 with 224 px of map above).

### REQUEST status after Session 3

- **C-1 (token mirror): CLOSED** — the parallel session's 13-pair mirror test in `tokens.test.ts` (added `3a4c5d9e`) reads `src/map/theme.ts` directly; legend and GL paint cannot drift.
- **C-2 (overlay mechanism): CLOSED** — the orchestrator blessed B's baked-visibility style in the §9 reword (`4d057257`); my control and B's `overlayGroups.ts` are wired as contracted.
- **C-3 (map attribution): CLOSED** — B's `MapView.tsx` credits the DTP GTFS (their #68); my panel lines now match it.
- **C-4 (B's broken build): CLOSED** — B retired the stale street-tile URL test in `5c9bb2af` ("map: retire the street-tile URL test with the streets source").
- **C-5 (bus sub-toggle semantics): STILL OPEN** — re-filed on the new PR with the integrated-tree repro (hiddenLayerIds + TransitLoader one-liners unchanged in `origin/integration/map-detail`).
- **C-6 (attribution mirror): STILL OPEN** — the stale "Streets, stations, landmarks and bays" segment is still in B's `MapView.tsx` `credits.live`; drop it and, when B's session-2 layers land, extend the detail-map coverage list to "…, landmarks and shops".

### Next step for this lane

The pushed tree still carries only B's session-1 layers; their session 2 (road names, station labels, taxi ranks, shopping pins, landmarks) has not landed. When it does: merge, re-run this probe matrix over the full §9 layer list (the shopping/taxi/landmark layer ids are already wired on both my rows and B's `overlayGroups.ts`), extend the theme-mirror table with their new constants as the parallel session's comment prescribes, and check the logo-tile note copy against A's real sprite. Then this lane is a confirm-away for Session 4 (E's full QA pass).

## Session 2, second addendum (2026-12-30, latest) — the other parallel session: the icon-defect fixes and the complementary verification pass

Two session-2 prompts ran this lane in parallel (dispatched twice). This addendum is the second one's record. It pushed **`3a4c5d9e`** — the two icon-system defects the main merge surfaced, which were the only red unit tests on the integration branch — before the first session's push unblocked; the reconciliation merge `0ad3be45` kept both halves (its credits harmonisation, my mirror test). Everything below was re-verified on the final pushed tree **`cd4edbbb`** (this addendum's commit changes only docs and one evidence file).

### Part 1 — the two icon-system failures (fixed in `3a4c5d9e`; both green since)

1. **guard.test.ts "no hand-drawn inline svg outside the brand allowlist".** `src/features/LayerSwatches.tsx`'s three line swatches (road, transit, bus) were inline SVG. Redrawn in **pure CSS** — absolutely-placed pill-ended bars for the lines, a `repeating-linear-gradient` for the footpath's dashed 2/1.5 pattern, a flex-centred white ring + dark core for the station — the same technique the coverage legend's swatches already use. This is the route that fits main's icon-system intent: ICON-SYSTEM-SPEC §5 keeps cartographic symbology out of the UI-icon system's scope, and the allowlist's comment frames it as "brand and illustrative marks" — map-symbol mirrors are neither, so they belong on the CSS side of the guard with every other legend swatch, not in the allowlist. The guard test was not touched. Computed-style verification on `cd4edbbb` (Chromium, real render): freeway casing `rgb(217,212,201)` (#d9d4c9) 4.5 px with the white centre line 2.39 px; street casing #e3e1dc 3 px / line 1.39 px; footpath `repeating-linear-gradient(90deg, #d8d6d2 0 3px, transparent 3px 5px)` at 1.39 px; rail #9a968f 2.19 px; tram line #00754a 1.8 px; station ring 6×6 white with the #1d1d1f core; bus #e87722 at `opacity: .55`; park `rgb(213,233,203)` (#d5e9cb, B's calibrated value); all 7 rows 44 px.
2. **registry.test.tsx "is small" (17 keys > the 16 cap).** Solved **without** the REQUEST to Agent E: the registry is trimmed to 16 by dropping the `busRoute` key — the Bus routes sub-row reuses `transport`, the identical `IconBus` glyph the Transport tile already ships (one key, two rows; documented in `registry.ts` and at the use site). Zero bundle or semantic change (the glyph was already aboard); the cap holds; nothing is pending from E on this. If E wants headroom for future keys, raising the cap stays E's call — no C-side REQUEST outstanding.
3. Also in `3a4c5d9e`: the small-park token synced to B's calibrated `#d5e9cb` and the **13-pair mirror test** in `tokens.test.ts` that reads `src/map/theme.ts` and asserts every shared detail/transit constant equals its CSS variable (REQUEST C-1's mechanism, closed); plus a biome-ignore for the tile-label/layer-row specificity warning the main merge introduced (the selectors can never match the same element).

### The zero-pixels finding (for the orchestrator and Agent B)

The Session-3 diagnosis "the detail tile layers draw zero pixels in the built app" **does not reproduce** on this tree with the rebuilt fixture (`fd54664e`), served the fixture-mapped way. At the detail band (three +1.0 zoom steps from the selection flight's ≈12.5 landing) the map area right of the panel measures, per contract colour: street casing #e3e1dc **31,276 px**, lane #e8e6e2 **18,079**, freeway casing #d9d4c9 **4,455**, footpath #d8d6d2 **2,076**, park tint #d5e9cb present with parks on / **0** with parks off, tram #00754a **9,663**, bus #e87722 **117** — and the same holds across all four place/viewport combos (CBD and Footscray at 1280×800 and 390×844; Footscray painted without any drag at this camera path). B's session-2 fix should therefore be verified against whatever environment exhibited the defect (the full published set versus the fixture, CI versus this sandbox), not against the fixture alone.

### C-5 pixel-level corroboration (re-filed by the first session; proven here in composited pixels)

With `transit` unticked and the stored `bus` flag on (desktop default; reachable by unticking transit after bus was on): the control shows the bus row disabled and unchecked (`data-parent-off`, stored `"bus":true` survives), the tram lines vanish (**12,016 → 0 px**) and every saturated PTV train colour → 0, but the bus routes keep drawing (**117 → 120 px**, unchanged) at the detail band. The map and the control disagree exactly as C-5 says; the one-line fixes proposed there (`hiddenLayerIds` hiding the bus group when `!transit`; `TransitLoader`'s bus branch gating on `transitOn && busOn`) remain the ask.

### Nothing hidden behind a panel (both bands, measured)

Desktop: panel 344 px wide at x16; the selected suburb's label lands at x730 (Melbourne) — clear of the panel at the locality band, as `FlyToSelection`'s padding intends. Phone: the peek sheet starts y742; the selected label sits at y254 — clear. At the detail band the selected label is not rendered at all (labels recede at high zoom), so nothing important hides there either. The expanded phone sheet covers y≈225–844 (~73 %) **while the user holds it open** — the documented disclosure state; collapsing restores the map. Unselected labels behind the panel/sheet are the normal overlay behaviour.

### Gates on `cd4edbbb` (this sandbox, 2 CPUs, post-restart)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 237 files, 0 errors, 0 warnings |
| `npm test` | 65/66 files, **908 passed, 3 skipped** — the one failed suite is `tests/fail-closed.test.ts` (E's lane) on its `beforeAll` **hook timeout only**: the hook copies the 13,537-file `public/` tree and git-commits it, needing 11–13 s against the default 10 s `hookTimeout` under this sandbox's load; it passes with `--hook-timeout 90000` (13.5 s) and passed in both C sessions' earlier full runs. No C change touches `public/`, `scripts/`, `config/` or that test — an E-lane flake under load. Suggested E fix: give the `beforeAll` an explicit timeout (its own `afterAll` already passes `120_000`) |
| `npx tsc --noEmit` | clean |
| `npm run build` | exit 0 |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 |
| `node scripts/e2e/serve.mjs --port 4175 --fixture tests/fixtures/detail-tiles` + probe | the numbers above; zero JS page errors |

### Evidence added this pass

One file (the s2/ folder is now 10, at AGENT-RULES §4's per-folder cap): `docs/progress/evidence/C-UI-SHELL/s2/s2-1280x800-cbd-locality-transit-parks-taxi-off-cd4edbbb.png` (212 KB) — the multi-group off-state frame: transit, parks and taxi unticked at the locality band, the bus row disabled with `data-parent-off`, the CSS swatches in their dimmed state, and every PTV line colour gone from the map (pixel-verified). The other frames of this pass were captured on `3a4c5d9` and superseded by the first session's re-captured set on the same code; the measured numbers above are all from `cd4edbbb`.

## Session 3 (2026-12-30) — AGENT C — DONE (§9 full-matrix recheck over B's session-2 layers; theme mirror extended; C-5/C-6 re-filed unfixed)

### 1. Status

**AGENT C — DONE** for round-plan item (4): the §9 full-matrix overlay recheck over Agent B's merged session-2 layers (PR #78: native station/tram/road-name labels, taxi ranks with `detail-taxi-label`, shopping pins with A's real sprite) at both viewports over the CBD and Footscray — layer visibility via `getStyle().layers` and pixel-level on/off for every group, plus the theme-mirror extension, the logo-note copy verification against A's real sprite, and the C-5/C-6 confirmation (both **unfixed** on the integration tip — re-filed with fresh repros). E's PR #81 and A's #87 merged into integration mid-session; the worktree merged the newer tip (below) before any capture.

### 2. Base / branch / worktree

Base: `origin/agent/c-ui-shell` @ `e8d998da` merged with `origin/integration/map-detail` @ `768bf51e` (the finalization tip: PRs #81 + #87 merged; `787caa2a`'s successor — fetched fresh per the brief). Branch `agent/c-ui-shell`, worktree `urbanica/worktrees/c-ui-shell` under this session's project dir. **Environment note:** the first clone of this session lived under `/tmp` and was **purged wholesale by the sandbox's /tmp reclaimer mid-run** (node_modules, dist and eventually the whole clone, while a probe was running against it); everything was re-cloned into the persistent project directory, the mirror commit re-applied (`2a08cf40`), and the entire browser matrix re-run on the fresh tree — every number below is from that final tree. The orphaned worktree of the earlier sandbox no longer exists (recycled with it); nothing of it was on GitHub that is not on GitHub.

### 3. Files created / modified (all inside the C row of the manifest)

Modified: `src/design/tokens.test.ts` (MIRROR +7 rows, header comment), `docs/progress/C-UI-SHELL.md` (this report).
Created: `docs/progress/evidence/C-UI-SHELL/s3/*.png` (10 files, listed in §6).
Scratch (never committed; kept in the session project dir outside the repo): the Playwright probe (`probe/probe.mjs`), its results JSON, and the analysis scripts.

### 4. Summary, measured findings and design decisions

**Probe design (public-UI-only driving, per the session-2 methodology).** The app was served with `serve.mjs --port 4173 --fixture tests/fixtures/detail-tiles` and driven by Playwright Chromium 1.66.1 (DPR 1) at 1280×800 and 390×844 through public controls only: council/key-centre list rows, zoom buttons, the layer control's real checkboxes, sheet/panel disclosures, real mouse drags and the documented `Escape` shortcut. The camera is only ever **read** (React-fiber `getZoom`/`getCenter`/`getStyle`/`project` — never set). One addition to the session-2 method: **a measured re-centring drag** after the public flights/zoom steps. The flights pad the camera for the panel/sheet while the zoom buttons anchor on `getCenter()` (the geometric centre), so after the three +1.0 steps to z15 the target sits **1,340 px off the visible centre on desktop** (measured `project()` offset before re-centring; the phone's layout barely drifts). Each re-centring is a real mouse drag computed from the read-only projection, kept inside the visible canvas (a drag crossing the panel collapses disclosures), followed by `Escape` — because **a drag's mouse-up fires MapCanvas's `onClick`, selecting the suburb under the release point** (a 260 px drag selects it; a ~40 px drag over bare map clears the selection; REQUEST C-8). This is disclosed as the session-2 "drag east" disclosure, now measured and applied at every position.

**Exact zoom paths (measured, not guessed).** Desktop: the City of Yarra council flight clamps at `LGA_FLY_MAX_ZOOM` → **12.5000**; the "Melbourne central city" key-centre flight lands **12.0000** exactly and three +1.0 zoom buttons give **15.0000** exactly (Footscray the same via its own key-centre flight). Phone: the Yarra fit lands **11.6761**, +1 step = **12.6761** (the closest reachable ≥ 12.5, reported as such); z15 and z16 land exactly as on desktop. Over Footscray no council fit clamps at 12.5: the Maribyrnong fit lands **12.4816** (desktop) / **11.7916** (phone), so the closest reachable ≥ 12.5 through public controls is **13.4816** / **12.7916** (flight + one +1.0 step) — reported as such. The camera's `maxZoom` is **16** (`MapCanvas` `maxZoom={16}`), so a z17 taxi band is unreachable; the label/taxi pixel work therefore runs at **16.0000** (the overzoom cap), disclosed below.

**§9 layer visibility (getStyle layout.visibility) — every group, both viewports, all bands.** Unticking each of streets / transit / shopping / landmarks / parks / taxi (and the bus sub-toggle) flips **all** of its in-style layers to `visibility: none` and reticking restores them, at the 12.5 band, z15 and z16, at both viewports and both places. The cross-band persistence check: with every group unticked at the 12.5 band (store written, `urbanica.overlays.v1` read back), flying up to z15 bakes `none` into every detail layer that joins the style — **26/26 on the phone** (bus default off) but **25/27 on desktop**: the two bus layers (`transit-bus-line`, `detail-stop-bus`) join **visible** because the stored `bus: true` survives while transit is off — exactly REQUEST C-5's shape, now proven through the style itself.

**Pixel-level on/off (canvas screenshots, cropped to the map area right of the panel / above the sheet; on vs off pixel diffs plus exact signature-colour counts).** At **exactly z15.0000**, recentred:

| Group | desktop CBD (px changed, on→off signature) | desktop Footscray | phone CBD | phone Footscray |
|---|---|---|---|---|
| streets | 167,967 (1,660→2) | 156,005 (1,221→4) | 60,413 (636→1) | 69,079 (507→3) |
| transit | 90,943 (34,017→49) | 32,288 (11,227→49) | 38,458 (11,860→223) | 16,020 (5,443→223) |
| bus | 16,994 (3,634→63) | 16,269 (4,952→0) | 7,003 (1,323→13) | 8,442 (2,511→0) |
| shopping | 253 (113→101*) | 869 (107→100*) | 70 (109→100*) | 850 (105→100*) |
| landmarks | 12,140 (80→0) | 4,930 (24→0) | 4,590 (14→0) | 3,642 (15→0) |
| parks | 14,309 (7,801→1) | 21,618 (16,522→0) | 1,747 (0→0†) | 9,039 (6,633→0) |
| taxi | 0 px at 15.0 (see z16) | 0 | 0 | 0 |

\* the shopping signature counts chain-sprite colours, and four real logos (Kmart, Woolworths, IGA, Costco) are **white-cored**, colliding with the white road line — the group's proof is the diff column plus the unique brand-colour counts below. † phone-CBD parks: the z15 frame's park green sits under the sheet's crop line; Footscray (6,633 px) carries the phone's park proof.

**The 12.5-band pixel proof** (only the transit GeoJSON layers are in style there — the detail tiles join at z13/z14.6 per the contract's own lazy loading, verified: 21 style layers at 12.5, all four §9 transit line layers present, nothing else): transit unticked removes the drawn lines — **47,617 px changed desktop CBD (12.5000), 18,151 desktop Footscray (13.4816), 14,687 phone CBD (12.6761), 6,665 phone Footscray (12.7916)**; tram green #00754a drew 8,978 px at exactly 12.5000 (the tram layer is full-colour at its minzoom edge — the fade comment in `DETAIL_ZOOMS` does not describe line/circle layers, which draw at full paint from minzoom; verified empirically at 12.5 and 15).

**The z16.0000 supplemental band** (disclosed: the contract §5 minzooms put taxi ranks at 15.6, road names at 15, station/tram-stop/shopping labels at 15/15.6 and bus-stop dots at 16, all above or at the z15 acceptance band, and `maxZoom` caps at 16): recentred on the "131 Queen Street" taxi rank, the matrix shows taxi on/off **8→0 px with 723 px changed (phone) and 195→172 with 546 px changed (desktop — the rank view ended ~705 px off after the re-centring loop's cap; unnamed CBD ranks in frame carry the proof)**, shopping (real logos + labels) **10,254 px changed desktop / 1,012 phone**, and the road-name/station-label layers drawing fully (streets diff 117,259 px desktop — the road names are in the streets group; landmark labels 23,239). Every group's layers also flip visibility at 16.0000.

**The theme mirror (task 2).** `tokens.test.ts`'s MIRROR table (which reads `src/map/theme.ts`) gained the seven Session-2 constants that have an existing `--u-detail-*` twin: `detailTaxi`→`--u-detail-taxi`, `detailLandmarkDot`→`--u-detail-landmark`, `detailLandmarkLabel`→`--u-detail-landmark-label`, `detailShoppingOwner`→`--u-detail-shopping-owner`, `detailShoppingOther`→`--u-detail-shopping-other`, `detailRoadNameMajor`→`--u-detail-road-name-major`, `detailRoadNameMinor`→`--u-detail-road-name-minor` — 20 pairs, 41 tests green. Five Session-2 constants have **no** `--u-*` twin (`detailTaxiOutline` #1d1d1f — the taxi swatch's border reads `--u-text`, same value, different token; `detailTaxiLabel` and `detailShoppingLabel` #3f4247; `detailTramStopLabel` #00754a; and B's earlier `transitTrainCasing` #ffffff): per the round's rule no variable was invented — REQUEST C-7.

**The logo-note copy (task 1c).** `layers.shopping.logoNote` reads "Chains are drawn with their own brand logo; independent shops with a dot." — it never carried "stand-in" wording (that is only in the `LogoTileSwatch` code comment about the legend tile), so nothing needed removing. Verified against the sprite reality: `assets/shopping-logos/` holds 13 real official marks (pixel-decoded: the Coles cell is a 67-colour mark dominated by #f50208, Woolworths a 219-colour mark — real logos, not flat squares) and the packed sprite (`public/sprites/`, 35,043 B) carries them plus `panda-mart` as the documented 2-colour neutral placeholder (#35d497 flat square) — 13 of 14 chains, exactly the README's record. Since E's PR #81 the committed fixture sprite **is** the published set (identical md5, `768bf51e`), so the fixture-mode browser run draws the real logos: at z16 over the CBD the map paints **Coles red #f50208 × 126 px and Chemist Warehouse blue #004588 × 160 px with shopping on, 0 px with shopping unticked**. The note is accurate; the single documented exception is Panda Mart's 2 stores (owner decision pending per the finalization record). No copy change made — a UI one-liner naming one chain's exception would be worse than the README's record.

**C-5 (task 3) — UNFIXED, re-filed with a fresh repro (both viewports).** `hiddenLayerIds` still checks each group's own flag only and `TransitLoader`'s bus branch still gates on `busOn` alone. Fresh-context repro (desktop and phone): store `transit: false, bus: true` written at the opening view (below every load threshold), then the public flight + three zoom steps to z15: **`bus-lines.geojson` fetched once (the 1 MB file) with transit off, both bus layers `visible`, and the bus lines still drawn — 4,320 bus-orange pixels desktop / 1,463 phone — while tram/train fetched nothing and the tram lines went from 31,437 px to 0**. The control shows the documented sub-toggle state (bus row disabled with `data-parent-off`, stored choice surviving), and the map disagrees with it exactly as filed.

**C-6 (task 3) — UNFIXED, re-filed (DOM-verified).** The map's own attribution control still renders the stale "Streets, stations, landmarks and bays: © OpenStreetMap contributors (ODbL)" segment (read from `.maplibregl-ctrl-attrib` in the browser: `hasStale: true`), and the "Detail map (roads, railway lines, tram tracks, stops, rivers, small parks)" segment still lacks "landmarks and shops" (`hasLandmarksShops: false`) — the panel side (my `credits.osm`) names both, so map and panel remain out of step.

**Console.** **Zero JS page errors across all six page contexts** (two viewports × the main run plus two fresh C-5 contexts). Three "Failed to load resource: 404" console lines per viewport — one per context, always `GET /data/central-precincts.geojson`, the contract's **optional** dataset the fixture does not carry (fail-closed by design, the documented optional-fetch path; not a JS error).

### 5. Commands run and results (final tree `2a08cf40`, 2 CPUs)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 235 files, 0 errors, **1 pre-existing warning** (`src/layers/shopping/index.ts` — unused `SUPERMARKET_CATEGORIES`, Agent B's file, outside C paths, present on the integration tip) |
| `npm test` | exit 0 — 66 files, **929 passed, 2 skipped** (session 2 recorded 908/3 on `cd4edbbb`; the integration merges — E's #81, A's #87 — account for the difference; this session's +7 mirror rows, 20 pairs total, are inside `tokens.test.ts` — 41 tests in that file) |
| `npm run build` | exit 0 — `index-CAROUqhA.js` 1,500.55 kB / 413.55 kB gzip; `MapCanvas-ZScg9CE7.js` 59.43 kB / 18.80 kB gzip |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched |
| `node scripts/e2e/serve.mjs --port 4173 --fixture tests/fixtures/detail-tiles` + the §9 probe (both viewports) | the matrix of §4; 0 JS page errors; 1 optional-dataset 404 per context |

`npm ci --ignore-scripts` was run in the fresh clone (the sandbox's /tmp purge had taken the previous install; the lockfile is untouched — `git status` clean before and after). Playwright's matching Chromium build (1260) was installed with `npx playwright install chromium` (binary only; no dependency change).

### 6. Evidence (`docs/progress/evidence/C-UI-SHELL/s3/`, Chromium DPR 1, tree `2a08cf40`, each < 400 KB)

`s3-1280x800-cbd-z125-transit-on` (279 KB, zoom 12.5000, tram+train drawing), `s3-1280x800-cbd-z15-all-off` (125 KB, every group unticked — the base map), `s3-1280x800-cbd-z15-all-on` (356 KB), `s3-1280x800-cbd-z15-shopping-off` (356 KB, pins/logos gone), `s3-1280x800-cbd-z16-taxirank-all-on` (274 KB, taxi ranks + real logos + road names at 16.0000), `s3-1280x800-footscray-z15-all-on` (300 KB), `s3-1280x800-c5-transit-off-bus-on` (303 KB, REQUEST C-5's pixel proof — tram/train gone, bus still drawn), `s3-390x844-cbd-z125-transit-on` (95 KB, 12.6761), `s3-390x844-footscray-z15-all-on` (276 KB), `s3-390x844-cbd-z16-taxirank-all-on` (219 KB). The five frames over the cap are top-anchored clips to 920×576 (72%) of the captured 920×800 map area — the full raw captures and the probe's results JSON are in the session project dir outside the repo; every pixel number in §4 was measured on the raw frames.

### 7. Sources

Interface lane — no geographic claim. The browser runs used the committed fixture (24 tiles, transit cut-outs with the published PTV route colours, 281-store shopping cut) and, since `768bf51e`, the published brand-logo sprite. Camera reads were read-only fiber access; no test hook, camera set or store write touched the app.

### 8. Commits and PR

`2a08cf40` (merge `768bf51e` + the MIRROR rows) and `dc13376c` (this report + the s3/ evidence). **PR #92** against `integration/map-detail`: https://github.com/assadigit/Urbanica/pull/92

### 9. REQUESTs

- **REQUEST C-5 (Agent B, re-filed — still open on `768bf51e`).** Same two one-liners as session 2: `if (!overlays.transit) hidden.add(...OVERLAY_LAYERS.bus)` in `hiddenLayerIds`, and `transitOn &&` before the bus condition in `TransitLoader`. Fresh repro in §4 (fetch + visibility + pixels, both viewports).
- **REQUEST C-6 (Agent B, re-filed — still open on `768bf51e`).** Drop the stale "Streets, stations, landmarks and bays" segment from `credits.live` and extend the detail-map coverage list to "…, landmarks and shops" so the map attribution matches the panel.
- **REQUEST C-7 (Agent B / orchestrator — the constants without twins).** `detailTaxiOutline`, `detailTaxiLabel`, `detailShoppingLabel`, `detailTramStopLabel` (and `transitTrainCasing`) have no `--u-detail-*` CSS variable and no DOM swatch reads them today. If the legend should mirror those paints, add e.g. `--u-detail-taxi-outline: #1d1d1f; --u-detail-taxi-label: #3f4247; --u-detail-shopping-label: #3f4247; --u-detail-tram-stop-label: #00754a;` to `tokens.css` with CONTRACT_COLOURS rows and MIRROR rows — say the word and C adds them in one change (variable + both tables together, contract §7 amended first if any value is contract-quoted). Not done unilaterally: the round's rule is that C does not invent variables for constants no swatch reads.
- **REQUEST C-8 (Agent B — the drag-release selects a suburb).** A canvas drag's mouse-up fires `MapCanvas`'s `onClick`: a 260 px drag selects the suburb under its release point (the panel switches to it), a ~40 px drag over bare map clears the selection. Any user panning by drag gets an unintended selection at the release point; E's drag-centre camera model (PR #81) drives the camera this way constantly. Proposed: guard `onClick` with the down/up distance (track `mousedown` in MapCanvas, ignore the click when the pointer moved beyond a few px — MapLibre's DOM click fires after drags).
- **REQUEST C-9 (Agent B — zoom-button anchor).** The zoom buttons call `zoomIn`/`zoomOut` (anchored on `getCenter()`, the geometric centre) while the flights pad the camera for the panel/sheet, so a public zoom path drifts the target off-centre by design: measured **1,340 px west after the three +1.0 steps** from the central-city flight on the panel layout (the phone barely drifts). The finalization plan already reserves "the `ZoomButtons` `zoomIn({around})` anchor" as a B-side follow-up if E's model requires it — the measurement above is the repro for that decision.

### 10. Risks, limitations, follow-ups

- The exact-12.5 phone band is unreachable (12.6761 is the closest ≥ 12.5 through public controls — unchanged from session 2); over Footscray no council fit clamps at 12.5, so that band runs at 13.4816 (desktop) / 12.7916 (phone) and is reported as the closest reachable.
- Taxi/label/bus-stop pixels cannot exist at exactly 15.0000 (their contract §5 minzooms sit at/above 15; `maxZoom` 16): the pixel matrix for those layers runs at 16.0000, disclosed in §4.
- The shopping group's exact-colour signature is polluted by the white-cored real logos (Kmart/Woolworths/IGA/Costco) matching the white road line; its proof is the diff counts plus the unique brand colours (Coles/Chemist Warehouse). If a future pass wants a clean per-group signature, count only non-white sprite colours (as this report's logo check does).
- The desktop z16 taxi view ended ~705 px off the re-centring target (the per-drag cap needed one more iteration); the taxi proof there rests on the unnamed CBD ranks in frame plus the phone's fully-converged frame. A rerun with a higher iteration cap would centre 131 Queen St exactly.
- The sandbox's /tmp reclaimer is a real hazard for lane work: it deleted `dist/`, `node_modules` and finally a whole clone mid-run. This session re-cloned under the persistent project directory; future C sessions should keep the worktree out of `/tmp`.
- Console "errors" from the optional `central-precincts.geojson` 404 appear once per page; if E wants a zero-console-error gate that counts resource 404s, either the fixture gains the optional file or the loader should try/catch it quietly — E's call.

### 11. Next step for this lane

1. When B lands C-5/C-6: merge integration, re-run the C-5/C-6 verification (the repro steps in §4), and close them in this file.
2. When the orchestrator rules on C-7: add the twin variables + both table rows in one change (or record the decline).
3. The lane is otherwise a confirm-away for Session 4 (E's release verification): the full §9 matrix is green on `2a08cf40` with the two re-filed B-side defects as the only findings.

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica (pack v1.3; orchestrator/CONTRACTS-DETAIL.md). Read, in order: agents/AGENT-C-UI-SHELL.md, docs/progress/C-UI-SHELL.md (sessions 1–3 and both session-2 addenda are DONE and MERGED — do not repeat them), orchestrator/AGENT-RULES.md (§6 is the session report format), CONTRACTS-DETAIL.md §7/§9 and the ownership manifest's C rows. Environment: keep the clone OUT of /tmp (the sandbox's /tmp reclaimer deleted a whole clone mid-run in session 3) — clone under the session's project directory, create worktrees/c-ui-shell on agent/c-ui-shell, merge origin/integration/map-detail (fetch first; never rebase, never force-push, never run npm install, never weaken a test; npm ci --ignore-scripts is the sanctioned install in a fresh sandbox). Session 4 work: (1) verify whether Agent B landed REQUESTs C-5 and C-6 (both re-filed on session 3's PR with fresh repros — see docs/progress/C-UI-SHELL.md session 3 §4: C-5 = bus fetch + bus layers visible with transit off and bus stored on; C-6 = the stale "Streets, stations, landmarks and bays" attribution segment and the missing "landmarks and shops" in the detail-map segment, DOM-verified) — if fixed, verify in the browser (transit unticked with bus stored on → bus pixels zero, no bus-lines.geojson request; attribution text matches the panel) and close them in the progress file; if not, re-file on your PR; (2) re-run the §9 spot matrix (streets/transit/bus/shopping/landmarks/parks/taxi visibility + pixels at z15 recentred, both viewports, CBD — the session-3 probe methodology: public-UI driving, read-only fiber camera, measured re-centring drags with Escape after, signature-colour counts plus on/off diffs) on the new integration tip; (3) check REQUESTs C-7 (theme constants without twins), C-8 (drag-release selection guard) and C-9 (zoomIn anchor) for answers and act on them; (4) run the gates (npm run lint · npm test · npm run build · GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs), update docs/progress/C-UI-SHELL.md (AGENT-RULES §6 report; evidence ≤ 10 files per subfolder, < 400 KB each, pixel-verified — s3/ is at its cap, use s4/), commit, push, open the PR against integration/map-detail and comment the session report on it. End with the AGENT-RULES §6 report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt — or, if the round has fully merged to main with no C-side work left, say "Agent C is finished".

### Session 3 finalization audit (2026-12-30, closing the session)

- **Branch/HEAD pushed and verified:** `agent/c-ui-shell` @ `033eb6db1651ed7673ff0d4bb7c7a6d6edb0a011`; `git ls-remote` returns the same SHA; `origin/agent/c-ui-shell..HEAD` empty; working tree clean; no stashes, no submodules, no detached-HEAD commits. **PR #92 open** against `integration/map-detail` (head `033eb6db1`, `mergeable_state: clean`), carrying the full §6 report and the CI results as comments; CI on the PR head was **all green** (lint/test/build/lane-check + Chromium, Firefox and WebKit Playwright).
- **Workspace:** only ignored build outputs remain (`dist/`, `node_modules/` — not deliverables). The session's scratch (the Playwright probe `probe.mjs`, its machine-readable `results.json` and the 24 raw captures beyond the 10 committed evidence files) lives in this chat's project directory `probe/`, outside the repo, per the round's scratch convention (session 1 §1, AGENT-RULES §5) — every finding and measurement is recorded in §4 above, and the methodology is documented well enough to rewrite the probe (that is how this session rebuilt session 2's).
- **Environment fact for future sessions:** the sandbox's `/tmp` reclaimer deleted an entire clone mid-run (node_modules, dist, then the whole tree); this session re-cloned into the persistent project directory — keep lane checkouts out of `/tmp`.
- **Session completion:** the assigned round-plan item (4) is complete and verified (§4–§6). **Overall program: incomplete** — per `orchestrator/FINALIZATION-DETAIL.md` §6 as of this session: merge PR #92 (this work), Agent B's C-5/C-6 fixes (re-filed here with repros) and the `zoomIn` anchor (C-9), Agent A's `pinned: true` per-store flag, the Panda Mart logo owner decision, Session 4 (release verification), Session 5 (merge PR #61 to main, deploy, live checks), the stale-PR reconciliations and the token rotations. **A next C session is required** — the ready-to-paste prompt is §11.

### Session 3 finalization addendum (2026-12-30, second audit re-run with the rotated credentials)

Preservation re-verified with the owner's new token: `agent/c-ui-shell` @ `00f60b01` matches the remote byte-for-byte, the tree is clean, nothing unpushed, and **PR #92 remains open and `mergeable: true` against the current `integration/map-detail` @ `2b8d26e9`** (CI on the final head: Chromium, Firefox, lint/test/build all green; WebKit re-running on the docs-only commit). World state moved since the first audit, all relevant to the next C session:

- **PR #95** (`agent/b-map-layers` → `integration/map-detail`, open) is B's final lane fix session: the **C-5 fix exactly as filed** (`hiddenLayerIds` hides the bus layers when either flag is off, `TransitLoader` gates the bus branch on `transitOn && busOn`, with a regression test in `style.test.ts`), plus the removal of the `SUPERMARKET_CATEGORIES` lint warning. Once it merges, the next C session runs the filed browser verification (transit unticked with bus stored on → bus pixels zero, no `bus-lines.geojson` request) and closes C-5.
- **C-6 was retired by the release merge `b70b8e0e`** (which merged main's #86 line into integration *after* this session's captures on `768bf51e`): per B's PR #95 verification the stale "Streets, stations, landmarks and bays" segment no longer renders and the live credit reads "Detail map (roads, railway lines, tram tracks, stops, rivers, small parks, landmarks and affordable shopping): © OpenStreetMap contributors (ODbL)" — wider than my proposed "landmarks and shops", same coverage intent. The next C session should still confirm it in the browser against the panel wording before closing.
- Also open against integration: PR #89 (A's `pinned: true` per-store flag — the contract §2 owner-named replacement for B's name-list stand-in). Against main: #96 (socio-economic profile), #97 (measure tools), #90 (attribution gating fix), #88 (workflow kit), and the release PR #61.
- The owner supplied the Cloudflare credentials (account, workers.dev domain, full-access token) in the session chat — recorded here for the orchestrator's Session 5 (deploy, static assets only); per AGENT-RULES §3 no lane session deploys, and no credential value is committed anywhere.

The continuation decision stands: **NEXT SESSION REQUIRED** (§11's prompt; its first item is now concretely "verify PR #95's C-5 fix once merged"). Preservation verdict stands: **PRESERVED — SAFE TO CLOSE**.

## Session 4 (2026-12-30) — AGENT C — DONE (C-6 verified and closed; C-5 re-filed unfixed; §9 spot matrix green on the new tip; C-8 confirmed live; C-9 closed)

### 1. Status

**AGENT C — DONE** for the session-4 scope: C-6 **verified fixed in the browser and closed** (one C-side alignment commit, `ca25af3a`, makes the panel's coverage list verbatim-identical to the map's live attribution); C-5 **verified unfixed on the integration tip and re-filed** (Agent B's exact fix is ready on their open PR #95, awaiting merge); the §9 spot matrix **re-run green** on the new integration tip at exactly z15.0000 (CBD, both viewports) plus the z16.0000 taxi/label band; C-8 **confirmed live** with a deliberate drag (still open, B-side); C-9 **closed** (E's ruling recorded in `docs/progress/E-QA.md` — no `zoomIn({around})` anchor needed — and the drift itself no longer occurs on this tree: measured **0 px** on both viewports, where session 3 measured 1,340 px; the release merge's `flyTo` rework removed it); C-7 **no ruling received** (still open). Gates green on the final tree; PR #92 carries this session.

### 2. Base / branch / worktree / environment (disclosed in full)

Base: `agent/c-ui-shell` @ `580392a1` merged with `origin/integration/map-detail` @ `7499a8c5` → `b898dd01` (clean; brings the round's second main integration `b70b8e0e` — search-everything, search index v2, PR #86's floating legend and metro minimum zoom — plus A's `pinned` contract commit and E's helpers-test fix), plus this session's `ca25af3a`. Worktree `urbanica/worktrees/c-ui-shell`. The clone lives in this session's project directory (not `/tmp`, per session 3's lesson).

**The sandbox could not complete `npm ci` and the session completed the tree manually, all disclosed:** the sandbox disk is 9.9 GB with ~1.35 GB writable for user content, and the project needs ~1.45 GB (node_modules ≈ 900 MB with both libc variants + npm's ~300 MB download cache + git 233 MB + checkout 181 MB + dist ≈ 120 MB). Two `npm ci --ignore-scripts` runs died on ENOSPC (a watchdog killed the second before the filesystem hit 100 %, protecting the harness's own exec ledger). The interruption left the tree **99.6 % complete** — only `@emnapi/runtime`, `@img/sharp-wasm32` and `tslib` were missing (the lockfile's other absent entries are wrong-`os`/`cpu` platform binaries a correct install skips), plus npm's final `.bin` linking, plus three half-extracted packages (`jsdom`, `@tabler/icons-react`, `@tabler/icons`). Completion: each tarball fetched with `npm pack`, **sha512-verified against `package-lock.json`**, extracted with the `package/` prefix stripped; `node_modules/.bin` recreated with npm's own algorithm (relative symlinks per package `bin` map — 47 links, every gate-critical binary verified to run: biome 2.6.12, vitest 5.1.2, tsc, vite, playwright). Space workarounds, all reverted or inert, none affecting gate outcomes: the main clone's checkout detached to an empty tree (`git commit-tree 4b825dc…`; the worktree is unaffected); dist's `data/`+`photos/` replaced with symlinks to `public/` after each build (the server's `statSync`/`createReadStream` follow them; the served bytes are identical); `@cloudflare/workerd-linux-64` (90 MB, unimported by `tsc`/`vite`/tests — `tsconfig.json` includes `src` only) transiently removed for the build and full-test runs and **restored** (integrity-verified) afterwards; the glibc system's never-loadable musl binaries (`@biomejs/cli-linux-x64-musl`, `@img/sharp-linuxmusl-*`, `@rolldown/binding-linux-x64-musl`) left out — the lockfile carries no `libc` field so npm installs both variants everywhere, and nothing on glibc resolves the musl ones. **CI on the PR remains the authoritative install-reproducibility check.**

### 3. Files created / modified (all inside the C row of the manifest)

Modified: `src/i18n/en.ts` (`credits.osm` coverage list: "landmarks and shops" → "landmarks and affordable shopping" — the map's live attribution wording verbatim), `src/features/credits.test.tsx` (+ the comment recording the C-6 close), `src/features/preview.test.tsx` (the pinned string follows the deliberate copy change), this file.
Created: `docs/progress/evidence/C-UI-SHELL/s4/*.png` (10 files, §6). The merge commit `b898dd01` itself adds no C-side content (integration only).

### 4. Summary and measured findings

**Probe methodology (session 3's, adapted).** Production build of the merged tree served with `serve.mjs --port 4199 --fixture tests/fixtures/detail-tiles`, driven by Playwright Chromium 1.66.1 (DPR 1) at 1280×800 and 390×844 through public controls only (search box, zoom buttons, layer-control checkboxes, panel/sheet disclosures, real mouse drags, Escape). The camera is read only through the contract's §6.1 hook `window.__urbanicaMap` (`getZoom`/`getCenter`/`getStyle`/`project`/`queryRenderedFeatures`) — never set. Pixel analysis: canvas-clipped screenshots decoded with the repo's `sharp`, on/off diffs plus exact signature-colour counts (theme constants), with the floating legend, header, panel and sheet rects excluded (session 3's crop discipline, extended to PR #86's new floating map key, whose swatches paint the same §7 colours as the map). One methodology change forced by the tree: session 3's re-centring drag is gone because the drift it corrected no longer exists (see C-9); the §9 view is reached through the **search path** — search "Flinders Street" → the place flight lands **exactly 16.0000** over the CBD, one −1.0 zoom step → **exactly 15.0000** (feature-rich: 74 landmark / 10 shopping / 149 bus features in view on desktop). The taxi band: search "Queen Street" → **16.0000**.

**C-6 (task 1) — FIXED by the release merge, verified, CLOSED.** The map's own attribution (`.maplibregl-ctrl-attrib`, read in both viewports) contains **no** "Streets, stations, landmarks and bays" segment, and its detail-map segment reads "Detail map (roads, railway lines, tram tracks, stops, rivers, small parks, **landmarks and affordable shopping**): © OpenStreetMap contributors (ODbL)" — wider than my filed "landmarks and shops", same coverage intent. The panel's `credits.osm` now uses the same coverage list verbatim (`ca25af3a`); the licence is spelled out on the panel ("Open Database Licence (ODbL)") where the compact map line abbreviates — the only remaining difference. Both captured in `s4-1280x800-attribution-c6-ca25af3a.png` (the expanded attribution control beside the open credits disclosure; the panel's Detail-map line legible).

**C-5 (task 1) — UNFIXED on `7499a8c5`, re-filed.** Code: `hiddenLayerIds` still checks each group's own flag only, and `TransitLoader`'s bus branch still gates on `busOn` alone. Fresh-context browser repro (both viewports): store `transit:false, bus:true` written through the public control (tick bus, untick transit — the row disables, `data-parent-off`, the stored choice survives), then the search path to exactly z15.0000: **`bus-lines.geojson` fetched (200) with transit off**, `transit-bus-line` and `detail-stop-bus` **`visibility: "visible"`** (95 rendered bus features desktop / 81 phone), and the bus routes **draw** — frame A (transit off, bus on) vs frame B (transit off, bus off, reached by re-ticking transit, unticking bus, unticking transit again) differ by **170,604 px desktop / 46,359 px phone**; the bus signature `#e87722` **489→0 / 119→0**. Agent B's PR #95 (open, unmerged at session end) carries exactly the filed one-liners plus a regression test; merging it closes C-5 — the re-file on PR #92 points there.

**§9 spot matrix (task 2, exact z15.0000, CBD, both viewports).** Every group's layers flip `visibility: none` when unticked and back when ticked (`visOffAllNone` true for all groups, both viewports); `queryRenderedFeatures` returns **0 features for every group's layers when off**, and >0 when on. Pixel on/off diffs and signatures (on→off; the raw full-canvas analysis with chrome rects excluded):

| Group | desktop diff / sig | phone diff / sig |
|---|---|---|
| streets | 150,916 / casing 129,684→169,876† | 17,138 / 57,086→66,724† |
| transit | 123,898 / tram green 13,882→33 | 14,067 / 4,783→13 |
| bus | 89,916 / 488→0 | 3,730 / 356→0 |
| shopping | 84,469 / 3→0 (logos white-cored) | 1,781 / 305→244‡ |
| landmarks | 95,329 / 111→2 | 16,668 / 12→3 |
| parks | 99,960 / 12,056→44 | 18,950 / 3,267→0 |

† unticking streets/parks removes light fills, so the *remaining* exact-match count rises (the map's base land/water re-appears where casings and park fill were); the group's proof is the diff + the on-frame count. ‡ the phone shopping floor (≈170 px of `#7a3ea1`) is the search-result pin overlay, constant across both frames; the group's proof is the diff plus features 1→0.

**z16.0000 taxi/label band (search "Queen Street").** Taxi ranks draw and flip: features **4→0 (desktop) / 2→0 (phone)**, `detail-taxi`/`detail-taxi-label` visibility none when unticked, on/off diff **52,782 px desktop / 35,082 px phone** (the label text dominates); the taxi signature `#f2b705` **4→1 px desktop** and **0→0 on phone** (the 2 rank dots anti-alias below the ±3 exact-match threshold on the small screen — the feature counts and the diff carry that row's proof). At z16 the bus-stop dots also draw (bus signature 2,821 px in the desktop frame).

**C-8 (task 3) — CONFIRMED LIVE, still open.** A deliberate 260 px pan-drag (mouse down at the canvas centre, +260 px east, release — the standard user pan) ended with the panel showing suburb **"Melbourne"** selected: the drag's mouse-up fires `MapCanvas`'s `onClick`, exactly as filed. It also bit this session's own first probe run: a skipped ~0 px "drag" acted as a plain click, selected "West Melbourne" and `FlyToSelection` moved the camera (disclosed; the final probe skips sub-8 px re-centring drags and runs the C-8 check after all captures). B-side fix still wanted: guard `onClick` with the down/up distance.

**C-9 (task 3) — CLOSED.** E's ruling (`docs/progress/E-QA.md`: "E's camera fix needs no `zoomIn({around})` anchor; the record's anchor item is closed as unnecessary") plus this tree's own measurement: after the key-centre flight (exactly 12.0000) and three +1.0 steps (exactly 15.0000), the flight target sits **[0, 0] px** from the visible centre on both viewports — the release merge's `flyTo` rework eliminated session 3's 1,340 px drift. The re-centring drag is no longer needed on this tree.

**C-7 (task 3) — no ruling received** (B's session-4 record: "REQUESTs: None"). Still open exactly as filed: `detailTaxiOutline`, `detailTaxiLabel`, `detailShoppingLabel`, `detailTramStopLabel`, `transitTrainCasing` have no `--u-detail-*` twin; say the word and C adds variables + both table rows in one change.

**Console.** Zero JS page errors across all contexts. One resource-404 console error per context: `GET /data/central-precincts.geojson` — the contract's optional dataset the fixture does not carry (fail-closed by design; unchanged from session 3).

### 5. Commands run and results (final tree `ca25af3a`)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 245 files, **3 warnings, 0 errors**, all pre-existing on the integration tip and outside C paths: `src/layers/shopping/index.ts` unused `SUPERMARKET_CATEGORIES` (B's; their fix rides PR #95) and two unused imports in `tests/e2e/helpers.ts` (E's, from the release merge) |
| `npm test` | exit 0 — **69 files, 977 passed, 2 skipped** (session 3: 66/929 on the pre-merge tip; the main merge's search/credits tests account for the growth; `tokens.test.ts`'s 20-pair mirror green on the merged `theme.ts` — only `trainLine` changed `#1f3a5f`→`#5b7186`, not a mirrored constant) |
| `npm run build` | exit 0 — `tsc --noEmit` clean, `vite build` ✓ (the build that served the probe, on the same tree) |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched |
| `node scripts/e2e/serve.mjs --port 4199 --fixture tests/fixtures/detail-tiles` + the probe (both viewports + 2 fresh C-5 contexts) | the numbers of §4; 0 JS page errors |

### 6. Evidence (`docs/progress/evidence/C-UI-SHELL/s4/`, Chromium DPR 1, tree `ca25af3a`, each < 400 KB, each pixel-verified on the committed file)

`s4-1280x800-cbd-z15-all-on-ca25af3a.png` (320 KB; casing 110,356 / tram 10,584 / bus 471 / park 6,053), `s4-1280x800-cbd-z15-transit-off-ca25af3a.png` (295 KB; tram **0**, bus 479 — C-5's shape visible in one frame), `s4-1280x800-cbd-z15-bus-off-ca25af3a.png` (364 KB; bus **0**, tram 13,287), `s4-1280x800-c5-transit-off-bus-on-ca25af3a.png` (268 KB; tram **0**, bus 476 — the C-5 repro), `s4-1280x800-cbd-z16-taxi-on-ca25af3a.png` (246 KB; bus stops 2,821, taxi 3), `s4-1280x800-attribution-c6-ca25af3a.png` (311 KB; the expanded map attribution beside the panel's matching credits disclosure), `s4-390x844-cbd-z15-all-on-ca25af3a.png` (133 KB), `s4-390x844-cbd-z15-bus-off-ca25af3a.png` (127 KB; bus **0**), `s4-390x844-c5-transit-off-bus-on-ca25af3a.png` (118 KB; tram **0**, bus 119), `s4-390x844-cbd-z16-taxi-on-ca25af3a.png` (108 KB). The five oversize desktop captures are **top-anchored 72 % crops (1280×576)** of the raw 1280×800 frames — the raw captures and the probe's machine-readable `results.json` (including the excluded chrome rects) are preserved in the session project dir outside the repo, as in session 3; every §4 pixel number was measured on the raw full-canvas frames. Two disclosed count caveats: the committed crops include the floating legend's upper rows (its full-opacity swatches contribute ≈30–100 px of a signature colour where in frame; the §4 numbers exclude the legend), and the phone matrix's on-frame counts include a small legend-swatch contribution (its exclusion rect was measured while the legend was still collapsed — the off-frames are unaffected because the off-state swatches are dimmed to 40 % and no longer exact-match).

### 7. Sources

Interface lane — no geographic claim. The browser runs used the committed fixture (24 tiles, PTV-line transit cut-outs, 281-store shopping cut, the published brand-logo sprite) plus the real `public/data` search index (not fixture-mapped). Camera reads were read-only access through the contract's §6.1 hook.

### 8. Commits and pull request

`b898dd01` (merge `origin/integration/map-detail` `7499a8c5`), `ca25af3a` (the C-6 alignment + tests), plus this report's commit. **PR #92** against `integration/map-detail` carries sessions 3 and 4: https://github.com/assadigit/Urbanica/pull/92 (the session report is commented there).

### 9. REQUESTs

- **REQUEST C-5 (Agent B, re-filed — the round's last blocking map defect).** Unfixed on `7499a8c5` (repro in §4, both viewports). **PR #95 already carries the exact filed fix** (`hiddenLayerIds` hides the bus group when either flag is off; `TransitLoader` gates the bus branch on `transitOn && busOn`; regression test; B's own 20-check probe passed) — **merge it and C-5 closes**; the next C session then runs the filed browser verification (bus pixels zero, no `bus-lines.geojson` request with transit off and bus stored on).
- **REQUEST C-8 (Agent B, re-filed — confirmed live, §4).** The drag-release selection guard: a 260 px pan-drag's release selects the suburb under it ("Melbourne", measured). Proposed: guard `MapCanvas`'s `onClick` with the down/up distance (ignore the click when the pointer moved beyond a few px).
- **REQUEST C-7 (orchestrator / B — awaiting the ruling, unchanged).** The five constants without `--u-detail-*` twins; one change adds variables + both table rows.

### 10. Risks and follow-ups

- **The environment:** this sandbox cannot complete `npm ci` for this dependency tree (§2's arithmetic) — the hand-completed tree is lockfile-verified but the **PR's CI run is the authoritative install check**. Future C sessions in this class of sandbox should expect the same: free every owned byte first (the main checkout detach), keep dist symlink-deduplicated, and budget ~90 MB transient for `tests/fail-closed.test.ts`'s `public/` copy.
- The phone's exact-12.5 band remains unreachable (12.6761 closest ≥ 12.5) — unchanged; the §9 matrix now runs at exactly z15/z16 over the CBD via the search path, which is the better-defined view anyway.
- The phone z16 taxi row's proof rests on feature counts + the diff (the 2 rank dots anti-alias below the exact-colour threshold); a future pass wanting a clean phone taxi signature can widen the tolerance for tiny dots.
- PR #61 (integration → main) is `dirty`; the next orchestrator merge wave (B's #95, A's #89) should precede Session 4's release verification.

### 11. Next step for this lane

1. When B's PR #95 merges: re-run the C-5 browser verification and close it (the repro steps are §4, fresh contexts).
2. When the orchestrator rules on C-7: add the twin variables + both table rows in one change (or record the decline).
3. Otherwise this lane is a confirm-away for the round's Session 4 (E's release verification) and Session 5 (merge PR #61, deploy, live checks — the owner's Cloudflare credentials are recorded in the session-3 addendum).

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica (pack v1.3; orchestrator/CONTRACTS-DETAIL.md). Read, in order: agents/AGENT-C-UI-SHELL.md, docs/progress/C-UI-SHELL.md (sessions 1–4 are DONE — do not repeat them), orchestrator/AGENT-RULES.md (§6 is the session report format), CONTRACTS-DETAIL.md §7/§9 and the ownership manifest's C rows. Environment: keep the clone OUT of /tmp (the /tmp reclaimer deleted a clone in session 3); this class of sandbox also cannot finish `npm ci` (session 4 §2 records the arithmetic and the integrity-verified completion procedure) — budget the disk before installing. Create worktrees/c-ui-shell on agent/c-ui-shell, merge origin/integration/map-detail (fetch first; never rebase, never force-push, never weaken a test). Session 5 work: (1) if Agent B's PR #95 has merged, re-run the C-5 browser verification (transit unticked with bus stored on → bus pixels zero, no bus-lines.geojson request) and close C-5 in the progress file; if not merged, re-file; (2) re-check C-8 (drag-release guard) for B's fix and act; (3) check for the orchestrator's C-7 ruling and act; (4) if the round has fully merged to main with no C-side work left, say "Agent C is finished"; otherwise run the gates (npm run lint · npm test · npm run build · GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs), update docs/progress/C-UI-SHELL.md (AGENT-RULES §6 report; evidence ≤ 10 files per subfolder, < 400 KB each, pixel-verified — s4/ is at its cap, use s5/), commit, push (PR #92 or its successor) and comment the session report there. End with the AGENT-RULES §6 report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt — or say "Agent C is finished".

### Session 4 finalization audit (2026-12-30, closing the session) — appended by session 5 from the PR #102 comment (id 8210141708) verbatim; the sandbox's exec gateway died after the push, before it could be written here

**Session identity.** Agent C (interface), Round 3 "map detail", pack v1.3, session 4. Branch `agent/c-ui-shell`; base `integration/map-detail` (now @ `5f856a51`, PR #61 open). Worktree `urbanica/worktrees/c-ui-shell` in this session's sandbox; the clone lived in the session project directory (not `/tmp`). No other agents worked in this sandbox (other lanes run in their own).

**Preservation evidence (verified against the remote, not the push output alone).**
- Remote branch `agent/c-ui-shell` → `b3f4766ad977a29b2216f049370bea6322fecb74` (`git ls-remote` before the sandbox's exec gateway dropped; re-confirmed via the GitHub API afterwards). Local HEAD matched at push time; the push was a clean fast-forward `580392a1..b3f4766a`, no divergence.
- The 3 session-4 commits are all reachable from the remote branch: `b898dd01` (merge `7499a8c5`), `ca25af3a` (C-6 alignment), `b3f4766a` (report + evidence). API-verified: the 10 `s4/` evidence PNGs are on the remote with correct sizes (each < 400 KB).
- Working tree was clean before the push; no stashes; no submodules. The main clone's checkout sits detached at an empty-tree scratch commit (disk recovery; contains no work; restore with `git checkout main`).
- **PR numbering correction, recorded here:** PR #92 merged at 03:30 UTC with session 3's head `580392a1`, before this session's push. This PR (#102) carries the session-4 commits; the session-4 report comment remains on #92 (id 8209653281) and its content is this PR's body.

**World state at close (API-verified).** The owner's merge wave at 03:22–03:30 UTC landed PR #95 (B's **C-5 fix** — the round's last blocking map defect), PR #89 (A's `pinned` flag) and PR #92 (this lane's session 3) into `integration/map-detail`; the release PR #61 is open with tip `5f856a51`. CI on session 3's merged head: all green (lint/test/build/lane-check + Chromium/Firefox/WebKit). CI on `b3f4766a` runs via this PR — its green run is the authoritative install check (this sandbox could not complete `npm ci`; the completion procedure is disclosed in the progress report §2).

**Requirements status (Round 3, C lane).**
- Session-4 scope: **COMPLETE** — C-6 verified and closed (this PR), C-5 verified unfixed on `7499a8c5` and re-filed with a fresh repro (B's fix has since merged), the §9 spot matrix green at exact z15/z16 both viewports, C-8 confirmed live, C-9 closed, C-7 ruling still pending, gates green, evidence committed.
- Overall program: **INCOMPLETE** — remaining: verify B's merged C-5 fix in the browser and close it; the C-7 ruling; C-8's B-side fix; A's REQUEST follow-ups (the fixture refresh + B's `pinned` switch, `DATA.stations` drop); E's release-verification session; the orchestrator's Session 5 (merge PR #61, deploy, live checks); the Panda Mart owner decision; token rotations.

**Unpreserved work.** None of the session's deliverables. Scratch by convention, outside the repo: the raw probe captures, `results.json` and the probe scripts in the chat's project dir `probe/` (every measured number and the methodology are recorded in the committed session-4 report; the raw frames are not deliverables). **One deferred item:** this finalization audit could not be appended to `docs/progress/C-UI-SHELL.md` itself — the sandbox's exec gateway died after the push, and the file (134 KB) exceeds what the API connector can round-trip without a local clone. The next session's first housekeeping item is to append this comment's content to the progress file as the "Session 4 finalization audit".

**Continuation decision.** **NEXT SESSION REQUIRED.** The next session starts from `agent/c-ui-shell` @ `b3f4766a` (this PR, once merged into `integration/map-detail`), and its concrete work: (1) verify B's merged C-5 fix in the browser (transit unticked with bus stored on → bus pixels zero, no `bus-lines.geojson` request) and close C-5 in the progress file; (2) append this finalization audit to the progress file; (3) check C-8 for B's fix and the C-7 ruling; (4) the round's Sessions 4–5 (E's release verification, the orchestrator's merge/deploy) follow.

**Preservation verdict: PRESERVED — SAFE TO CLOSE.** Every durable artifact of this session is committed and pushed; the only unmerged work is this PR, itself preserved and open.

## Session 5 (2026-12-30) — AGENT C — DONE (C-5 verified in the browser and closed; the session-4 audit appended; C-8 confirmed live and re-filed; C-7 still without a ruling; gates green)

### 1. Status

**AGENT C — DONE** for the session-5 scope: B's merged C-5 fix **verified in the browser on both viewports and closed** (transit unticked with bus stored on → no `bus-lines.geojson` request, no bus layers in the style, zero rendered bus features, zero bus pixels; the stored-on flag paints nothing — frame A vs frame C pixel-identical); the **session-4 finalization audit appended to this file verbatim** (from the PR #102 comment, id 8210141708); **C-8 re-checked — unfixed and re-filed** (the drag-release still selects a suburb: "Melbourne" on both viewports, fresh screenshots); **C-7 — no ruling received** (checked B's and E's progress files, `orchestrator/FINALIZATION-DETAIL.md` and PR #102's comments — no mention anywhere); gates green with the numbers of §5. No source file changed — this session is verification and records only; PR #102 carries it.

### 2. Base / branch / worktree / environment (disclosed in full)

Base: `agent/c-ui-shell` @ `b3f4766a` merged with `origin/integration/map-detail` @ `1091b024` → `536d9777` (clean). The integration tip had advanced past the brief's `5f856a51`: E's PR #98 and A's PR #99 (Session 6) merged after the brief was written; the merge brings them too — B's C-5 fix (`f93392c0`, PR #95) and A's `pinned` flag (`e1339759`, PR #89) are inside. Worktree: the clone lives in this session's project directory (not `/tmp`); the branch is checked out in the main checkout (this sandbox mounts `/home/z/my-project` as an alias path of the same filesystem, which blocks the pack's `worktrees/c-ui-shell` registration — no second checkout was created, saving ~180 MB).

**The sandbox cannot finish `npm ci` (session 4 §2's arithmetic reproduced), and this session went further than the recorded procedure — a full-tree integrity verification.** The disk is shared with other sessions and the harness itself: a concurrent harness restore took it to 100 % mid-install (killed the first `npm ci`), and the interrupted tree was left with the same three packages missing as session 4 (`@emnapi/runtime`, `@img/sharp-wasm32`, `tslib`) **plus five half-extracted packages that `package.json` presence alone cannot see** (`@tabler/icons-react` had lost its `.d.ts` files — the build died TS7016). Completion: the three missing tarballs `npm pack`ed and sha512-verified against the lockfile (session 4's procedure); then a **sweep over every one of the 449 platform-matching lockfile entries** — each tarball re-downloaded, sha512-verified, extracted, and file-diffed (`diff -r`) against the installed tree: 434 verified intact on the first pass, 5 replaced (`@base-ui/react`, `@tabler/icons`, `@tabler/icons-react`, `jsdom`, `maplibre-gl`), then a second pass with the fixes (missing-integrity tolerance, cross-device `cp`, nested-`node_modules` preservation) verified 446 more and repaired the last 3 — `jsdom`'s nested `undici` and `maplibre-gl`'s nested `pbf` (destroyed by the first pass's wholesale replaces, reinstalled) and `pngjs` (its tarball's directory modes defeat GNU tar mid-extract; extracted with Python's `tarfile` data filter and verified). **Net: all 449 installed packages verified intact against their lockfile tarballs at file level** — a stronger local tree than session 4's, though CI on the PR remains the authoritative install-reproducibility check. Disk workarounds: the puppeteer cache (627 MB, unused here) removed; `node_modules/.bin` recreated (47 links); dist's `data/`+`photos/` symlink-deduplicated after each build (session 4's procedure, served bytes identical); the Playwright Chromium build 1260 installed for the probe. The sweep scripts live in the session scratch dir, outside the repo.

### 3. Files created / modified (all inside the C row of the manifest)

Modified: `docs/progress/C-UI-SHELL.md` (the appended session-4 finalization audit + this report).
Created: `docs/progress/evidence/C-UI-SHELL/s5/*.png` (6 files, §6).
No source, test or config file changed — nothing in C's paths needed a fix; B's C-5 fix is complete as filed.

### 4. Summary, measured findings and decisions

**C-5 — VERIFIED FIXED AND CLOSED** (B's PR #95, merged `f93392c0`; both code sites exactly as filed: `hiddenLayerIds` hides the bus group when either flag is off — `id === "bus" ? overlays.bus && overlays.transit : overlays[id]` — and `TransitLoader`'s bus branch gates on `transitOn && busOn`). Probe (session-4 methodology: public-UI driving only — legend checkboxes, search box, zoom buttons; the camera read-only through the contract §6.1 hook `window.__urbanicaMap`; Chromium 1.66.1, DPR 1, served with `serve.mjs --port 4199 --fixture tests/fixtures/detail-tiles`):

- **The state, reached through the public control** (tick bus, untick transit): `localStorage` reads `{transit:false, bus:true}` on both viewports; the bus row is disabled, unchecked, `data-parent-off` — the stored choice survives exactly as the control documents.
- **The zoom path**: search "Flinders Street" → the place flight lands **exactly 16.0000** → one −1.0 zoom button → **exactly 15.0000** (both viewports, `getZoom()`).
- **No bus bytes**: **0 `bus-lines.geojson` requests** with transit off (also 0 tram, 0 train — the lazy gating holds for every network). The diagnostic run additionally traced the whole flight with a page-installed fetch wrapper: zero bus fetches at any zoom.
- **No bus layers drawn**: `transit-bus-line` **ABSENT from the style** (the file never loaded), `detail-stop-bus` `visibility: none`; `queryRenderedFeatures` on both bus layers → **0 features** (tram → 0 too).
- **Zero bus pixels, and the stored-on flag paints nothing**: frame A (transit off, bus stored on) counts **0 bus and 0 tram signature pixels** on both viewports; frame C (transit off, bus stored off) is **pixel-identical to A — 0 changed pixels**, and the two desktop frames are byte-identical files (590,814 B each). Whether the bus flag is stored on or off, an unticked transit group paints exactly the same map.
- **Positive control (frame B)**: re-tick transit with the camera at exactly 15.0000 (bus still on) → the file fetches **once**, the layers join, and **122 (desktop) / 89 (phone) rendered bus features** appear; the A-vs-B pixel diff is **104,594 px (desktop) / 37,448 px (phone)**, tram green #00754a **16,723 / 7,163 px**. Note for the record: `transit-bus-line` paints at `line-opacity: 0.55`, so exact `#e87722` is unreachable for the line — the bus proof is the rendered features plus the diffs (the ±2 tolerance still caught 1,069 near-orange pixels in the desktop B frame). **C-5 is closed.**
- Console: **0 page errors** on every run; one resource-404 per context (`/data/central-precincts.geojson`, the contract's optional dataset the fixture does not carry — fail-closed by design, unchanged since session 3).

**C-8 — re-checked, UNFIXED, re-filed (§9).** The code still has no guard: `src/map/MapCanvas.tsx`'s `onClick` (line 157) fires on every release. Measured live on both viewports at the z16 CBD view (fresh contexts; the search popup is dismissed with `Escape` first — it stays open after a place pick by design, "keep the query and the list open for the next match", and overlays the phone's mid-screen): a real **260 px (desktop) / 150 px (phone) pan-drag** from the canvas centre ends with the panel/sheet showing suburb **"Melbourne"** selected on both. The first phone attempt (at the opening view, no popup) released over bare map between outer-west localities and selected nothing — a probe-aim fact, not an app behaviour; the desktop opening-view drag selected "Point Cook" in the same run. Screenshots of both CBD-view selections in §6.

**C-7 — no ruling received.** No mention of C-7 anywhere in B's or E's progress files, `orchestrator/FINALIZATION-DETAIL.md`, or PR #102's comments since the REQUEST was filed (session 3 §9, re-stated session 4 §9). The five constants (`detailTaxiOutline`, `detailTaxiLabel`, `detailShoppingLabel`, `detailTramStopLabel`, `transitTrainCasing`) still have no `--u-detail-*` twin. The REQUEST stands unchanged: say the word and C adds variables + both table rows in one change (contract §7 amended first if any value is contract-quoted). Not done unilaterally — the round's rule is that C does not invent variables for constants no swatch reads.

**World state at session close.** The release PR **#61 (`integration/map-detail` → `main`) is open, `mergeable_state: dirty`** — the round has not fully merged to main, and C-side work remains open (C-8's B-side fix, C-7's ruling), so this lane is not finished. Also open against main: #96, #97, #90, #88. Remaining beyond the C lane: E's release verification (the round's Session 4), the orchestrator's merge/deploy (Session 5 — the Cloudflare credentials are recorded in the session-3 addendum), the Panda Mart owner decision, the stale-PR reconciliations and the token rotations.

### 5. Commands run and results (final tree `536d9777`, 2 CPUs)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 243 files, **0 errors, 0 warnings** (session 4 carried 3 pre-existing warnings; B's #95 retired the `SUPERMARKET_CATEGORIES` one and the release merge's helpers trim the two `tests/e2e` ones) |
| `npm test` | exit 0 — **69 files, 967 passed, 2 skipped** (969 total; session 4 recorded 977/2 on its pre-#95/#98/#99 tip — the merges account for the difference; every file green, including `tests/fail-closed.test.ts` whose hook needed no timeout extension this run) |
| `npm run build` | exit 0 — `tsc --noEmit` clean (after the `@tabler/icons-react` repair), `vite build` ✓: `index-CD8ab7jp.js` 1,515.99 kB / 418.86 kB gzip; `MapCanvas-ddWZzfSk.js` 63.42 kB / 20.22 kB gzip |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched (run again after the commit: same) |
| `node scripts/e2e/serve.mjs --port 4199 --fixture tests/fixtures/detail-tiles` + the s5 probe (both viewports + 2 fresh C-8 contexts + 2 diagnostic contexts) | the numbers of §4; 0 JS page errors |

### 6. Evidence (`docs/progress/evidence/C-UI-SHELL/s5/`, Chromium DPR 1, tree `536d9777`, each < 400 KB, each pixel-verified on the committed file)

`s5-1280x800-c5-transit-off-bus-on-536d977.png` (273 KB; the C-5 frame — bus 0, tram 0), `s5-1280x800-c5-transit-on-bus-on-536d977.png` (389 KB; the positive control — tram 12,584 px, near-orange 1,057), `s5-1280x800-c8-after-drag-536d977.png` (344 KB; the panel showing "Melbourne" after the pure 260 px pan-drag), `s5-390x844-c5-transit-off-bus-on-536d977.png` (206 KB; bus 0, tram 0), `s5-390x844-c5-transit-on-bus-on-536d977.png` (253 KB; tram 7,163 px), `s5-390x844-c8-after-drag-536d977.png` (200 KB; the sheet showing "Melbourne" after the 150 px drag). The three desktop files are **top-anchored 72 % crops (1280×576)** of the raw 1280×800 canvas captures (session 3/4's convention — the raw frames exceeded the 400 KB cap); every §4 pixel number was measured on the raw full-canvas frames, and the committed crops were re-verified independently (the counts above are the crops' own). The bus-off frame C is not committed — it is byte-identical to frame A on desktop (590,814 B both) and pixel-identical on the phone (0 changed px), which is itself the finding; the raw frames and the probe's machine-readable `results.json` are preserved in the session scratch dir outside the repo.

### 7. Sources

Interface lane — no geographic claim. The browser runs used the committed fixture (24 tiles, PTV-line transit cut-outs, 281-store shopping cut, the published brand-logo sprite) and the real `public/data` search index (not fixture-mapped), exactly as session 4. Camera reads were read-only access through the contract's §6.1 hook; no test hook, camera set or store write outside the public UI.

### 8. Commits and pull request

`536d9777` (merge `origin/integration/map-detail` `1091b024`), plus this report's commit (the audit append + evidence + report). **PR #102** carries the session-4 work and this session: https://github.com/assadigit/Urbanica/pull/102 (the session report is commented there; CI on the PR head is the authoritative install check for the hand-completed sandbox tree, §2).

### 9. REQUESTs

- **REQUEST C-8 (Agent B, re-filed — the lane's last open map defect).** Unfixed on `1091b024` (code: `src/map/MapCanvas.tsx:157`, no down/up distance guard; live: a 260/150 px pan-drag's release selects "Melbourne" on both viewports, fresh screenshots in §6). Proposed unchanged: track `mousedown` in `MapCanvas` and ignore `onClick` when the pointer moved beyond a few px (MapLibre's DOM click fires after drags). Any user panning by drag gets an unintended selection at the release point.
- **REQUEST C-7 (orchestrator / B — awaiting the ruling, unchanged).** The five constants without `--u-detail-*` twins; one change adds variables + both table rows (`tokens.css` CONTRACT_COLOURS + `tokens.test.ts` MIRROR). No swatch reads them today, so C has not invented the variables unilaterally.
- *(C-5 is closed — nothing further. C-6 was closed in session 4. C-9 was closed in session 4.)*

### 10. Risks and follow-ups

- The full-tree integrity sweep took ~25 minutes of registry downloads; if a future sandbox hits the same ENOSPC, the sweep scripts are in the session scratch dir (`scratch/verify-tree2.mjs`, `repair-last3.sh`) and the v1 lesson is recorded: **never wholesale-replace a package that has a nested `node_modules`** (preserve it aside) — the first pass destroyed `jsdom`'s `undici` and `maplibre-gl`'s `pbf` before the fix.
- The phone's exact-12.5 band remains unreachable (12.6761 closest ≥ 12.5) — unchanged; this session's C-5 verification ran at exactly 15.0000 via the search path, which is the better-defined view anyway.
- The search popup staying open after a place pick (by design, "the next match") overlays the phone's mid-screen; it is dismissible with `Escape`. Not a defect — noted for any future probe or e2e that drives the phone after a place pick.
- The bus line's 55 % opacity means any future pixel gate for the bus group must use diffs/features (as this report does), not exact-colour signatures of the line.
- PR #61 is `dirty`; the orchestrator's merge wave (B's C-8 fix, E's release verification) should precede it.

### 11. Next step for this lane

1. When B lands the C-8 guard: merge integration, re-run this session's C-8 check (the steps of §4 — fresh context, CBD z16 via the search path, Escape, the 260/150 px drag, expect **no** selection change) and close C-8 in this file.
2. When the orchestrator rules on C-7: add the twin variables + both table rows in one change (or record the decline).
3. If the round fully merges to main with no C-side work left, the next session says "Agent C is finished"; otherwise it runs the gates and comments on the PR.

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica (pack v1.3; orchestrator/CONTRACTS-DETAIL.md). Read, in order: agents/AGENT-C-UI-SHELL.md, docs/progress/C-UI-SHELL.md (sessions 1–5 are DONE — do not repeat them; session 5 closed C-5, appended the session-4 audit, and re-filed C-8), orchestrator/AGENT-RULES.md (§6 is the session report format), CONTRACTS-DETAIL.md §7/§9 and the ownership manifest's C rows. Environment: keep the clone OUT of /tmp; this class of sandbox cannot finish `npm ci` (session 4 §2 records the arithmetic; session 5 §2 records the full-tree integrity-verification procedure — budget the disk, and never wholesale-replace a package with a nested node_modules). Merge origin/integration/map-detail (fetch first; never rebase, never force-push, never weaken a test). Session 6 work: (1) re-check C-8 (the drag-release guard, REQUEST in session 5 §9) for B's fix — if fixed, re-run the session-5 C-8 check (fresh contexts, CBD z16 via the search path "Flinders Street", Escape to dismiss the search popup, a 260 px desktop / 150 px phone pan-drag, expect NO selection) and close it in the progress file; if not, re-file; (2) check for the orchestrator's C-7 ruling (the five constants without --u-detail-* twins) and act — variables + both table rows in one change if approved, or record the decline; (3) if the round has fully merged to main with no C-side work left, say "Agent C is finished"; otherwise run the gates (npm run lint · npm test · npm run build · GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs), update docs/progress/C-UI-SHELL.md (AGENT-RULES §6 report; evidence ≤ 10 files per subfolder, < 400 KB each, pixel-verified — s5/ has 6, s6/ is free), commit, push (PR #102 or its successor) and comment the session report there. End with the AGENT-RULES §6 report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt — or say "Agent C is finished".

### Session 5 addendum (2026-12-30, later) — the integration tip advanced mid-session; re-merged, conflict resolved, everything re-verified on the final tree `7ff4b830`

While this session's report was being pushed, the orchestrator's release wave landed on `integration/map-detail`: `1091b024` → `ac8452f8` (26 commits — the second `main` merges of PRs #90 and #100 bringing the WebKit attribution fix and the socio-economic round, the orchestrator's QA sign-off `77aeed44`, and E's e2e helpers/samplers restore `ac8452f8`). PR #102 went `mergeable_state: dirty` — a genuine conflict, in **`src/features/credits.test.tsx` (C's row)**: my session-4 C-6 verbatim pin ("landmarks and affordable shopping") against main's older "landmarks and shops" pin plus main's new SEIFA assertions. **Resolution: the C-6 wording kept verbatim, main's SEIFA assertions taken** (`list[8]` `credits.seifa`, ABS); `preview.test.tsx` and `en.ts` auto-merged keeping the C-6 wording (verified: no "landmarks and shops" remains anywhere in `src/`), and the map's live attribution on the new tip is byte-identical — **C-6 still holds**. The integration-side `MapCanvas.tsx` change is main's measure-tool pointer guard (`if (activeTool) return` in `onClick`/`onMouseMove`), **not** the C-8 drag guard — C-8 re-confirmed live below.

**Re-verified on the final tree `7ff4b830`:**

- **The probe (same methodology, fresh contexts): ALL CHECKS PASS with the same numbers** — 0 `bus-lines.geojson` requests with transit off (0 tram/train too), `transit-bus-line` ABSENT / `detail-stop-bus` `none`, **0 bus features**, frame A bus 0 / tram 0 px, **frame A vs frame C pixel-identical (0 changed px; byte-identical files — 596,773 B desktop, 215,844 B phone)**, positive control **122 (desktop) / 89 (phone) bus features** with A-vs-B diffs **104,589 / 37,452 px** and tram green 16,723 / 7,012 px; 0 page errors, the one known optional-404 per context. **C-8: the 260/150 px pan-drag still selects "Melbourne" on both viewports.**
- **The `s5/` evidence set replaced with the `7ff4b83` captures** (same six files, same names otherwise, each < 400 KB — largest 394 KB; the committed desktop crops re-verified: A crop bus 0/tram 0, B crop tram 12,584, C-8 crop tram 12,812).
- **Gates on `7ff4b830`:** `npm run lint` exit 0 — **269 files, 0 errors, 0 warnings** (the merge brought main's measure/SEIFA/test files) · `npm test` exit 0 — **80 files, 1,194 passed, 2 skipped** (the merged rounds added 225 tests — all green, including the resolved `credits.test.tsx`) · `npm run build` exit 0 — `index-Bf3REklz.js` 1,523.03 kB / 416.08 kB gzip; `MapCanvas-B6POBZrT.js` 86.50 kB (grew with main's SEIFA + measure code) · lane-check exit 0.
- **Commits:** `7ff4b830` (the merge, conflict resolved as above) plus this addendum's commit, pushed to `agent/c-ui-shell`; PR #102 carries all of it (its `dirty` state is expected to clear once GitHub recomputes — the branch now contains the full base tip).
- **CI on `ce660d9b` (the pushed head):** `CI` (lint, test, build, lane check) — **success**. `E2E` — **119 passed, 1 failed**: `tests/e2e/map-ui.e2e.ts:45` "socio-economic profile: stars row, layer off by default, legend bands when on" on `chromium-phone` (45 s locator timeout at the legend toggle, retried once). **Pre-existing on the base, not this branch**: the integration tip `ac8452f8` itself fails the identical test (119 passed / 1 failed, run 52686678878), as do `main@2df7b817` and `agent/a-tiles@0babc2e6`; the fix is being worked outside this lane (`agent/fix-sidebar-overflow@834a6fb8` passed the full matrix; `agent/fix-overflow-test-timeout` was running at session close). This session changed no source file — docs, evidence and one unit-test conflict resolution only — so nothing here can affect that e2e. Filed for the orchestrator's release wave as a PR #102 comment (id 8211641712): that SEIFA phone test needs the other lane's fix before the release PR's matrix is green.

## Session 6 (2026-12-30) — AGENT C — DONE (C-8 re-verified live and re-filed; C-7 still without a ruling; the round not yet on main; gates green)

### 1. Status

**AGENT C — DONE** for the session-6 scope: **C-8 re-checked — the guard is still absent from the code and the defect reproduces live on the new integration tip on both viewports** (fresh repro below; re-filed §9 — the lane's oldest open map defect, now confirmed live in four consecutive sessions); **C-7 — no ruling received** (no mention anywhere: B's and E's progress files, `orchestrator/FINALIZATION-DETAIL.md`, `docs/PROGRESS.md` including the orchestrator's 0705116d update, and PR #102's comments — the REQUEST stands unchanged); **the round has not fully merged to main** (release PR #61 open, and C-side work remains), so the gates ran and this session reports. No source, test or config file changed — verification and records only; PR #102 carries it.

### 2. Base / branch / worktree / environment (disclosed in full)

Base: `agent/c-ui-shell` @ `6bf17f2b` merged with `origin/integration/map-detail` @ `d15acecf` → `e4d501f8` (clean, fetched first). The tip advanced past session 5's base twice: the orchestrator's Panda Mart wave — `0705116d` (docs: the owner closed the decision, stale PRs #62/#65 reconciled as superseded) and `d15acecf` (the owner-supplied official mark `d4177cbd` in the sprite, fixture byte-copy refreshed, `tests/e2e` capture-harness alignment) — plus the earlier `main` merges (`a7e0adb5`, `7045ced5`) that brought main's owner-approved PR #104 (sidebar horizontal scroll, legend label wrap, legend height cap) into C-owned paths (`src/design/ui.css`, `src/features/ScopeCard.tsx`, `src/i18n/en.ts`, `credits.test.tsx`, `preview.test.tsx`) and `323dfd67` (the floating map-key toggle copy). All of that merged cleanly and every gate was re-run green on the merged tree (§5). The clone lives in this session's project directory (not `/tmp`); the branch is checked out in the main checkout (this sandbox mounts `/home/z/my-project` as an alias path of the same filesystem, which blocks the pack's `worktrees/c-ui-shell` registration — as in session 5, no second checkout was created).

**Environment: this sandbox finished `npm ci`.** `npm ci --ignore-scripts` completed in 12 s, exit 0, 440 packages — the first session of this class to get a clean install (the disk held 5.4 GB free at install; sessions 4–5 had ~1.35 GB writable and completed the tree by hand). No hand-completion, no integrity sweep, no disk workaround was needed; the lockfile is untouched (`git status` clean before and after). CI on the PR remains the authoritative check regardless.

### 3. Files created / modified (all inside the C row of the manifest)

Modified: `docs/progress/C-UI-SHELL.md` (this report).
Created: `docs/progress/evidence/C-UI-SHELL/s6/*.png` (4 files, §6).
No source, test or config file changed — nothing in C's paths needed a fix.

### 4. Summary and measured findings

**C-8 — code UNFIXED on `d15acecf`, defect LIVE, re-filed (§9).** Code: `src/map/MapCanvas.tsx`'s `onClick` (line 180) still carries only the measure-tool guard (`if (activeTool) return`); no down/up distance tracking exists anywhere in `src/map/**` (no `mousedown`/`pointerdown` position tracking feeds the click handler). No lane records a fix: no mention of C-8 in `docs/progress/B-DETAIL.md`, `B-MAP-LAYERS.md`, `E-DETAIL.md`, `E-QA.md`, `orchestrator/FINALIZATION-DETAIL.md`, `docs/PROGRESS.md` or PR #102's comments, and B's branches carry no unmerged commits (`git log origin/integration/map-detail..origin/agent/b-map-layers` and `..origin/agent/b-detail` both empty). Live repro — session 5's methodology verbatim, **fresh context per viewport**, Chromium 1.66.1, DPR 1, the production build of `e4d501f8` served with `serve.mjs --port 4199 --fixture tests/fixtures/detail-tiles`, driven through public controls only (search box, Escape, a real mouse pan-drag); the camera read only through the contract §6.1 hook `window.__urbanicaMap`:

- **The search path:** "Flinders Street" → the first hit is the station (badge "Railway station") → the place flight (`PLACE_FLY_ZOOM`) lands **exactly 16.0000**, centre `[144.9665, −37.81844]` (the contract §14 anchor), on both viewports. `Escape` dismisses the search popup (verified closed — it stays open after a place pick by design).
- **Pre-drag state — no selection:** desktop panel shows the intro ("A calm guide to metropolitan Melbourne.", `.u-intro-title` present, `.u-display` absent); phone sheet title reads "Metropolitan Melbourne"; `selectedId` null on both.
- **The drag** (mouse down at the canvas centre, ten interpolated moves, +260 px east at 1280×800 / +150 px at 390×844): the release **selects suburb "Melbourne" on both viewports** — desktop `.u-display` "Melbourne" (the panel switches from the scope-card intro to the suburb preview), phone `.u-sheet-title` "Melbourne". The camera panned by the drag (desktop centre → `[144.96167, −37.8184]`) and stayed there — no selection flight followed in this run (the settled read at +3.3 s is identical, zoom still 16.0000) — the selection is purely the release event, exactly the filed C-8 shape.
- **Console:** **0 JS page errors** on every context; one resource-404 per context (`/data/central-precincts.geojson`, the contract's optional dataset the fixture does not carry — fail-closed by design, unchanged since session 3).

**C-7 — no ruling received; REQUEST stands.** Checked every place a ruling could land: `B-DETAIL.md`, `B-MAP-LAYERS.md`, `E-DETAIL.md`, `E-QA.md`, `orchestrator/FINALIZATION-DETAIL.md`, `docs/PROGRESS.md` (including the orchestrator's `0705116d` update) and PR #102's comment thread — no mention of C-7 since it was filed (session 3 §9, re-stated sessions 4 and 5). The five constants (`detailTaxiOutline`, `detailTaxiLabel`, `detailShoppingLabel`, `detailTramStopLabel`, `transitTrainCasing`) still have no `--u-detail-*` twin and no DOM swatch reads them, so per the round's rule nothing was added unilaterally. The REQUEST is unchanged: say the word and C adds the variables + both table rows (`tokens.css` CONTRACT_COLOURS + `tokens.test.ts` MIRROR) in one change, contract §7 amended first if any value is contract-quoted.

**World state at session close.** The release PR **#61 (`integration/map-detail` → `main`) is open**, so the round has not fully merged to main and this lane is not finished. New since session 5: the owner closed the Panda Mart decision (the official mark joined the sprite, `d4177cbd`; the fixture byte-copy refreshed so e2e measures the shipped 14-mark sprite, `d15acecf`) — the round's last documented open decision; PRs #62 and #65 were closed as superseded; PR #107 (the WebKit-safe overflow regression test, the follow-through of the SEIFA phone e2e fix) is open against main in the other lane. Remaining beyond the C lane: the main-content budget re-measurement on the main push, E's release verification (the round's Session 4), the orchestrator's Session 5 (merge #61, deploy, live checks), token rotations.

### 5. Commands run and results (final tree `e4d501f8`, 2 CPUs)

| Command | Result |
|---|---|
| `npm ci --ignore-scripts` | **exit 0** — 440 packages in 12 s (first clean install in this sandbox class; §2) |
| `npm run lint` | exit 0 — 269 files, **0 errors, 0 warnings** |
| `npm test` | exit 0 — **80 files, 1,194 passed, 2 skipped** (identical counts to session 5's addendum on `7ff4b830` — the new merges change no test count) |
| `npm run build` | exit 0 — `index-BjwI3GCo.js` 1,523.06 kB / 420.86 kB gzip |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | exit 0 — no out-of-lane path touched (re-run after the commit: same) |
| `node scripts/e2e/serve.mjs --port 4199 --fixture tests/fixtures/detail-tiles` + the C-8 probe (both viewports, fresh contexts) | the numbers of §4; 0 JS page errors |

### 6. Evidence (`docs/progress/evidence/C-UI-SHELL/s6/`, Chromium DPR 1, tree `e4d501f8`, each < 400 KB, each pixel-verified on the committed file)

Four files — the before-drag and after-drag frame at both viewports, so each pair carries the defect's whole story (no selection → the release selects "Melbourne"):

- `s6-1280x800-c8-before-drag-e4d501f.png` (325 KB) — the z16.0000 CBD view, popup dismissed, panel in the no-selection intro state.
- `s6-1280x800-c8-after-drag-e4d501f.png` (352 KB) — after the pure 260 px pan-drag: the panel shows suburb "Melbourne" selected.
- `s6-390x844-c8-before-drag-e4d501f.png` (239 KB) — the phone's z16 view, sheet title "Metropolitan Melbourne", nothing selected.
- `s6-390x844-c8-after-drag-e4d501f.png` (206 KB) — after the 150 px drag: the sheet title reads "Melbourne".

The two desktop files are **top-anchored 72 % crops (1280×576)** of the raw 1280×800 canvas captures (sessions 3–5's convention — the raw frames exceeded the 400 KB cap); the phone files are the full raw frames. Pixel verification (map area with chrome rects excluded — desktop x ≥ 376 right of the panel, phone y < 742 above the sheet): **before-drag desktop tram `#00754a` 11,252 / street casing `#e3e1dc` 3,031 / station `#1d1d1f` 924 px** (the z16 detail view draws); after-drag 14,492 / 1,708 / 873 (the same view shifted by the pan); phone before 7,639 / 1,615 / 665, after 6,431 / 630 / 622. Before-vs-after pixel diffs: **496,234 px desktop / 216,407 px phone in the map area** (the 260/150 px pan), **650,694 / 219,985 px whole-frame** (the pan plus the panel/sheet switching to the "Melbourne" preview). The committed crops were re-counted independently (desktop before 10,960 tram px / after 13,425; the phone committed files match the raw map-area counts plus the sheet's own dark ink below y=742 — disclosed). The raw full-canvas frames and the probe's machine-readable `results-e4d501f.json` are preserved in the session scratch dir outside the repo, per the round's scratch convention.

### 7. Sources

Interface lane — no geographic claim. The browser runs used the committed fixture (24 tiles, PTV-line transit cut-outs, 281-store shopping cut, and — since `d15acecf` — the published 14-mark brand-logo sprite) plus the real `public/data` search index (not fixture-mapped), exactly as sessions 4–5. Camera reads were read-only access through the contract §6.1 hook; no test hook, camera set or store write outside the public UI.

### 8. Commits and pull request

`e4d501f8` (merge `origin/integration/map-detail` `d15acecf`), plus this report's commit. **PR #102** carries the session-4/5 work and this session: https://github.com/assadigit/Urbanica/pull/102 (the session report is commented there; CI on the PR head is the authoritative check).

### 9. REQUESTs

- **REQUEST C-8 (Agent B, re-filed — the lane's only open map defect, live for four consecutive sessions).** Unfixed on `d15acecf` (code: `src/map/MapCanvas.tsx:180`, only the measure-tool guard; live: the 260/150 px pan-drag's release selects "Melbourne" on both viewports, fresh screenshots §6). Proposed unchanged: track `mousedown`/`pointerdown` in `MapCanvas` and ignore `onClick` when the pointer moved beyond a few px (MapLibre's DOM click fires after drags). Any user panning by drag gets an unintended selection at the release point.
- **REQUEST C-7 (orchestrator / B — awaiting the ruling, unchanged).** The five constants without `--u-detail-*` twins; one change adds variables + both table rows (`tokens.css` CONTRACT_COLOURS + `tokens.test.ts` MIRROR). No swatch reads them today, so C has not invented the variables unilaterally.

### 10. Risks and follow-ups

- C-8 now bites every user who pans the map by drag at any zoom (the release point selects a suburb) — three sessions old, re-filed each time with a fresh repro; it is the only remaining C-side map defect and blocks nothing else in this lane.
- The round's remaining non-C work is the orchestrator's: merge PR #61, deploy, live checks, the budget re-measurement on the main push, the token rotations; PR #107 (other lane) should land before the release matrix is green on WebKit.
- The phone committed frames include the sheet's own dark ink in the station-colour count below y=742 (disclosed in §6); the map-area numbers exclude it.
- This sandbox completed `npm ci` cleanly (§2); the class's disk arithmetic (session 4 §2) still stands as the warning for tighter instances.

### 11. Next step for this lane

1. When B lands the C-8 guard: merge integration, re-run this session's check (fresh contexts, CBD z16 via the search path "Flinders Street", Escape, the 260/150 px drag, expect **no** selection) and close C-8 in this file.
2. When the orchestrator rules on C-7: add the twin variables + both table rows in one change (or record the decline).
3. If the round fully merges to main with no C-side work left, the next session says "Agent C is finished"; otherwise it runs the gates and comments on the PR.

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica (pack v1.3; orchestrator/CONTRACTS-DETAIL.md). Read, in order: agents/AGENT-C-UI-SHELL.md, docs/progress/C-UI-SHELL.md (sessions 1–6 are DONE — do not repeat them; session 6 re-verified C-8 live and re-filed it, and C-7 remains without a ruling), orchestrator/AGENT-RULES.md (§6 is the session report format), CONTRACTS-DETAIL.md §7/§9 and the ownership manifest's C rows. Environment: keep the clone OUT of /tmp; this class of sandbox may or may not finish npm ci (session 6 §2 records a clean install on a roomy disk; session 4 §2 records the arithmetic and the integrity-verified completion procedure for tight ones — budget the disk, and never wholesale-replace a package with a nested node_modules). Merge origin/integration/map-detail (fetch first; never rebase, never force-push, never weaken a test). Session 7 work: (1) re-check C-8 (the drag-release guard, REQUEST in session 6 §9) for B's fix — if fixed, re-run the session-6 C-8 check (fresh contexts, CBD z16 via the search path "Flinders Street", Escape to dismiss the search popup, a 260 px desktop / 150 px phone pan-drag, expect NO selection) and close it in the progress file; if not, re-file; (2) check for the orchestrator's C-7 ruling (the five constants without --u-detail-* twins) and act — variables + both table rows in one change if approved, or record the decline; (3) if the round has fully merged to main with no C-side work left, say "Agent C is finished"; otherwise run the gates (npm run lint · npm test · npm run build · GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs), update docs/progress/C-UI-SHELL.md (AGENT-RULES §6 report; evidence ≤ 10 files per subfolder, < 400 KB each, pixel-verified — s6/ has 4, s7/ is free), commit, push (PR #102 or its successor) and comment the session report there. End with the AGENT-RULES §6 report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt — or say "Agent C is finished".

### Session 6 addendum (2026-12-30, closing the session) — CI fully green on the pushed head; `main` advanced under the release PR

- **CI on `8d2d50b7` (the pushed head): all green.** `lint, test, build, lane check` — **success**; the Playwright matrix — **Chromium success · WebKit success · Firefox success**. PR #102 is `mergeable: true` (session 5's `dirty` state cleared once the branch contained the full base tip).
- **`main` advanced `06a67f01` → `fd37064b`** while this session's CI ran: PR **#107 merged** (the WebKit-safe overflow regression test — §10's "should land before the release matrix" item is now landed), and a **new council-selection round** joined main (`eb2ec947` "the picked council in blue — spec-complete selection on the shared council store", plus its finalization report `fd37064b`). Release PR **#61 is therefore back to `mergeable_state: dirty`** — the orchestrator's reconciliation (merging `main` into `integration/map-detail`) precedes the release, the same pattern as sessions 4–5's addenda.
- **Nothing in this session's findings is affected**: the integration tip `d15acecf` did not move, and every measurement (§4–§6) ran on the merged tree `e4d501f8` of that tip. The next session should expect the reconciliation merge to arrive on integration and re-run the gates on it, as always.

## Session 7 (2026-12-30) — AGENT C — DONE (C-8 re-filed with a fresh live-production repro; C-7 still without a ruling; the sandbox cannot create directories, so the local gates are impossible and CI on the pushed head is the gate record)

### 1. Status

**AGENT C — DONE** for the session-7 scope: **C-8 re-checked — the guard is still absent from the code on the new integration tip AND on `main`, and the defect reproduces live against the production deploy at both viewports with the session-6 steps verbatim** (fresh contexts, search "Flinders Street" → exactly 16.0000, `Escape`, the 260 px desktop / 150 px phone pan-drag, release selects "Melbourne", zoom stays 16.0000, 0 console/page errors) — re-filed in §9, now with production evidence. **C-7 — no ruling received** (checked every place a ruling could land: B's and E's progress files on both tips, `orchestrator/FINALIZATION-DETAIL.md`, `docs/PROGRESS.md`, tree-wide greps for the five constants, PR #102's full comment thread and #95/#61/#103's — nothing; the REQUEST stands unchanged). **The round has not fully merged to main with no C-side work left**: PR #61's release is on main and live-verified, but this lane's sessions 4–6 records and the `ca25af3a` C-6 wording alignment sit on the integration branch only (`main`'s `en.ts` still reads "landmarks and shops"), C-8 is live in production, C-7 is unruly — so this session runs the gates and reports. **The local gates could not run in this sandbox** (§2: the root overlay rejects every new-directory creation) — the branch was pushed and **CI on the pushed head carries lint/test/build/lane-check + the Playwright matrix**, this lane's documented authoritative check; the results are pasted in §5. No source, test or config file changed — verification, records and evidence only.

### 2. Base / branch / worktree / environment (disclosed in full)

Base: `agent/c-ui-shell` @ `4bad6c0` (the remote tip, = PR #102's content plus the session-6 addendum) fast-forwarded to `origin/integration/map-detail` @ `3b52d62` (the successor of session 6's `d15acecf`: `0be26a8` → the release-wave merges `a7e0adb5`/`7045ced5`/`323dfd67` → the orchestrator's Panda Mart wave `0705116d`/`d15acecf` → `0be26a8`-reconciliation `0052e34` → A's docs-only #103 `f5f9829` → **this lane's #102 merged as `3b52d62`** — the merge was a fast-forward because the integration tip already contains the branch). The clone lives in this session's project directory (not `/tmp`), sparse (root files + the progress file; `public/photos` excluded — no test reads them). The clone is blob-filtered; the working tree is deliberately minimal (§2's environment).

**Environment: this sandbox's root overlay cannot create new directories — full stop.** Every `mkdir` on any path under `/`, `/tmp`, `/var/tmp`, `/home/z`, the repo, `/mnt/zai` answers `ENOSPC` (verified with direct probes), while ordinary file writes of tens of MiB succeed and ~230 file-create slots recycle through create/delete; only the tmpfs `/dev/shm` accepts directories. Consequences, all verified: `npm ci` cannot be started (440 package directories), `git checkout` of the full tree stops at the first new directory, `git hash-object -w` fails (it would create `.git/objects/xx/`), so **the session's commit is created through the GitHub contents API**, and the fast-forward push transferred no objects (the tip is the remote's own merge commit). The browser work ran against **production** (`https://urbanica.urbanica.workers.dev/`) with the sandbox's shared `playwright` 1.57 and the cached Chromium build 1260 — which needed `--use-angle=swiftshader --enable-unsafe-swiftshader --use-gl=angle` to expose WebGL2 at all (without the flags MapLibre cannot mount: `getContext('webgl2')` returns null, no canvas, `data-map-ready` stays "false"). Software WebGL is this sandbox class's new failure mode — future sessions should launch with those flags before concluding a map defect.

### 3. Files created / modified (all inside the C row of the manifest)

Modified: `docs/progress/C-UI-SHELL.md` (this report).
Created: `docs/progress/evidence/C-UI-SHELL/s7/*.png` (4 files, §6) — created on the remote branch through the contents API (the local overlay cannot create the directory).
No source, test or config file changed.

### 4. Summary and measured findings

**C-8 — code UNFIXED on `3b52d62` and on `main@836ffe8`, defect LIVE in production, re-filed (§9).** Code: `src/map/MapCanvas.tsx`'s `onClick` (integration line 198 / main line 207) still carries only the measure-tool guard (`if (activeTool) return`); no `mousedown`/`pointerdown` position tracking feeds the click handler anywhere in `src/map/**`. The MapCanvas changes since session 6's base `d15acecf` are the council-selection round's (import reordering + `CouncilSelection` wiring, `eb2ec947`/`f4ca4ea9`) — not a drag guard. B's branches carry nothing unmerged against the integration tip (`git log origin/integration/map-detail..origin/agent/b-map-layers` and `..origin/agent/b-detail` both empty; `agent/b-map-corrective`'s two unmerged commits are the corrective round's, not this round's). Live repro on production, session-6 methodology verbatim, **fresh context per viewport**, Chromium 1260 (software WebGL), DPR 1, camera read-only through the contract §6.1 hook `window.__urbanicaMap`:

- **The search path:** "Flinders Street" → the first hit is the station (list row "Flinders Street · Melbourne · Railway station") → the place flight lands **exactly 16.0000** at `[144.9665, −37.81844]` (the contract §14 anchor), both viewports. `Escape` dismisses the search popup (verified closed).
- **Pre-drag — no selection:** desktop panel shows the intro (".u-intro-title" "A calm guide to metropolitan Melbourne.", `.u-display` absent); phone sheet title "Metropolitan Melbourne".
- **The drag** (mouse down at the canvas centre, ten interpolated moves, +260 px east at 1280×800 / +150 px at 390×844): the release **selects suburb "Melbourne" on both viewports** — desktop `.u-display` "Melbourne" (the panel switches from the scope-card intro to the suburb preview), phone `.u-sheet-title` "Melbourne" — zoom stays 16.0000 and the settled camera (+9 s) is the panned position (desktop centre `[144.96167, −37.81809]`), i.e. the selection is purely the release event. **0 console errors, 0 page errors** on every context.
- **A worse measured variant (one diagnostic run, disclosed):** the same drag with a different inertial release — MapLibre's post-release momentum coast — landed the click query after the coast and selected **"Frankston", ~30 km from the drag, with the camera flown there** (settled `[145.12147, −38.14220]`, zoom 16). The unintended selection can land far outside the user's drag; any panning user is exposed.
- **The s7 frames' rendering note (measured, disclosed):** the before frames show the z16 CBD fully drawn (desktop crop tram `#00754a` 13,574 px, street casing `#e3e1dc` 183,794, station `#1d1d1f` 5,063; phone 7,782 / 69,921 / 1,435). The after frames, captured at +9 s and re-measured identically at +30 s after the drag, keep tram/station drawing (desktop crop 14,156 / 3,466; phone 6,625 / 986) but show street casings at 1,342 / 1,095 px — a deterministic post-pan software-WebGL rendering fact, not load lag (stable across three runs and the +30 s re-capture). The selection change itself is a DOM fact (the `.u-display`/`.u-sheet-title` reads above), independent of the map raster.

**C-7 — no ruling received; the REQUEST stands.** No mention of C-7 (or the five constants, or the word "twin" in a ruling sense) in `docs/progress/B-DETAIL.md`, `B-MAP-LAYERS.md`, `E-DETAIL.md`, `E-QA.md`, `orchestrator/FINALIZATION-DETAIL.md`, `docs/PROGRESS.md` on either tip, tree-wide greps of both tips for `detailTaxiOutline` / `detailTramStopLabel` / `transitTrainCasing`, or the comment threads of PR #102 (6 comments, the last this lane's own session-6 CI note), #95, #61 and #103. The five constants (`detailTaxiOutline`, `detailTaxiLabel`, `detailShoppingLabel`, `detailTramStopLabel`, `transitTrainCasing`) still have no `--u-detail-*` twin and no DOM swatch reads them. Not done unilaterally — the round's rule stands.

**World state at session close (the closing wave landed mid-session — recorded like sessions 4–6's addenda).** The round's first release is on main (PR #61 merged as `475974c`; live and verified per main's docs, with the rollback), and `main` has advanced past it (#108's merge + the land-use round's #109 + the council-selection finalization records → `28614139`). While this session pushed, the orchestrator landed the **closing wave**: `185a92dd` (PROGRESS.md's closing paragraph — no C-7/C-8 ruling in it) and **`522fefcb` ("the fifth and closing integration")** — and opened **PR #110 (`integration/map-detail` → `main`) as the round's closing release, which explicitly carries "C's session-4 C-6 attribution alignment" and this lane's #102 records to main. This branch's pushed tip `3b52d62` sits inside the closing tip, and **the C-8 guard is absent there too** (`522fefcb`'s `onClick` verified identical: only the measure-tool guard). So: the round is one merge from fully on main, but C-side work is still open — C-8 is live in production and unfixed on every tip, C-7 is unruly — and this lane's §1 verdict is DONE-with-scope, not finished. Open PRs at close: **#110 (the closing release)**, #101/#105/#106 (Round 4 lanes), #88 (workflow kit). Remaining beyond the C lane: #110's merge + deploy, the budget re-measurement on the main push, the token rotations.

### 5. Commands run and results (final tree `3b52d62` + this report's docs/evidence commit; gates deferred to CI on the pushed head)

| Command | Where | Result |
|---|---|---|
| `npm run lint` · `npm test` · `npm run build` · lane-check | local | **NOT RUN — impossible in this sandbox** (§2: no node_modules can be assembled — the overlay rejects every new directory; no build; the full checkout stops at the first new directory). Disclosed, not claimed. CI on the pushed head runs all four — the results are pasted below. |
| `git merge origin/integration/map-detail` | local | fast-forward `4bad6c0` → `3b52d62` (the tip already contains the branch; no conflicts, no rebase, no force) |
| `git push origin agent/c-ui-shell` | local → remote | the fast-forward push; no object transfer (the tip is the remote's own merge commit) |
| The progress/evidence commit | GitHub contents API | docs + the 4 s7 PNGs on the branch (local loose-object writes fail in this sandbox, §2) |
| `GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs` | local (node + git only; the one gate this sandbox can run) | **exit 0** — no out-of-lane path touched (diff `522fefcb...446fd17d`: this file + the four s7 PNGs only; re-verified after every API commit) |
| The C-8 production probe (both viewports, fresh contexts) + a diagnostic variant + a +30 s re-capture | `https://urbanica.urbanica.workers.dev/` | the numbers of §4; 0 console/page errors on every context |
| Pixel verification of every committed frame | sharp (the sandbox's shared install) | §6's counts, measured on the committed files |

**CI on the pushed head `446fd17d`** (the gate record for this session; the branch carries no source change — docs and evidence only — so any CI delta vs the base is environmental): workflow **`CI`** (lint · test · build · lane-check) — **success** (run 52708856759). Workflow **`E2E`** — **success** (run 52708856909): **Chromium ✓ · WebKit ✓ · Firefox ✓** (all three browser projects at desktop and phone sizes; the fourth job, the main-content budget, is the documented main-push-only skip on PR branches). Both completed in ~13 minutes. The closing tip `522fefcb`'s own CI carries the same gates for the round's release line.

### 6. Evidence (`docs/progress/evidence/C-UI-SHELL/s7/`, Chromium 1260 with software WebGL, DPR 1, the production deploy of the released tree, each < 400 KB, each pixel-verified on the committed file)

`s7-1280x800-c8-before-drag.png` (351 KB; z16.0000 CBD, popup dismissed, panel in the no-selection intro state; crop: tram 13,574 / casing 183,794 / station 5,063 px) · `s7-1280x800-c8-after-drag.png` (352 KB; after the pure 260 px pan-drag: the panel shows "Melbourne" selected; crop: tram 14,156 / casing 1,342 / station 3,466) · `s7-390x844-c8-before-drag.png` (186 KB; sheet title "Metropolitan Melbourne", nothing selected; tram 7,782 / casing 69,921 / station 1,435) · `s7-390x844-c8-after-drag.png` (162 KB; after the 150 px drag: the sheet title reads "Melbourne"; tram 6,625 / casing 1,095 / station 986). The two desktop files are top-anchored 72 % crops (1280×576) of the raw 1280×800 captures (sessions 3–6's convention); the phone files are the full raw frames. The captures are of the **production deploy** (the released tree, PR #61's lineage) — the integration tip's identical `onClick` is the code-level proof above; the s6/ set already carries the tip-tree live repro from session 6. No geographic claim is made from any screenshot.

### 7. Sources

Interface lane — no geographic claim. The live repro used the production deploy (its own published data); camera reads were read-only access through the contract §6.1 hook; no test hook, camera set or store write outside the public UI (search box, Escape, real mouse drags).

### 8. Commits and pull request

The branch fast-forwarded to `3b52d620` (pushed; no object transfer — PR #102's own merge commit), then five commits via the contents API (local loose-object writes fail in this sandbox, §2): `4b2dbbf` (this report) and the four `s7/` evidence files (`ae454e4`, `7693e37`, `1b6eaf4`, `446fd17`). **PR #111** (the successor of #102) against `integration/map-detail`: https://github.com/assadigit/Urbanica/pull/111 — the session report is commented there; CI on the PR head is this session's gate record (§5).

### 9. REQUESTs

- **REQUEST C-8 (Agent B, re-filed — the lane's only open map defect, live in production for five consecutive sessions).** Unfixed on `3b52d62` and `main@836ffe8` (code: `src/map/MapCanvas.tsx` `onClick`, only the measure-tool guard; live in production: the 260/150 px pan-drag's release selects "Melbourne" on both viewports, fresh screenshots in s6/ and now s7/ against production; one measured inertial variant selected "Frankston" ~30 km from the drag). Proposed unchanged: track `mousedown`/`pointerdown` in `MapCanvas` and ignore `onClick` when the pointer moved beyond a few px (MapLibre's DOM click fires after drags). Any user panning by drag gets an unintended selection at — or with inertia far beyond — the release point.
- **REQUEST C-7 (orchestrator / B — awaiting the ruling, unchanged).** The five constants without `--u-detail-*` twins; one change adds variables + both table rows (`tokens.css` CONTRACT_COLOURS + `tokens.test.ts` MIRROR). No swatch reads them today, so C has not invented the variables unilaterally.
- *(C-5 closed in session 5; C-6 closed in session 4; C-9 closed in session 4.)*

### 10. Risks, limitations, follow-ups

- **The environment:** this sandbox class can fail by rejecting every directory creation while file writes succeed — before any "the app cannot mount the map" conclusion in a future session, launch Chromium with the software-WebGL flags (§2); before any npm ci attempt, test `mkdir` in the workspace. The API-commit + CI-as-gate path of this session is the recorded fallback. The after-frames' low street-casing counts are a software-WebGL rendering fact (§4), not a product regression — they are disclosed in every place the counts appear.
- The local gates did not run (§5) — CI on the pushed head is the only gate record for this session's tree; a source-less docs/evidence commit cannot regress the build, and the CI run is the proof.
- The round's remaining non-C work is the orchestrator's: the successor release merge to main (carrying this lane's unmerged records and the C-6 wording), the budget re-measurement on the main push, the token rotations; #108 (council fill) is open against main.
- The Frankston inertial variant (§4) suggests the guard must cover the inertial coast too — a distance-only guard at release time may not be enough if the click query runs post-coast; B should treat the down/up distance as the primary signal.

### 11. Next step for this lane

1. When B lands the C-8 guard: merge integration, re-run the session-6/7 check (fresh contexts, CBD z16 via the search path, Escape, the 260/150 px drag, expect **no** selection — and an inertial drag) and close C-8 in this file.
2. When the orchestrator rules on C-7: add the twin variables + both table rows in one change (or record the decline).
3. If the round fully merges to main with no C-side work left, the next session says "Agent C is finished"; otherwise it runs the gates (a saner sandbox may restore the local path — otherwise the §2 fallback) and comments on the PR.

### Ready-to-paste prompt for the next session

> You are Agent C (interface) for Round 3 "map detail" of github.com/assadigit/Urbanica (pack v1.3; orchestrator/CONTRACTS-DETAIL.md). Read, in order: agents/AGENT-C-UI-SHELL.md, docs/progress/C-UI-SHELL.md (sessions 1–7 are DONE — do not repeat them; session 7 re-filed C-8 with a fresh live-production repro and recorded C-7 still unruly), orchestrator/AGENT-RULES.md (§6 is the session report format), CONTRACTS-DETAIL.md §7/§9 and the ownership manifest's C rows. Environment: keep the clone OUT of /tmp; this sandbox class may reject ALL new-directory creation (session 7 §2 records the probes, the software-WebGL Chromium flags, the API-commit fallback and the CI-as-gate record; session 4 §2 records the npm-ci arithmetic for tight disks) — test `mkdir` before installing, and launch Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader --use-gl=angle`. Merge origin/integration/map-detail (fetch first; never rebase, never force-push, never weaken a test). Session 8 work: (1) re-check C-8 (the drag-release guard, REQUEST in session 7 §9) for B's fix — if fixed, re-run the C-8 check (fresh contexts, CBD z16 via the search path "Flinders Street", Escape, a 260 px desktop / 150 px phone pan-drag plus an inertial drag, expect NO selection) and close it in the progress file; if not, re-file; (2) check for the orchestrator's C-7 ruling (the five constants without --u-detail-* twins) and act — variables + both table rows in one change if approved, or record the decline; (3) if the round has fully merged to main with no C-side work left, say "Agent C is finished"; otherwise run the gates (npm run lint · npm test · npm run build · GITHUB_BASE_REF=origin/integration/map-detail node scripts/ci/lane-check.mjs — or, if the sandbox cannot, the session-7 fallback with CI on the pushed head as the record), update docs/progress/C-UI-SHELL.md (AGENT-RULES §6 report; evidence ≤ 10 files per subfolder, < 400 KB each, pixel-verified — s7/ has 4, s8/ is free), commit, push and comment the session report on the open PR (the successor of #102). End with the AGENT-RULES §6 report as your final message (AGENT C — DONE or AGENT C — BLOCKED), and print the next session's ready-to-paste prompt — or say "Agent C is finished".


### Session 7 finalization audit (2026-12-30, closing the session)

**Session identity.** Agent C (interface), Round 3 "map detail", pack v1.3, session 7. Branch `agent/c-ui-shell`; the working clone is the session's own sparse clone in the session project directory (not `/tmp`; no `worktrees/c-ui-shell` registration was possible — this sandbox's overlay rejects every new-directory creation, recorded in §2). No other agents worked in this sandbox.

**Preservation evidence (verified against the remote, not the push output alone).**
- Remote branch `agent/c-ui-shell` → `d4c069ed915e9878c5384bf10c71b01d5006f9f0` (`git ls-remote` after the session's pushes; the local ref was synced and matches — status clean). The session's six commits are all reachable from the remote branch: `4b2dbbf3` (the session-7 report), `ae454e45` / `7693e379` / `1b6eaf4e` / `446fd17d` (the four `s7/` evidence files), `d4c069ed` (the report finalized with the gate record). All were created through the GitHub contents API because local loose-object writes fail in this sandbox (§2) — every commit lives on the remote by construction.
- API-verified file preservation: the four `s7/` PNGs return 200 from the branch with their sizes (351,028 / 351,622 / 185,727 / 162,451 B — each < 400 KB); the progress file carries the full §6-report content (the remote blob equals the local file byte-for-byte). Copies of the four PNGs were also delivered to the user in this session's `download/`.
- **PR #111** (the successor of #102) is open against `integration/map-detail`, `mergeable_state: clean`, 5 files / +81 lines, all inside the C row; the session report is commented there (id 8215309580).
- **CI on the final head `d4c069ed`**: workflow `CI` (lint · test · build · lane check) — **success** (run 52711743464); workflow `E2E` — **success** (run 52711743788; Chromium ✓ WebKit ✓ Firefox ✓, the budget job is the documented main-push-only skip). This is the session's gate record, §5.
- Workspace audit: the local clone is clean (no staged/unstaged/untracked changes after the ref sync; the four `s7/` PNGs are remote-only because their local parent directory cannot be created in this sandbox — disclosed; the canonical copies are the remote branch and the delivered `download/` copies). No stashes (impossible here), no worktrees, no submodules, no detached-HEAD commits, no subagent outputs.

**World state at close (new since the session report).** **PR #110 — the round's closing release — merged to `main`** shortly after the session report was pushed, and `main` advanced further (`20de4e38`, PR #115). Verified on `main@20de4e38`: the C-6 alignment wording ("landmarks and affordable shopping") **is on main** (rode in #110); this lane's sessions 4–6 records and the s4/s5/s6 evidence are on main; **the C-8 guard is still absent on main** — the released tree carries the defect, and this session's live production repro (§4) proves it live on the deployed site. **PR #111's content (the session-7 report + the s7 evidence) is the only C content not yet on main** — it waits on the integration branch.

**Requirements status.** Session-7 scope: **COMPLETE and verified** (C-8 re-filed with a fresh both-viewport live-production repro; C-7 checked, still without a ruling; gates: the local lane-check exit 0 plus CI/E2E green on the pushed head; report + evidence committed, pushed, PR opened and commented). Overall program: **INCOMPLETE** — remaining: Agent B's C-8 fix (now a post-release defect fix on main), the orchestrator's C-7 ruling, PR #111's merge into `integration/map-detail` and the successor path of the session-7 records to main, the main-content budget re-measurement on the main push, the token rotations.

**Unpreserved work.** None of the session's deliverables. Scratch by convention, outside the repo: the `/tmp` probe script, the machine-readable results JSON and the raw full-canvas frames were purged by the sandbox's `/tmp` reclaimer mid-session (the recorded hazard) — the methodology and every measured number are in the committed session-7 report §4, and the committed `s7/` crops (re-fetched from the branch and delivered) are the durable artifacts, the same convention as sessions 3–6.

**Continuation decision. NEXT SESSION REQUIRED.** The next session starts from `agent/c-ui-shell` @ `d4c069ed` (PR #111 open, clean). Its concrete work: (1) verify Agent B's C-8 fix when it lands (now a post-release fix — re-run the C-8 check on the fixed tree, close C-8); (2) check for the orchestrator's C-7 ruling and act; (3) see PR #111 merged so the session-7 records reach main; (4) if all C-side work is closed, say "Agent C is finished". The ready-to-paste prompt is the session-7 report §11 (its items stand; the new fact to carry is PR #110's merge — the round is released, so C-8's fix is a post-release correction, and #111's merge needs the orchestrator's wave). Acceptance criteria for the next session: the C-8 check re-run with **no** selection on the drag (and an inertial drag), the C-7 ruling recorded and acted on, PR #111 merged (or its content reconciled into the successor release), the gates green on the tree it verifies.

**Preservation verdict: PRESERVED — SAFE TO CLOSE.** Every durable artifact of this session is committed and pushed; the only unmerged work is PR #111 itself, preserved and open.
