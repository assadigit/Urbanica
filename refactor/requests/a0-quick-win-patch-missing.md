# Request a0-quick-win-patch-missing — publish `refactor/wave0/quick-win.patch`

From: A0 (Wave 0). Status: **BLOCKED on this item**; the rest of Wave 0 continues.

## Exact path
`refactor/wave0/quick-win.patch` on `refactor/integration` (SPRINT-KIT.md §4 names it; A0 applies it "only if it applies cleanly and remains valid").

## What was found (2026-12-31 UTC)
- `refactor/wave0/` does not exist on `refactor/integration` (`f43580f164d2f78e9f4de6cb45bab2b016f93ba2`), on `refactor/o-board` (`c6ca5652bfff3cb40a88e8d6cb40a9291477b5c7`), or anywhere in the 718 commits of history. GitHub code search for `quick-win` / `wave0` returns nothing but the kit itself. `refactor/` on integration holds only `SPRINT-KIT.md`.
- Not applied. Nothing was invented in its place: the patch is owner-approved content and its files sit in A1/A2 territory, which A0 may touch only as "the exact quick-win patch files".

## Why it matters (baseline evidence for whoever publishes it)
- Entry chunk at `f43580f1`: `dist/assets/index-BYKLZWFf.js`, 1,560,613 B raw, Vite-reported 429.78 kB gzip (matches the kit's 429.8 KB).
- MapLibre is statically inside that entry chunk (136 `maplibregl` markers). Value imports of `maplibre-gl`: `src/map/mapLib.ts:15` (`import * as maplibre`), `src/map/tileProtocol.ts:22` (`addProtocol`), `src/map/worker.ts:27` (`setWorkerUrl`). The lazy chunks `MapCanvas-*.js` (43 kB gzip) and `maplibre-gl-worker-*.js` (144 kB gzip) load separately.
- The kit's target (155.9 KB gzip ≈ 270 KB less) is consistent with MapLibre's gzip share leaving the entry — an inference from the numbers, not a measured patch result.

## Proposed change
The owner/orchestrator adds the approved patch file to `refactor/integration` (a docs-only commit, like the kit). A0 then: checks it applies cleanly on the integration tip, measures entry size before/after, runs lint / test / build / self-test / lane-check, and PRs it as its own commit so it can be dropped independently.

## Blocker
Without the file the Wave 0 "quick win" line of the kit (155.9 KB entry) cannot be delivered or verified in Wave 0.
