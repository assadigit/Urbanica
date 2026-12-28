# Agent C — UI shell, surfaces & responsive UX

Branch `agent/c-ui-shell` · worktree `worktrees/c-ui-shell` · base: contract commit `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` (`geo-map/1.0`) on `integration/geographic-integrity`.

Report format: `orchestrator/AGENT-RULES.md` §6. This file belongs to this agent only.

## Session 1 (2026-12-29)

_(in progress)_

### 1. Audit of the shell before any change (measured, not guessed)

Method: production build of the contract commit served with `scripts/e2e/serve.mjs` (gzip, SPA fallback), driven by Playwright Chromium 1.66.1 at 1280×800, 1024×768 and 390×844 (DPR 1). Numbers below are `getComputedStyle` / `getBoundingClientRect` readings; scratch script kept in `/tmp`, not committed. Baseline gates on the untouched branch: `npm run lint` 93 files / 4 pre-existing warnings (all in `tests/e2e`) / 0 errors; `npm test` 28 files / 232 tests passed; `npm run build` ok (`index` 378.68 kB / 116.64 kB gzip, `MapCanvas` 1,068.94 kB / 284.36 kB gzip).

**Layout (as found)**

| Viewport | Header | Desktop panel | Phone sheet (peek) | Zoom buttons |
|---|---|---|---|---|
| 1280×800 | 0→68 px, **transparent** (`rgba(0,0,0,0)`), logo 86×44 at x 16 directly over map labels | x 16, y 76, 344 px wide, translucent | hidden | 44×44 at x 1224 |
| 1024×768 | same | same (compact variant) | hidden | 44×44 |
| 390×844 | 0→68 px, transparent | hidden | y 742→844 (102 px ≤ 120 reserved) | lifted above the sheet (B) |

Footprints already sit inside CONTRACTS §5.4's reservations (desktop left 380 / top 70 / bottom 32; phone bottom 120 / top 110) — kept unchanged.

**What violates the UI laws today (`docs/UI-UX-LAWS.md` §1, §6, §7; `spec.md` §9.2)**

1. **Headings over map detail** (§1). The header is a transparent flex row (`rgba(0,0,0,0)`, no border, no shadow): the "Urbanica" wordmark (86×44 at x 16, y 12) sits directly on the map canvas with the land, water and park fills rendered behind it, and the first map labels begin directly under the header's 68 px lower edge (read off the 390×844 screenshot). Only the search field carries its own surface. Today's inner-Melbourne opening view happens to keep labels out of the wordmark's own box; with the metropolitan overview (B) and regional context there is nothing that guarantees it.
2. **Translucent, blurred surfaces over the map** (§1 "excessive blur", `spec.md` §9.2). `--u-panel: rgba(255,255,255,0.94)` plus `backdrop-filter: blur(10–12px)` on `.u-panel`, `.u-sheet`, `.u-search-input` and `.u-search-popup`: every card is a blurred composite of the map beneath it (the law asks for cards on clean white, not on a blurred map), and the 0.94 alpha lets 6 % of the map's detail through the panel.
3. **Heavy elevation** (§1 "quiet borders and subtle elevation"). `--u-shadow: 0 12px 32px rgba(0,0,0,0.14)` (panel, popup); the sheet uses `0 -10px 40px rgba(0,0,0,0.16)`.
4. **No scope card, legend, council index, key-centres list or methodology block exist.** Nothing in the shell explains the 31-council coverage, the regional context, the CBD overlay or the strategic-centre markers (CONTRACTS §6, `spec.md` §9.5/§10).
5. **Scope copy conflates geographies** (`spec.md` §2.4–2.5). `home.count` reads "489 suburbs across greater Melbourne" — "Greater Melbourne" is the ABS GCCSA, which must not be conflated with the 31-LGA grouping.
6. **Phone empty state wastes its only scope surface.** The 102 px peek repeats the brand ("Urbanica", already in the logo) instead of naming the coverage; the expanded body holds one hint line and credits.
7. **Small type in the compact panel.** Tile labels and chips drop to 11 px (`u-preview-compact`), below the 12 px floor used everywhere else; seven outlined "Not yet checked" pills per preview add visual clutter.
8. **Search field has no search affordance** — placeholder text only; boundary is a 0.12-alpha hairline.
9. **No non-text or motion defects found**: 44 px targets (search 44, zoom 44, sheet toggle 44, skip link 44), global `:focus-visible` outline, `prefers-reduced-motion` kill-switch, logical properties throughout, text 16.8:1 and muted 5.07:1 on white (D's figures re-read in the computed styles).
