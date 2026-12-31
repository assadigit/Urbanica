# Council selection & map artefacts — finalization report (session of 30 Dec 2026)

## Session and task identity

- **Repo:** https://github.com/assadigit/Urbanica (`origin`, public)
- **Task:** two owner specs, delivered together —
  1. *Council Selection & Map Focus UX* (blue polygon highlight, framing camera, sidebar sync)
  2. *Random Map Lines / Rendering Artefacts Investigation & Fix*
- **Branch:** `council-selection` — one commit on top of `origin/main` (`ef188e5d`)
- **HEAD:** `5766c9489b01737c377fea956f2deb23b562376c`

## Requirements status

### Spec A — Council Selection & Map Focus
| Requirement | Status |
|---|---|
| Blue (`#1a5cff`) outline on the real council polygon + subtle fill | ✅ verified (e2e pixel-samples the blue at a real vertex) |
| Fill translucent; basemap legible | ✅ 0.14 opacity, VLM-verified |
| Exact geometry (multipart native, no approximation) | ✅ feature-state on the `lgas` source (`promoteId: lgaId`) |
| Modest zoom, full boundary framed, sidebar-aware, 6–10% margins | ✅ objective check: Cardinia extremes y=70/y=844/x=625/x=1139 at 1440×900 |
| "≈1.3× closer" | ⚠️ geometrically impossible without cropping the bbox fit (Cardinia's height binding dimension fills the free area) — implemented the closest full-boundary view with margins, per the spec's own hard rule ("never crop for a closer zoom") |
| Sidebar row selected state, AT-exposed | ✅ `aria-current="true"` + pale-blue/accent-bar row treatment |
| Selection transfer between councils; one at a time | ✅ e2e verifies transfer + feature-state swap |
| Finder and list paths identical | ✅ same `pick()` → `useCouncilSelection` |
| Persistence under manual pan/zoom; no re-trigger | ✅ camera runs only on store changes (`CouncilSelection.tsx`) |
| Escape clears + restores metro view | ✅ store semantics + restore flight |
| ~500–700 ms transition, supersedes in-flight | ✅ 600 ms `flyTo`, superseded by a new flight |
| All council sizes/shapes (no Cardinia hard-coding) | ✅ bbox-derived fit; verified on Cardinia, Yarra Ranges, Bayside (others by construction) |
| No unrelated layers changed | ✅ only the three `lgas-selected-*` layers added |
| Responsive stroke width | ✅ 3.5 px desktop / 2.75 px phone (style built with `isPhone()` at render) |

### Spec B — Random lines artefacts
| Requirement | Status |
|---|---|
| Root cause traced with evidence | ✅ council-name **leader hairlines** (`.lga-leader-line`) — the round-2 label fallback; confirmed by upscaled VLM analysis of the owner's screenshot (lines fanning from the CBD-cluster anchors, dashes after council labels) and by code (`src/layers/lgas/Labels.tsx`) |
| Fix removes the artefact, keeps legitimate features | ✅ hairline SVG + leader-slot fallback removed; roads/water/boundaries/CBD callout intact (the CBD callout's own short leader is the intentional marker design) |
| Clean after load/refresh/pan/zoom/select | ✅ visual + e2e (`.lga-leader-line` count 0 gate) |
| No accumulation of layers/listeners | ✅ declarative diffed style; single store→feature-state path with styledata reapply |
| Multiple councils verified | ✅ CBD view, overview, Cardinia/Yarra Ranges/Bayside views |
| Debug code removed | ✅ nothing diagnostic was committed |

### Integration with the parallel agent
The `agent/map-ui-fixes` lane had already merged a partial council selection (teal highlight, event-driven camera, `aria-pressed`, **and the same leader-line fix**). This branch **keeps** their store design (`useCouncilSelection`), their always-shown bold selected-name pill, and their leader-line removal, and **replaces** teal→blue + casing, event camera→store-driven framing camera, `aria-pressed`→`aria-current`, and adds the spec-completeness tests.

## Checks performed (all on `5766c948`)

- `tsc --noEmit` clean; `biome lint src tests scripts` clean
- **vitest: 901 passed / 2 skipped (67 files)** — includes the new council store/row/padding tests
- **Playwright chromium desktop+phone, 25 tests green:** the new council test (camera bounds, blue vertex pixels, feature-state, finder transfer, leader absence), opening floors, collision, a11y, palette, and the other lane's `map-ui` gates (incl. their own "no leader-line artifacts" test)
- Visual VLM verification: blue polygon, full framing clear of the sidebar, selected row, bold name pill, CBD view clean

Not run locally (left to CI, which runs them on push): webkit/firefox e2e projects, the full budget gate.

## Files changed (`5766c948`)

`src/map/CouncilSelection.tsx` (new) · `src/layers/lgas/index.ts` · `src/map/style.ts` · `src/map/theme.ts` · `src/map/selection.ts` + test · `src/map/cameraMove.ts` · `src/map/MapCanvas.tsx` · `src/map/MapView.tsx` · `src/features/CouncilIndex.tsx` + tests · `src/features/preview.test.tsx` · `src/design/ui.css` · `tests/e2e/overview.e2e.ts`

## Preservation status — ⚠️ BLOCKED ON CREDENTIALS

- **Push attempted repeatedly; every provided token is invalid:**
  - GitHub PAT #1 (92 chars) → `401 Bad credentials`
  - GitHub PAT #2 (91 chars; GitHub fine-grained PATs are exactly **93**) → `401 Bad credentials` — truncated in transit
  - Cloudflare token → `Invalid API Token` (code 1000) via raw API
- The commit is **not on GitHub**. Durable copies held in the sandbox:
  - git bundle of the full branch + format-patch + this report: `/home/z/.agents/urbanica-preservation/` (OSS-backed network storage that survives sandbox recycling)
  - the repo clone at `/home/z/projects/draft-65f84879-faf7-4110-a846-683f5e718182/urbanica`
  - verification screenshots in `…/shots/`

## Remaining work (next session)

1. Obtain a **valid** GitHub fine-grained token (93 characters — copy with the copy button; Contents: read+write on assadigit/Urbanica)
2. `git push origin council-selection:main` (re-fetch first; rebase if main moved again)
3. Watch CI (quality → deploy) and confirm production at urbanica.workers.dev shows the blue selection and a clean map

## Verdict

Implementation and verification **complete**; preservation **incomplete** (not on the remote) until a valid token pushes `5766c948`.

## Postscript — the push session (30 December 2026, later the same day)

The blocker resolved. A valid 93-character fine-grained PAT arrived; the
branch was rebased onto the moved `origin/main` (`5a441bcb` — the
socio-economic, measure-tools and bus-toggle merges) and pushed to main.

- The two commits became `b0c0295e` (map) and this amended docs commit;
  the rebase touched only what the finalization tables above record.
- Conflicts were exactly the two files the measure-tools round also
  changed, resolved to keep both rounds' intent:
  - `src/map/MapCanvas.tsx` — union of the imports; `buildStyle` gains
    both `phone` and `seifa`; `<CouncilSelection>` mounts after
    `<FlyToSelection>`; `<MeasureTools>` stays the topmost mount (its
    SPEC §5 "mounts last" rule).
  - `src/map/style.ts` — `StyleOptions` carries `busRoutes`, `phone`,
    `seifa`; the land stack orders the SEIFA choropleth below the picked
    council's tint, both below the locality hover/selection passes; the
    outline stack keeps casing + outline above every geographic line,
    below only a selected locality's outline.
- The verification tables above were run on the pre-rebase commits; the
  post-rebase gates (lint, tsc, vitest, build, e2e) ran again before the
  push, per the CI contract. The CI run and the production check
  (urbanica.urbanica.workers.dev: blue council selection, no leader
  lines) are recorded below.

## Final status — the push session closed (30 December 2026)

- **Pushed to main** as `eb2ec947` (map) + `fd37064b` (this report,
  amended with the postscript above). Three rebase cycles were needed —
  the parallel lanes moved main twice mid-flight (`5a441bcb` →
  `2df7b817` → `4b6fdff9`); the landed push was a fast-forward, no
  force anywhere.
- **CI run #294 (`fd37064b`) fully green**: quality (biome lint, vitest,
  tsc+vite build, lane-check) and the Cloudflare deploy both succeeded,
  verified job-by-job via the Actions API.
- **Production verified live** (urbanica.urbanica.workers.dev): the
  deployed MapCanvas chunk carries the `lgas-selected-casing` layer, and
  a real-browser smoke against production passed — the Yarra Ranges
  pick paints the boundary blue at the council's own vertex
  (pixel-sampled), the chosen row carries `aria-current`, the
  feature-state is `selected`, and the `.lga-leader-line` count is 0.
- **E2E run #273 (the six-project matrix on `fd37064b`)**: Chromium,
  WebKit and Firefox at desktop and phone sizes all green. The
  main-content budget job failed at 6257 ms (retry 6053 ms) against the
  6 s bar — but the breach pre-dates this push (the prior main push, a
  test-only commit, measured 6656/6469 ms on E2E #272), so it is not a
  council-selection regression; the drift accumulated from the morning's
  measure-tools (+7.2 KB gzip) and SEIFA merges. The subsequent
  map-detail merge (`475974c2`, E2E #280) brought the budget back under
  the bar at 5746 ms — closed by that round's optimization work.
- **Later deploys keep the council selection**: the merge's delta touches
  no council file; `CouncilSelection.tsx` stands on main and `style.ts`
  still wires the casing/outline layers. The current production bundle
  (post map-detail, `MapCanvas-Dabv5J0K.js`) still carries
  `lgas-selected-casing`.
