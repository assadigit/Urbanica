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

## How to resume (for a fresh session)

1. `git fetch --prune`; re-check the open pull requests against the file list in spec §5. Proceed only when none touches those files (or record and wait — never force).
2. `git merge origin/main` (never rebase, never force-push, never push to main).
3. Phase 1 of spec §7 (bar + readout + scale), then each phase in order; run §7's gates after every phase and record the chunk delta here.
4. Screenshots under `docs/features/toolkit/evidence/` at release, up to six, then the pull request into `main`.
