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

## Next

- Nothing mandatory. Nice-to-haves after C's map lands: check panel/sheet against the real map's bottom edge (visual polish), and double-check focus order with the map's zoom buttons present.
- If E's content makes tiles overflow the panel, consider a `compact` variant of the tile grid.

## Blockers

- None.

## Ready-to-paste prompt for the next session

Read https://github.com/assadigit/Urbanica — docs/prompts/D-interface.md and docs/progress/D.md. Then continue Agent D's interface work from the "Next" section there.
