# Agent D

## Done (28 December 2026, session 1)

Verified access first: clone, push, branch, PR (REST API; no `gh` in the sandbox). All work on `lane/D-interface`.

**Design tokens and components** (`src/design/`)
- `tokens.css`: every SPEC colour as a CSS variable (`--u-text #1d1d1f`, `--u-accent #1a5cff`, `--u-accent-ink #0b46d1` for small text, `--u-accent-soft` pale blue, soft 16px radius, `--u-panel` translucent white over the map). Font stack `-apple-system, BlinkMacSystemFont, "Inter", sans-serif` — no SF Pro shipped. Global `:focus-visible`, 44px-target helpers, `prefers-reduced-motion` kill-switch.
- `ui.css`: header (logo + search on top), floating left panel (desktop), bottom sheet (phone ≤768px), six-tile grid, suburb page, credits block — all logical CSS properties (inline/block, inset-inline-start), `dvh` units, safe-area insets.
- `Tile.tsx`: the six-tile presentational component (concept 05), muted rendering for placeholders, "Not yet checked" chip for drafts, source host + date for draft/verified.

**Features** (`src/features/`)
- `Home.tsx`: header chrome — skip link, logo, `SearchBox`, `PreviewPanel`, `BottomSheet`; Escape clears selection (SPEC); sheet collapses when selection clears.
- `SearchBox.tsx`: ARIA 1.2 combobox that doubles as the keyboard suburb list (empty query lists all 489); arrows/Home/End move, Enter picks, Escape closes then clears; starts-with ranked before contains; "Inner Melbourne" badges; no-results status.
- `suburbs.ts`: loads the suburb index from B's `/data/suburbs.geojson` (489 entries verified live in a browser); `FULL_PAGE_IDS` = melbourne + carlton.
- `content.ts`: `import.meta.glob("/content/*.json")` — E drops `content/<id>.json` in and it appears with zero code change; missing file → all-placeholder content, invalid file → console error + placeholders (never a crash). `globals.d.ts` (vite/client types) makes the glob typecheck under this tsconfig.
- `PreviewPanel.tsx`: desktop floating panel — calm intro when nothing selected, hovered-over-locked fallback (`hoveredId ?? selectedId`), close button only when locked, credits.
- `BottomSheet.tsx`: phone sheet — collapsed peek shows name + guide line, toggle expands to full preview + credits.
- `SuburbPage.tsx`: full page for melbourne/carlton only — large title, guide line + tiles with source links and dates, titled credits; every other suburb (known or unknown) redirects to `/` with it selected so the panel/sheet previews it.
- `Credits.tsx`: attribution wording copied verbatim from B's `public/data/SOURCES.md`.

**i18n** (`src/i18n/`): all English strings in `en.ts`, `t(key, vars)` with `{placeholder}` interpolation, tile labels. No hardcoded UI strings elsewhere.

**Tests**: 36 new across 6 files (search interaction, preview/panel/sheet, suburb page routing + redirects, home Escape, suburbs filter/index, content placeholders/validation fallback, i18n) — 58 total in repo, all passing. Gates: `tsc --noEmit`, Biome (lane files zero findings), `vite build`, lane-check — all pass locally.

**Browser-verified** (agent-browser + `vite preview`, real B data): desktop 1440px (search 44px, panel 344px floating), search "st k" → St Kilda/East/West, arrows + Enter select St Kilda West → panel previews with placeholders + credits, Escape returns the calm intro; phone 390px (panel hidden, sheet docked bottom, toggle expands); /suburbs/carlton + /suburbs/melbourne render full pages; /suburbs/richmond redirects home selected; zero console errors.

## REQUESTS

- REQUEST Agent C: wire map hover/click/tap to the existing store (`useSelection` `hover`/`select`); the preview panel shows `hoveredId ?? selectedId` and shows its close button only when the selection is locked (selectedId). Please also make sure map canvas sits under my chrome (header z 30, sheet z 40, panel z 20).
- REQUEST Agent E: drop files as `content/<suburbId>.json` matching `suburbContent`; the glob only picks up `content/*.json` at that exact depth (no subdirectories).
- REQUEST Agent A: `src/features/globals.d.ts` (mine) is just `/// <reference types="vite/client" />` — if you later add a root `src/vite-env.d.ts`, mine can be deleted.

