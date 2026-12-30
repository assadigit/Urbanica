# Progress: the GIS toolkit bar

Branch: `feature/toolkit`. Spec: `docs/features/toolkit/SPEC.md` (§7 phases and gates govern this work). Nothing is built yet — this file records the ground truth the spec was written on, so a fresh session can start at Phase 1 without re-deriving anything.

## Verified on 30 December 2026 (before any build)

- `origin/main` was `8d7c253b` (PR #90 merged: the attribution is never gated on the map load event — this fixed the WebKit e2e flake of the previous round).
- **Gate clear:** four pull requests open (#102 agent/c-ui-shell, #101 feature/round4-a-retail, #88 feature/agent-workflow-kit, #61 integration/map-detail); none touches `src/map/MapCanvas.tsx` or `src/measure/`. #61 is the stale map-detail round from 29 December.
- **MGA94 zone 55 vectors** (spec §6): computed with Snyder's transverse Mercator series on GRS80 and cross-checked to <0.01 m against an independent implementation. CBD (144.9671, −37.8183) → E 321 068, N 5 812 398.
- **Bearing vectors** (spec §6): the 90.30° along-parallel row is the one that catches a rhumb-line implementation — it is the honest worst case for the great-circle/rhumb difference.
- **Terrarium DEM, verified live:** `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` → HTTP 200, `image/png`, 36 KB per 256×256 tile, **`Access-Control-Allow-Origin: *` on GET** (HEAD does not return CORS headers — do not re-test with HEAD and conclude wrongly). `12/3697/2513` covers the CBD and decodes (el = R·256 + G + B/256 − 32768) to ~14 m at its centre, ~45 m to the north-west.
- **Corridor closed form:** 1 km line, 100 m buffer → 231 416 m² planar; accept 228 000–234 000 m² (the 32-segment caps shave ~0.6%).
- **Layout facts** (from the live CSS, for the bar's clearances): zoom buttons bottom-right (`inset-inline-end:12px; bottom:44px`; phones `bottom:110px`); floating legend bottom-right (`inset-inline-end:68px; bottom:44px`, 198 px wide; phones `bottom:112px`); Agent D's collapsed phone sheet is 102 px tall, full width, breakpoint `max-width:768px`; the attribution control bottom-right, lifted on phones. The measure overlay draws segment labels for **both** distance and area (`MeasureOverlay.tsx` builds `segmentLabels` outside the isArea branches) — the bearing pill applies to both.
- The measure round's two lessons are law here: name icon components `…Glyph` (the icon guard's Tabler regex), and reach interaction handlers through `map.getMap()` (the react-map-gl ref exposes function methods only — the `doubleClickZoom` crash).

## Gate re-run (§7): BLOCKED on PR #61 — 30 December 2026, before Phase 1

`git fetch --prune`; `origin/main` still `8d7c253b` (no move since the spec). Six pull requests open now — the four from the spec-time check plus #104 `agent/fix-sidebar-overflow` and #103 `agent/a-tiles` (both opened today); #102's base moved to `integration/map-detail`.

| PR | branch → base | guarded files (`src/map/MapCanvas.tsx`, `src/measure/**`) |
|---|---|---|
| #104 | agent/fix-sidebar-overflow → main | clear (3 files) |
| #103 | agent/a-tiles → integration/map-detail | clear (1 file) |
| #102 | agent/c-ui-shell → integration/map-detail | clear (25 files) |
| #101 | feature/round4-a-retail → main | clear (1,068 files, full list) |
| #88 | feature/agent-workflow-kit → main | clear (18 files) |
| #61 | integration/map-detail → main | **changes `src/map/MapCanvas.tsx` +116/−68** (12,764 files total) |

**Correction of the spec-time check:** the "all four open PRs were clear" above was a false negative for #61. The GitHub API's PR-files listing caps at 3,000 files; #61 changes 12,764, and `src/map/MapCanvas.tsx` sat beyond the cap. A local merge-base diff (`git diff origin/main...origin/integration/map-detail -- src/map/MapCanvas.tsx`) shows the branch already changed the file +112/−65 at `1091b024` — before the spec was committed. **The reliable gate check is the local merge-base diff, not the API files list**; any future check of a four-digit-file PR must use it.

Facts about #61 for the decision: the Round 3 "map detail everywhere" release (roads, rail, transit, stops, landmarks, shopping — native MapLibre symbol layers replacing several DOM label overlays); mergeable with main (`mergeable: true`); updated today (04:50 UTC); its tip commit is "docs(qa): the orchestrator's release sign-off — Session 4 exit, the §7 gate table green", so it looks close to merging. It does **not** touch `src/measure/` and does **not** create `src/toolkit/`. Its restructure of `MapCanvas.tsx` keeps the toolkit's integration points (the `activeTool` subscription, `HoverAtPointer`, the `MeasureTools` mount) but moves the surrounding code substantially (props, data flow, `MinZoomSync` removed, `TestHook` relocated).

Per SPEC §7 ("if one is not, record it in PROGRESS.md and wait: do not force the merge") and the owner's instruction ("a PR starts touching MapCanvas.tsx → record it in PROGRESS.md and ask the owner"), no phase is started. The owner was asked on 30 December 2026; the answer and the resulting plan are recorded below when they come.

## How to resume (for a fresh session)

1. `git fetch --prune`; re-check the open pull requests against the file list in spec §5. Proceed only when none touches those files (or record and wait — never force).
2. `git merge origin/main` (never rebase, never force-push, never push to main).
3. Phase 1 of spec §7 (bar + readout + scale), then each phase in order; run §7's gates after every phase and record the chunk delta here.
4. Screenshots under `docs/features/toolkit/evidence/` at release, up to six, then the pull request into `main`.
