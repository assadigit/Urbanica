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
