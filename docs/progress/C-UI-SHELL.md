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

`730847a` docs(progress): audit · `bcd869c` ui: surfaces, scope card, council index, key centres, methodology, deferred scope data · `bd45014`, `d5ee617`, `d0df851` tests · then the legend trim, evidence and this report (SHAs in the PR). PR against `integration/geographic-integrity`: see the PR URL in the final message.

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
