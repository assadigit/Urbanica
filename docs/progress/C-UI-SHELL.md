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
