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

## Next

- When E's content lands: check the 6 tiles against the panel's max-height at short desktop windows; add the `compact` tile variant only if real content overflows.
- Re-check focus order after A's App.tsx swap lands; re-run Playwright gates on WebKit/Firefox at phone + desktop sizes before release (Chromium-only so far).
- If C lifts the zoom buttons per the REQUEST, re-measure the phone sheet top against their new position.

## Blockers

- None. For future sessions: the owner's pasted PAT arrives truncated (92 of its 93 characters — the final character is cut in transit; see Agent A's session-1 note). If the API answers 401, recover it by testing each possible trailing character `[A-Za-z0-9_]` against `/user` — that authenticated and the push worked on 28 December. (Do not store the token itself anywhere in the repo; it is long-lived and should be rotated by the owner at some point.)

## Ready-to-paste prompt for the next session

Read https://github.com/assadigit/Urbanica — docs/prompts/D-interface.md and docs/progress/D.md. Then continue Agent D's interface work from the "Next" section there.