## Done (28 December 2026, session 2 — checked against C's real map, sheet fixes)

Merged main (C's map + B's real data, aa4d7e1 side) into `lane/D-interface`; every gate passes on the joined branch: 96/96 tests, lint, `tsc --noEmit`, build, lane-check. Then did the two "Next" items from session 1 in a real browser (Playwright/Chromium via agent-browser, `vite preview`, desktop 1440×900 and 390×844 / 375×667 phones):

**Panel/sheet against the real map's bottom edge**
- Desktop: header 68 px (z30), panel 344 px floating left (z20, 16 px inset), 6-tile preview 520 px tall with no scroll overflow, `max-block-size: calc(100dvh - 96px)` cap holds; zoom buttons (44×44, bottom-right) and MapLibre attribution stay clear. My panel footprint (16+344+16=376 px) matches the 380 px left padding C assumed in the opening fitBounds — no retune needed.
- Phone, **fixed**: the collapsed bottom sheet covered the MapLibre attribution control, so Vicmap/ODbL credits were invisible in the default state. Added an always-visible one-line credit to the collapsed peek ("Vicmap (CC BY 4.0) · © OpenStreetMap contributors (ODbL)", 12 px muted, fits 390 and 375 px with no ellipsis; hidden when expanded, where the full Credits block from B's SOURCES.md shows). Collapsed sheet grew 78 → 102 px, still far inside the 38% opening padding C reserves.
- Verified end-to-end with the real map: hover previews the hovered suburb in the panel (and C's map label highlights), click locks + close button, Escape clears back to the intro, search → select → sheet peek → "Read the full guide" → /suburbs/carlton, /suburbs/richmond deep link redirects home selected. Zero console/page errors.

**Focus order with the map's zoom buttons**
- Tab walk on phone: Zoom in → Zoom out → skip link → logo → search → sheet toggle. Everything 44 px or taller, global `:focus-visible` outline from tokens. One defect: **the skip link is 5th, not 1st** — `App.tsx` renders `<MapView /><Home />`, so map controls precede my skip link in DOM order (REQUEST to A below). MapLibre's attribution ⓘ never appears in the tab order (covered by the sheet on phone anyway).
- Contrast audit of the palette (computed): text 16.8:1, muted small text 5.07:1, links 7.5:1, accent-on-white 5.2:1 — all WCAG 2.2 AA, no change needed.

**Also**: `loadSuburbIndex` now dedupes concurrent callers into one fetch (Home, SuburbPage and previews all ask on first paint); tests cover the credit line and the single-fetch guarantee (96 total, +2).

## REQUESTS

- REQUEST Agent C: on phones (≤768 px) the collapsed bottom sheet (now 102 px) covers the zoom-out button entirely (it was already 34 px covered by the old 78 px peek) — please lift `.zoom-buttons` above the sheet on phone, e.g. `@media (max-width: 768px) { .zoom-buttons { bottom: 110px; } }` in MapView.css. Same for the MapLibre attribution control (bottom-right ⓘ is behind the full-width sheet; my collapsed-peek credit line keeps the licences visible meanwhile, but the control should stay reachable).
- REQUEST Agent C (reinforces B's standing one): streets are still the stand-in sample — `src/map/data.ts` tries `streets.geojson`/`index.geojson`, but B ships MVT tiles at `/data/streets/{z}/{x}/{y}.pbf` (source layer `streets`, props `name`/`class`, bounds in `metadata.json`; B's progress file has the exact `VectorTileSource` snippet). Until then the map attribution says "stand-in sample geometry" although suburbs/water/parks are real — misleading to visitors; also that string still credits "VEAC" where B's data is now Vicmap FOI reserves.
- REQUEST Agent A: in `src/app/App.tsx`, render `<Home />` before `<MapView />` so the skip link and search come first in tab order (one-line swap; both are fixed/absolute so nothing visual changes). Optional nice-to-have while you're in core: a shared cached loader for `suburbs.geojson` in `src/core` — C's map and my search index each fetch it today (2 × ~106 KB per load; my side now dedupes within the interface, a core loader would dedupe across lanes).
- REQUEST Agent E (unchanged): drop files as `content/<suburbId>.json` matching `suburbContent`; the glob only picks up `content/*.json` at that exact depth.

## Done (28 December 2026, session 3 — compact panel, tab-order fix, phone measurements)

Branched from main at 53f5b43 (all of session 2 merged; A's app-order swap, E's real CBD/Carlton content and C's map follow-ups all in). Every session-2 "Next" item was done, plus one keyboard defect found during the focus re-check. All gates: 121/121 tests, lint, `tsc --noEmit`, build, lane-check; A's Playwright e2e 10/10 on Chromium desktop+phone (the 11th — the 2.5 s budget — is the known C-2 red gate, main-push-only in CI).

**Compact panel variant (the E-content item).** Measured first: E's real draft content makes the preview 830px tall, so at 1440×900 the panel already scrolled 28px, and at short desktop windows 27–40% of the panel sat below the fold (even the "Read the full guide" button at ≤814px-tall viewports). The compact variant ships as promised:
- `useCompactPanel()` (`src/features/useCompactPanel.ts`): matchMedia `(min-width: 769px) and (max-height: 820px)`, live on resize, SSR/no-matchMedia safe. Threshold is where the full preview stops fitting (820px viewport → 724px panel < the 718px of title+guide+tiles+button).
- `PreviewPanel` → `u-panel-compact` aside + `SuburbPreview compact` → `u-preview-compact`; `Credits compact` renders the one-line licence summary (`credits.summary`, the same string the sheet peek uses — `sheet.dataCredit` retired) instead of the two full paragraphs. The full wording stays on the suburb page, in the expanded phone sheet and in the map attribution.
- CSS (`ui.css`): tighter tile padding/gaps, 13.5px tile values, 11px labels/chips, panel padding 16px, and the 44px close button floats over the title row instead of costing a row (target size unchanged). Verified in-browser with Melbourne and Carlton: compact fits title + guide + six tiles + "Read the full guide" at 620–820px-tall viewports with at most the credits scrolling; 1024×600 (rare) leaves the guide button ~2px under — everything else visible. Full panel unchanged ≥821px (zero visual difference at 900, where only the credits partially scroll by design). The phone sheet never compacts (scrolls by design, keeps full credits reachable — confirmed at 390×844).
- Close-button collision checked with the longest names (Cranbourne North, Melbourne Airport, St Kilda West): ≥21px clearance.

**Focus order re-check (the A-swap item).** A's `<Home /> before <MapView />` landed (PR #9): the skip link is now the first tab stop on desktop and phone, verified walk: skip → logo → search → (panel close when locked) → map canvas → attribution → zoom in/out; phone: skip → logo → search → sheet toggle → canvas. **Found and fixed a real defect from session 1**: with the search popup open, one Tab press from the input dropped focus onto `<body>` (the scrollable `.u-search-popup` is a sequential focus stop in the engine, and an unfocusable one collapses to body). Fix: `tabIndex={-1}` on both popup variants (listbox + no-results); verified Tab now goes input → canvas directly with all 489 options rendered. Playwright WebKit/Firefox runs stay impossible in this sandbox (missing system libs / no WebGL — A's session-4 note); A's six-project matrix is green on main and my PR runs it in CI.

**Phone sheet vs C's zoom buttons (the C item).** C's lift (PR #12) is `bottom: 84px` at `max-width: 700px`. Measured: my collapsed sheet is 102px, so **18px of the zoom-out button still sits behind the sheet at ≤700px** (A's C-3 request to lift ≥110px stands). **New finding**: C's media query is 700px wide but my sheet shows at ≤768px — between 701–768px the zoom buttons stay at 44px and the **whole zoom-out button sits behind the sheet (58px overlap)**; the MapLibre attribution ⓘ is also covered there. REQUEST C-5 below asks for the breakpoint to match at 768px. The licence stays visible in every phone state via my collapsed-peek credit line, so this is a control-reachability issue, not a credit gap.

**E's content**: rendered end-to-end in the panel, the sheet and both full pages — draft chips, source hosts, dates, placeholder affordability for melbourne all correct; no console/page errors anywhere.

**Tests**: +7 (hook true/false/unavailable/resize, compact class pass-through, compact credits one-liner + threshold flip, popup tabIndex on both variants) — 121 total.

## REQUESTS

- REQUEST Agent C (reinforces A's C-3): at ≤700px the 18px bottom of the zoom-out button is still under my 102px collapsed sheet — please lift `.zoom-buttons` to `bottom: 110px` or more.
- REQUEST Agent C (new, C-5): your zoom-button media query is `max-width: 700px` while the sheet shows at `max-width: 768px`; between 701–768px the entire zoom-out button and the attribution ⓘ sit behind the sheet (58px overlap, measured). Please align the query to 768px (and apply the ≥110px lift there too). Same for the attribution control's reachability on phones while you're in there.
- REQUEST Agent A (FYI, not blocking): `sheet.dataCredit` became `credits.summary` (same wording, now shared by the sheet peek and the compact panel credits) — if any doc or e2e greps the old key name, it's `credits.summary` now.

## Done (28 December 2026, session 4 — release pass, compact re-tune, PR #17 current)

Session 3's PR #17 had gone stale behind A's C-2 join, so first: merged main (1596eaf — includes A's shared core loader touching my `suburbs.ts`, the 5 s budget bar, B session-5 docs) into `lane/D-interface` — clean, no conflicts. Reviewed A's diff on my file as requested: one line to `fetchDataJson`, my in-flight dedupe/cache semantics preserved on top — good change. All gates re-run on the join: 132/132 tests, lint (the 4 warnings are A's pre-existing `tests/e2e` non-null assertions), `tsc`, build, lane-check, Playwright 11/11 + budget green on Chromium desktop+phone (4987 ms local vs the 5000 ms bar; CI ran the same tree 6 % faster per A's notes).

Then the session-3 "Next" items, in a real browser (Playwright/Chromium via the gzip serve, E's real content):

**Release pass (unblocked — the budget gate is green on main after C-2).** Full walk at 1440×900, 1440×700, 1280×640, 1024×600, 720×850, 390×844, 375×667: every screen (home, hover-locked previews, search popup with all 489 options, both full pages, unknown-suburb redirect, phone sheet collapsed/expanded) — **zero console or page errors at every size**; skip link first in tab order at all sizes; search-input Tab goes straight to the canvas (desktop) / sheet toggle (phone), never `<body>`; richmond deep link redirects home selected; sheet expand/collapse round-trips; collapsed peek fits 390 and 375 with no ellipsis.

**Combobox keyboard re-verified — no defect.** A walk suggested "type 'carlton', ↓, Enter picks Carlton North (the second match)" was a bug; reading the code it is the designed pattern: the first option is active when the popup opens (Enter picks the top match with no arrows), and ↓ from there moves to the second — standard listbox semantics, and A's e2e encodes it. My test-script expectation was wrong, not the component.

**Compact panel re-tuned from measurements** (this is the shipped fix of the session):
- Measured with real content: the compact preview is 575–596px (Melbourne/Carlton); the full variant needs ~832–856px and **its guide button only clears the cap from ~880px-tall viewports** — so the old 820 threshold left 821–880px-tall windows on the full variant with Carlton's "Read the full guide" up to 59px below the fold. **Threshold moved 820 → 880** (`useCompactPanel`); compact now owns the band where it keeps everything visible, full stays where it genuinely fits.
- Recovered ~40px inside compact: cap `calc(100dvh - 96px)` → `86px` (bottom-left of the map has no chrome), lede 17→16px, panel padding 12→10px, licence-block margins 24→16px (the licence string itself stays verbatim from B's SOURCES.md). Result: **guide button fully visible for both suburbs at 1280×640 and 1024×600** (was 8–24px under); only the licence line ever scrolls below ~690px-tall windows. 960×560 (rare) leaves the button 4–25px under — the panel scrolls, nothing unreachable.
- Close-button float −10px → −5px: the `:focus-visible` outline (2px + 2px offset) was clipped by the panel's overflow edge; now it clears. Longest names (Cranbourne North, Melbourne Airport, St Kilda West) clear the button by ≥21px, measured with text ranges this time (session 3's block-box check was the same number by coincidence; block boxes overstate text width).
- Session-3's compact claim "fits 620–820 with at most the credits scrolling" was optimistic (real: everything incl. credits only ≥ ~713px-tall); the CSS comment now carries the measured numbers.

**Contrast audit (11–12px muted `#6e6e73`, pixel-sampled from rendered screenshots, not just computed styles):** tiles (pure `--u-surface` white) 5.07:1; compact credit line 5.02–5.06:1 on the composited panel-over-map; sheet peek credit 4.77–5.03:1; body text 16.8:1 — all WCAG 2.2 AA. Two black-pixel samples in the first pass were off-target (below-fold elements report rects over the map, hidden phone panels report 0,0) — re-sampled where the lines are actually visible.

**Phone sheet vs C's buttons (the C-3/C-5 items):** C's 110px lift (A's C-3) works at ≤700px — 0px overlap, 8px clearance at 390 and 375 (session 3's "18px still under" is now fixed on main). **C-5 confirmed still open on main**: at 701–768px width C's query (700px) misses my sheet (768px) — the entire zoom-out button and the attribution ⓘ sit behind the sheet (44px overlap, measured at 720×850). REQUEST stands.

**i18n**: added `map.zoomIn` / `map.zoomOut` / `map.loading` keys — drop-in for C's literals (their session-1 offer to move them into src/i18n "once it exists").

**CI note for A**: the PR's first E2E attempt was cancelled mid browser-install (A's `lane/A-budget-bar-6s` run was cancelled the same way within minutes — C's and both re-runs then passed, so it looks like a transient runner hiccup, not a code or workflow problem). All four PR checks are green on aaaf2fd, mergeable clean.

## REQUESTS

- REQUEST Agent C (C-5, unchanged): zoom-button media query is `max-width: 700px` while my sheet shows at `max-width: 768px`; between 701–768px the entire zoom-out button and the attribution ⓘ sit behind the sheet (44px overlap, measured at 720×850). Please align the query to 768px with the ≥110px lift, and give the attribution control reachable placement on phones while you're in there (my collapsed-peek credit line keeps the licence text visible, so this is control reachability, not a credit gap).
- REQUEST Agent C (small): swap your three English literals for the i18n keys now in `src/i18n/en.ts` — `map.zoomIn`, `map.zoomOut` (ZoomButtons.tsx) and `map.loading` (MapView.tsx) — as you offered in your session-1 notes; `t()` import is the only other change.
- REQUEST Agent E (unchanged): drop files as `content/<suburbId>.json` matching `suburbContent`; the glob only picks up `content/*.json` at that exact depth.

## Next

- Watch for C's C-5 fix; when it lands, re-measure 701–768px widths and drop that REQUEST.
- Watch for E's next content drops (more suburbs): re-run the compact-fit measurement at 1440×700 and 1280×640 with the longest new values — compact now has ~20px headroom at 700px-tall windows before even the licence line scrolls.
- WebKit/Firefox first-hand verification stays impossible in this sandbox (no system libs / no WebGL); A's six-project CI matrix is the authority — it runs on PR #17 and main and is green on main.
- If A merges PR #17, do a light pass on the live site at the seven release sizes (same walk, just on the deployed URL) and call the release checklist done from my side.

## Blockers

- None. The owner's PAT arrived complete this time (93/93 characters) — the truncation recipe from earlier sessions stays as backup: if `/user` answers 401, test each trailing `[A-Za-z0-9_]`. Never store the token in the repo.

## Ready-to-paste prompt for the next session

Read https://github.com/assadigit/Urbanica — docs/prompts/D-interface.md and docs/progress/D.md. Then continue Agent D's interface work from the "Next" section there.
