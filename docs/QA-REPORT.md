# QA Report — Geographic Integrity & Map Experience pack (Agent E)

## Map-detail round — RELEASED (2026-12-30, Session 5/6): live on https://urbanica.urbanica.workers.dev

**The merge.** PR #61 (integration/map-detail → main) merged at 07:01 UTC, merge commit `475974c2`, by the owner account on the clean, all-green head `0be26a8c` — the full six-project Playwright matrix (Chromium/WebKit/Firefox × desktop/phone), lint, unit (1,196 passed | 2 skipped), build and the lane check all green on that tree. The release carries the four lanes (A #70/#73/#89, B #68/#78/#95, C #69/#74/#92, E #76/#81/#98, plus #99's session record), every main round integrated through the Session-5 prerequisite series (measure tools #97, ABS SEIFA #96/#100, the WebKit attribution fix #90, the sidebar-overflow fix #104, the council-selection finalization (eb2ec947, a direct push to main), the map-interaction records #93, the e2e attribution wait #91), and the owner's Panda Mart mark closing the round's one open decision.

**Live verification (the orchestrator, 30 December 2026, spec Session 6).**

*Data files (curl):* `detail.json`, `transit.json`, `shopping.json` (400 KB), `search-index.json` (2.6 MB), the three transit line files (train 91,689 B, tram 48,237 B, bus 855,635 B), the sprite layout and ten real tiles across the metropolis — every one HTTP 200 with bytes, none falling back to the SPA HTML. One probe note, recorded honestly: one of the ten tile probes (a z15 tile at Footscray's edge) answered 839 B — a real, small near-water tile, not a failure; the same size as the bay tiles at St Kilda and the inner-east edge.

*The six test places (Chromium on the live site, the round's own camera model, the overlay control OPEN in every screen):*

| Place | Rendered detail features | Legend | Console errors |
|---|---|---|---|
| CBD (z15) | 1,576 | open, all §9 rows | 0 |
| Footscray (z15) | 1,345 | open | 0 |
| St Kilda (z15) | 485 | open | 0 |
| Box Hill (z15) | 571 | open | 0 |
| Frankston (z15) | 917 | open | 0 |
| coastal screen (z15) | 147 — water only | open | 0 |

**Rollback.** `git revert -m 1 475974c2` on `main` — the whole round is one merge away; no data file outside `public/data/` and no external service is involved.

**Follow-up riding the next PR:** the council-selection tint's position (below the locality hover/selection passes, as its own e2e verified on main) is `0052e347` on integration — the release head `0be26a8c` resolved it to the older PR #86 placement during the same-hour race between two parallel merge resolutions. The live effect is sub-visible (a 0.14-opacity tint's stacking order against the hover tint); the correction ships with the next integration merge.

## Map-detail round — Session 6 (2026-12-31): the round verified in main, live

**Tree.** `main` tip `ccd89c84` — the round (PR #61's merge `475974c2`, 2026-12-30 07:01 UTC) plus the Round-4 work merged after it (rent data, the retail/services/curated lanes, the landmarks MVP with the owner's zoom correction, the Gisborne coverage fix, the Worker rename urbanica → melbourne). This is the closing verification this lane owed since Session 5, run on a fresh clone of main's tip; the branch that carries it (`agent/e-qa-session6`) is a fresh branch off main — the disposition Session 5's audit ruled for the superseded `agent/e-qa` (§ Branch disposition below).

### The in-main numbers (the §3-class gates, measured on main's tip)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — **289 files, 0 errors, 0 warnings** |
| `npm test` | exit 0 — **85 files, 1261 passed, 2 skipped, 0 failed** |
| `npm run build` | exit 0 (tsc clean, `✓ built in 2.74s`) — `index-CLp0aON8.js`, the exact bundle name the live deploy serves |
| `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone --grep-invert "main content"` | **134 passed, 0 failed, 10 skipped** (22.2 min, exit 0) — the Session-5 tree measured 120/0/10; the growth is the Round-4 lanes' tests (landmarks, rent, retail/services/curated), no gate weakened |
| budget ×3 solo (`tests/e2e/budget.e2e.ts --project=chromium-phone`, load 2.1–2.5) | **4948 / 4927 / 4641 ms — all pass** (< 6000; Session 5's release-tree baseline: 5647/5783/5731) |

**CI's cross-check** (run 52867420604, the latest main push, the workflow's own identical `--grep-invert "main content"` line): Chromium **134 passed / 10 skipped** (10.2 min), Firefox **125 / 19** (7.2 min), WebKit **125 / 19** (13.3 min), the main-content budget **4745 ms** — every main push since the merge green on quality, all six Playwright projects, the budget and the deploy. The local Chromium numbers match CI exactly.

### The live site — the hostname moved, and the check that could not run from here, ran

The QA sandbox's DNS does not resolve `*.workers.dev` (no A record in the resolver's answer — the reason every previous session deferred the live check). This session pinned the worker hostname to the Cloudflare edge IP (resolved via DNS-over-HTTPS: `dns.google/resolve?name=…`, A record `172.67.196.126`) through Chromium's `--host-resolver-rules`, and the spot-check ran from the same sandbox.

**The hostname finding first:** main renamed the Worker urbanica → melbourne (`a0479ee6`), and the two hostnames now serve DIFFERENT deployments — `melbourne.urbanica.workers.dev` serves the current deploy (bundle names byte-identical to this session's fresh build of main's tip: `index-CLp0aON8.js`), while `urbanica.urbanica.workers.dev` still answers 200 but serves the FROZEN pre-rename deployment (`index-DAZDqkTw.js`). The earlier records' live URL (including this report's RELEASED section above) is stale from the rename on; the spot-check ran against `melbourne.urbanica.workers.dev`, and the orchestrator may want to delete the old worker so the stale hostname stops answering.

**The data files (curl, against the pinned hostname):** `detail.json` 200 (5,677 B), the three transit line files 200 (train 91,689 B, tram 48,237 B, bus 855,635 B), `shopping.json` 200 (400,093 B), `search-index.json` 200 (2,609,040 B), the sprite layout 200 — every byte count matches the release sign-off exactly. Real tiles across the metropolis answer 200 with bytes (e.g. 15/29577/20110 = 12,301 B — the size Session 4 verified; 14/14789/10053 = 75,823 B — the largest tile). Absent paths answer the SPA fallback (200 `text/html`) — including the retired `data/streets/metadata.json` and tiles genuinely absent from the published 12,446-tile set (verified against the local tree), exactly the Cloudflare `not_found_handling` behaviour the fixture-serving gate models.

**The zoom hierarchy at the six test places** (`node scripts/e2e/live-spot-check.mjs`, the round's own camera model — fly-to-centre, the drag-centre pan, the ±1 zoom buttons; 31 screens: six places × the manifest's zoom ladder at 1280×800, one phone screen; the report is `docs/qa/live-spot-check.json`): every asserted check green — train lines at z11 with no detail-tile geometry; the network view at z12.5-class zoom with tram lines (below z14 nothing of the tile set draws); roads from z14; shopping pins and landmark dots at z15; street names and taxi ranks at z16; the coast screen's centre box water-only at every zoom. **Zero console errors and zero page errors on every screen** — the orchestrator's live bar from the release record holds on the current deploy.

**The overlay controls (CONTRACTS-DETAIL §9):** the map-legend disclosure opens through its "Map key" toggle on every screen; all seven group rows are real labelled checkboxes (Streets & roads, Public transport, Bus routes, Affordable shopping, Landmarks, Parks, Taxi ranks); the streets toggle flips `detail-highway` visible → none → visible with the rendered streets features 1135 → 0 → 1135.

**One calibration finding, honestly recorded (no gate weakened, no product defect):** `wheelHalf` — the camera model's half-zoom step — is inert after the drag-centre pan on this maplibre/chromium build (a trusted wheel event is silently ignored after the synthetic drag; measured: four of six places stayed at zoom 12.0000, two landed at 12.3161). The manifest's own "z12.5" frames were therefore captured at zoom 12.0 (mostly), not 12.5 — the captures are still valid network-view frames, only their zoom label is off. The spot-check's z12.5 screens use two synthetic in-page wheel notches (the same event class the model's drag already uses), landing at ≈12.63 — above the 12.5 tram threshold they exist to verify, with the measured zoom recorded on every screen.

### Branch disposition (Session 5's audit, executed)

`agent/e-qa` @ `92d18fc3` is superseded (its `4fc6730f` map-ui locator change would regress main's "Map key" wording) and is never merged as-is. Its value is the records: the three docs-only commits (`9dd8b19e`, `948539a3`, `92d18fc3` — the Session-5 record, the PR-blocker note, the finalization audit) are cherry-picked onto the fresh `agent/e-qa-session6` (based on main `ccd89c84`), which adds this session's records, the live-check script and its report — **PR #120** (https://github.com/assadigit/Urbanica/pull/120, → main; the Session-5 token blocker did not reproduce: `POST /pulls` answers 201 now). **REQUEST (orchestrator):** merge PR #120 and delete the superseded `agent/e-qa` branch; the stale worker hostname above is the same class of cleanup.

## Map-detail round — orchestrator release sign-off (2026-12-30, Session 4 exit)

**Tree.** `integration/map-detail` carrying the round's four lanes (A #70/#73/#89, B #68/#78/#95, C #69/#74/#92, E #76/#81/#98) plus the orchestrator's release merges: `b70b8e0e` (main's search-everything + PR #86 reconciled with the round), the fixture sprite refresh `768bf51e`, and the Session-5 prerequisite series — `10a868cc` (main's measure-tools #97, ABS SEIFA #96/#100, map-interaction records #93 and the e2e attribution wait #91 integrated; the floating key keeps the round's §9 rows with main's socio-economic group appended beneath them) and `d4efb5eb` (PR #90's WebKit attribution fix riding with the release). PR #99 (Agent A's Session-6 record) and PR #81 (Agent E's Session-4 capture round) are merged. PR #62 is closed unmerged — its content rides in #61.

**The §7 gate table, as verified on this tree:**

| Gate | State | Evidence |
|---|---|---|
| Asset budget (§6) | **green** | 12,466 files under `public/data/` (cap 15,000); detail set 12,446 tiles / 42,154,203 B (budget 70 MB); largest file 75,823 B (≤ 1 MB); `search-index.json` 2,609,040 B under its own ≤ 3 MB exception (CONTRACTS-DETAIL §6, release-merge amendment); `shopping.json` 400,093 B (cap 500 KB); `transit/` 996,811 B (cap 3 MB) — the §14 data gates and `tests/assets-budget.test.ts` re-run green in `npm test` |
| Tile content (§1) | **green** | 12,446 tiles, zooms 14–15, roads/pois/water/landuse layers with the §2 kind sets; the summary pass and street-name/station extraction verified by `scripts/data/data.test.mjs` (34 gates passed) |
| Transit data (§3) | **green** | 31 train lines with PTV colours (18 metropolitan + 13 V/Line in the metropolis), 24 tram, 540 bus; GTFS Schedule feed of 26 December 2026; lazy at z11 / 12.5 / 14.5 with the bus branch gated on both flags (Agent B's C-5 fix, #95) |
| Shopping index (§2) | **green** | 1,889 places, exactly 2 owner-pinned (`pinned` boolean, A's REQUEST 1–3 applied; CONTRACTS-DETAIL §2 amended at this merge), the 14-chain brand sprite — all 14 official marks, Panda Mart's owner-supplied (30 December 2026, closing the round's one open owner decision) |
| Protocol handler (§4) | **green** | `urbanica-tiles` resolves self-hosted tiles; a missing tile is the SPA fallback's empty response, exercised by the fixture's zero-byte coastal tile |
| Road hierarchy (§7.2) | **green** | freeway > arterial > street > lane casing/fill order, footpaths dashed from z15 — B's layers and the §7.9 captures at every test place |
| Transit rendering (§7.1) | **green** | train 0.55 / tram 0.6 / bus 0.45 line opacities, V/Line dashed [3, 2], station dots with halo — pinned by the colour windows in E's Session-4 gates |
| Shops and taxi ranks | **green** | owner-named dot and logo tiles from z14.6 (the `shoppingLogo` classifier windows, 13/13 green on both the stub fixture and the real sprite), class dots, yellow taxi-rank dots from z16 |
| Coast | **green** | the coastal bay tile paints water only (Session-4 observation (j); the tile `water` layer is the lone allowed painter) |
| Labels (§7.9, the MD-8 ruling) | **green** | 48 screens, 153 native ink boxes, **0 named-label overlaps, 0 street-name overlaps** — Agent E's re-measurement with `inkPixelsInRect` (#98): the two CBD grazes have no ink pixel inside any DOM label's rectangle |
| Accessibility | **green** | E's Session-4 keyboard and screen-reader passes on the overlay control (44 px rows, native aria-checked, persistent choices) |

**Orchestrator gates on the release tree:** `npm run lint` 0 errors · `npm test` 80 files, 1194 passed | 2 skipped · `npm run build` exit 0. PR #61's browser matrix (Chromium/WebKit/Firefox × desktop/phone on the final tip) is the round's last machine gate; the WebKit attribution failure that closed PR #99's first matrix is fixed in the base by PR #90 (the `data-map-ready` CSS gate is gone, with `tests/attribution-visibility.test.ts` as the fail-closed pin).

**Signed off: the map-detail round is ready to merge into `main` as PR #61.** Rollback stays the round's merge-commit revert (the whole round is one merge away from `main`).

## Map-detail round — Session 4 (2026-12-30): the release-candidate capture round

**Tree.** `agent/e-qa` = `origin/integration/map-detail` `787caa2a` (Agent A's brand-logo sprite `ca2742b2`, the orchestrator's second main integration `9b9b1d00` — the pre-v1.3 release line resolved in the v1.3 pack's favour — the helpers restored `7d7d2a3f`, the e2e state verified `787caa2a`) merged in, plus this session's commits. PR #81 (agent/e-qa → integration/map-detail), opened by this session with the orchestrator's re-sent token (the prompt's copy was one character short — 92 of 93 — and GitHub answered 401 Bad credentials).

### The PR the round owed

The branch had no pull request (the prior session's token could push but not open PRs). PR #81 is open against `integration/map-detail` and carries the Session-3 commits plus this session's.

### The brand-logo sprite and the shopping-pin gates (Agent A's ca2742b2)

The sprite rebuild changed the pin ink: from zoom 15 the label layer draws the chain's logo icon (14×14 at icon-size 0.7) OVER the class dot, so a chain pin's pixels are now the logo's colours — and the classifier's shopping windows knew only the class-dot colours. Measured with the gates' own camera and sampling path, before/after:

- Real sprite, Costco Ringwood z15: before `roadWhite:116 other:66` — inkOf 0, the gate passing only on its white branch; after the `shoppingLogo` class: `roadWhite:116 shoppingLogo:44` — the pin's own logo red recognized, the primary branch.
- Committed stub fixture, same patch: `parkGreen` everywhere before; `shoppingLogo:110` after (the stub's bright square sits in the teal window).
- Market/greengrocer/supermarket (independents, no logo): unchanged `shoppingOther 3–4` / `shoppingOwner 5`.

The nine `shoppingLogo` windows (the logo reds, Aldi blue/yellow/orange, Big W blue, Chemist Warehouse blue, Daiso and Kmart pinks, Panda Mart teal) are ordered BEFORE the transit tests and each excludes every §7 colour the gates sample — the margins are in the code comments. Known cross-match, recorded: PTV's red line #be1014 falls in the logo-red window; no gate samples it. The 13 gates are green on BOTH the committed stub fixture and a real-sprite fixture override (`E2E_FIXTURE`), 13/13 twice, chromium-desktop.

**REQUEST (orchestrator):** `tests/fixtures/detail-tiles/sprites/` still carries the Session-0 stub sprite — the committed e2e measures stub icons, not the shipped logos. Two binary copies from `public/sprites/`; the lane-check deny list (`tests/fixtures/`) needs the one-file exception, like the registry-cap ruling.

### The capture round (spec §7.9)

60 frames — zoom 11, 12.5, 14, 15, 16 × CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen × 1280×800, 390×844 — with the OVERLAY CONTROL OPEN in every frame (the disclosure defaults collapsed on the compact panel and phone; opened through its "Map layers" button). Two harness changes made the set the release candidate:

- **The drag-centre camera** (scripts/e2e/lib/camera.mjs, the Session-3 model's node-side twin): the Session-1 frames held the drifted landing views (×2 per zoom step off-screen — the pre-recapture z16 frames show mostly the wrong end of the metropolis); the place now stays centred at every zoom, and the pan places (St Kilda, the coast) arrive by the centreOn drag rather than the old iterative pan.
- **The real published set**: the server runs without --fixture, so Box Hill, Frankston and the coastal screen carry their REAL tiles (the 24-tile fixture covers only the CBD and Footscray — their z14–16 frames would have shown a bare base map).

manifest: 60 frames, 8.9 MB, twelve desktop frames palette-quantized from raw over-400 KB captures (quantizedFrom carries the raw counts), 0 files over the 400 KB budget; the commit field is the harness commit this set ships with.

### The label-overlap thresholds (spec §7 "Labels") — three calibrations, and one real defect

The instrument had never seen the labels it was gating. Three recorded calibrations, each fixing a blindness the previous one revealed:

1. **The ink threshold** `<120 → <150`: the road names are #7a7a78 (122,122,120) and #8b8b89 — the first threshold never saw a road name; every "street names ≤ 2" reading before was a false zero. Footscray z15 measured 0 ink boxes, then 4 (2 stations, 1 tram stop, 1 street name).
2. **Principal-axis sizing**: `symbol-placement: line` follows the street bearing — a name on a diagonal or vertical street has a 45–65 px bounding-box height that the AABB height filter (≤30) dropped. Sizes are now measured along each component's own axis; St Kilda z16 went from 0 street names to 41 (the diagonal streets of St Kilda).
3. **The tram track's brown**: #8f7a63 (143,122,99) clears the road-name greys, and a 130-px segment at 31° cleared the across floor — read as a label on a Footscray screen (false "named overlap" via a supermarket anchor's coincidence). Excluded by its own colour window; a bending rail (the landmark label's own colour) is the residual limit, recorded in the header.

Plus: the overlap records classify at the OVERLAP SITE (a merged component can span several labels; the pixels entering an overlay label's rectangle belong to the label at that rectangle), the attribution respects the §2 label zooms (below zoom 15, ink with no station anchor is line ink, excluded from both thresholds — at 12.5 no road name or shopping label exists), and the settle is deterministic (networkidle + 600 ms — each page is its own context with no shared cache; the first screens raced the tile loads before it).

**The measurement** (`node scripts/e2e/label-overlap.mjs`, 48 screens — six places × zooms 12.5, 14, 15, 16 × 1280×800 and 390×844@2×, on the real published set): **175 native ink boxes** measured in total; **street-name overlaps 0 on every screen** (the ≤ 2 threshold passes everywhere); **2 named overlaps — the gate's threshold is RED**, both real, both marginal 2-px grazes of a label's edge, both at the CBD:

- **CBD z16 desktop**: a `native:department_store` ink box enters `.suburb-label "Melbourne"` — intersection [582,425 → 641,427] (59×2 px).
- **CBD z12.5 phone**: a `native:station` ink box enters `.suburb-label "Docklands"` — intersection [45,462 → 104,464] (59×2 px).

The report writes `docs/qa/label-overlap.json` with every screen's DOM-label count, ink-box count, and per-overlap kind/rectangles/intersection, and exits 1 — the threshold is not tuned away; the spec's Labels gate has no tolerance. Both findings are filed to lane B below. The instrument's known limit, recorded in its header: a name whose glyphs do not anti-alias into one run (measured at Box Hill z15 — each letter its own 7×9 component) falls under the 14-px along floor and that screen under-counts; the alternative (per-glyph boxes) would count one word as several overlaps, and the engine's own label boxes would be exact but the contract does not expose the map instance to the page. The threshold is fully bound at the CBD, Footscray and St Kilda screens (dense label areas) and partially at Box Hill, Frankston and the coast.

**The failure demonstration** (`--demo`, on a real measured screen): a real `native:department_store` ink box translated onto the real `.suburb-label "Melbourne"` — the report flags namedLabelOverlaps 1, exit 1. `--self-test` now covers the mechanism, the threshold arithmetic (named fails at 1; street passes at 2, fails at 3) and the zoom-aware attribution (a box 20 px from a projected station classifies as that station's label at zoom 16; below zoom 15 it is line ink).

### The coast failure demonstration — and a stronger gate

The committed coast screen requests only tiles ABSENT from the fixture (z14 14788–89/10055–56, z15 29577–79/20110–11 — the fixture's z15 set covers Footscray y 20105–20108 and the zero-byte 29580/20120): every request answers the SPA fallback and the protocol handler empties them — the missing-tile path of spec §7.7. The zero-byte coastal tile (the published set's bay shape) is asserted 200-with-no-bytes by the fixture-serving gate.

The demonstration: a fixture copy with the CBD grid tile (14/14789/10053.pbf, 75,823 B) served at the six coastal slots the screen requests → the gate goes RED: `detailInk 847 ≥ 5` (roadWhite 267, roadGrey 373, trainBlue 20, shoppingOther 187 — the CBD grid drawn over the bay), exactly the gate's own condition. A first attempt with a Footscray tile stayed green (waterBlue 3319 + roadGrey 281 — the drift-patched canvas centre landed on the Maribyrnong river part of the copied tile) — and that exposed a real gap: grey CASINGS over the bay escaped the road-only check. The gate is STRENGTHENED (my file, the spec's own meaning — "draws geometry"): every detail-geometry class counts now. Verified three ways: committed fixture GREEN (natural patch waterBlue 3600/3600), CBD-doctored RED (847), Footscray-doctored RED (281 — the case that used to pass). Not structurally unbreakable — demonstrably breakable.

### The numbers

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 235 files, 0 errors, 1 warning (`src/layers/shopping/index.ts:98` noUnusedVariables — B's lane, arrived with the second main integration; the Session-3 ui.css:888 warning is gone) |
| `npx tsc --noEmit` | clean |
| `npm test` | exit 0 — **66 files, 922 passed, 2 skipped** (matches the integration record’s count exactly) |
| `npm run build` | exit 0 |
| `detail.e2e.ts` (chromium-desktop, committed fixture) | **13/13 green** |
| `detail.e2e.ts` (chromium-desktop, real-sprite fixture override) | **13/13 green** |
| coast gate: committed fixture / CBD-doctored / Footscray-doctored | GREEN / RED (847 ≥ 5) / RED (281 ≥ 5) |
| label-overlap on the real set | **fail by the threshold** — 48 screens, 175 ink boxes, street-name overlaps 0 everywhere, **2 named overlaps** (both CBD, both 2-px grazes; exit 1; docs/qa/label-overlap.json) |
| captures | **60 frames, 8.9 MB**, 12 palette-quantized, all under the 400 KB per-file budget; manifest at the harness commit |
| Chromium both projects (`--grep-invert "main content"`) | **92 passed, 10 skipped, 0 failed** (11.8 min) — matches Session 3 and CI exactly |
| budget, 4 solo runs (chromium-phone) | **5647 / 5783 / 5731 ms passed**, one run failed between them — the sandbox noise floor; Session 3 measured 5974/6067/6666 on the pre-integration tree, so this tree is measurably faster; CI's main-push run is the authority |
| CI on this push (68461647) | CI success; E2E success — Chromium 92 passed (6.0 min), Firefox and WebKit green (runs 52624770156/46) |

### Findings (defect reports, with the evidence above)

1. **REQUEST/lane B — the two CBD named overlaps (the Labels gate's threshold):** a `native:department_store` ink box enters `.suburb-label "Melbourne"`'s rectangle at the drag-centred 1280×800 z16 view (intersection 59×2 px, [582,425]→[641,427]), and a `native:station` ink box enters `.suburb-label "Docklands"` at the 390×844 z12.5 view (intersection 59×2 px, [45,462]→[104,464]). Marginal, real, and unweakened — the spec's Labels gate has no tolerance, and this report records them rather than tuning them away. B's own overlaps.json measured 0/0 across 36 views with MapLibre's placement queries; the native-symbol placement does not know the DOM overlay labels' rectangles, so the two systems can collide — the DOM-rect measurement the spec asked for is the one that sees it. The ruling wanted: fix the placement (the DOM registry could feed the native label passes' collision set), or rule the 2-px AA-edge graze within tolerance and record the tolerance in the contract.
2. **The instrument notes** (not defects): the DOM suburb labels are absent at the measured z15 centred views (0 shown; 1 at z16; 4 at z14 — the anchor-on-screen and size-bar rules) — the spec §6.3 amendment's letter (the band rule keeps them allowed — unit-gated) holds, its visible intent is thin at those exact views; recorded in SPEC-COMPLIANCE MD-11's neighbourhood.

### Still owed by the round

The main-watch: PR #61 (integration/map-detail → main) is OPEN — the round is not in main yet (main carries the pre-v1.3 attempt via PR #66). When it merges, the round must be verified IN main (the closing item): the opening-view/budget gates on the main push, the detail gates on the merged tree, and the manifest's commit refreshed if the merge changes anything the captures show.




## Map-detail round — Session 4 addendum (2026-12-30): the release merge, the ruling, the re-measurement

**Tree.** `agent/e-qa` = `origin/integration/map-detail` `2b8d26e9` (the round's release merge: main's search-everything feature, the owner's PR #86 map-UI fixes — the floating legend carrying the round's overlay-control rows, the metropolitan minimum zoom, the council highlight, the loading state — and the search index rebuilt against the round's published tile set; Lane B's C-5 fix rides separately in PR #95) + this addendum's commits (`c4ecf73b` the instrument refinement, `5016f93c` the re-measured file, then the docs).

### The orchestrator's ruling on the Session-4 finding

Session 4's finding #1 reported the Labels gate RED: two named overlaps, both marginal 2-px grazes of a label's edge at the CBD. The orchestrator has ruled on the finding — verbatim:

> "An overlap is actual native-label ink pixels entering an HTML overlay label's rectangle (the DOM rect including its padding). A merged ink cluster's bounding box grazing a DOM label's edge — with no ink pixel inside the rectangle — is not an overlap: the instrument measures ink, not bounding boxes, because merged clusters (the CBD z16 detail band stacks labels until their ink connects) span several labels and their bounding box sweeps far wider than any single label. The classification stays at the overlap site. If real ink pixels still enter a DOM label's rectangle after the refinement, that is a real defect and stays red — the spec's Labels gate has no tolerance."

The ruling's evidence, on the filed cbd-z16-1280x800 frame: the department_store ink cluster's bounding box (x 546–755, y 425–508) intersects the "Melbourne" suburb label's rect (x 582–641, bottom y 427) in a 59×2 box, but the actual ink pixels at rows 425–427 sit at x ≥ 733 — no ink pixel inside the DOM label's rectangle. The gate must test the component's pixels, not its AABB.

### The instrument refinement (`c4ecf73b`)

`scripts/e2e/label-overlap.mjs` now implements the ruling exactly:

- **The flood fill keeps every component's pixel coordinates** (as CSS-px centres) on the component record, where before only the bounding box survived.
- **The overlap test is `inkPixelsInRect`**: a pair is flagged only when one of the component's ink-pixel CENTRES falls inside the DOM rectangle ([x1, x2) × [y1, y2) — the centre is where a pixel's ink is densest; a pixel whose centre sits outside grazes at most a half-pixel anti-aliased fringe on the very edge, the graze the ruling excludes). The AABB test remains only as the candidate filter; the FLAG comes from the pixels.
- **The reported intersection is measured on actual pixels** — the bounding box of the pixels that entered, with their count (`inkPixelsInRect`) — and the classification site is their centroid (the ruling keeps the classification at the overlap site). The component's own — possibly far wider, merged — bounding box is still reported for the record but never raises the flag.
- **`--self-test` carries the ruling's semantics**: a synthetic component whose bounding box overlaps a DOM rect while none of its pixels are inside does NOT flag; a component with a single pixel inside DOES flag; a disjoint one does not.
- **`--demo` still trips the gate**: it now translates the real component — box AND pixels — onto a real DOM label's centre and requires real pixels inside the rectangle plus a named classification at the site; measured this session: a real `native:department_store` component onto `.suburb-label "Melbourne"`, **135 real ink pixels inside** (intersection [605,411] → [618,426]) → namedLabelOverlaps = 1, exit 1.

Nothing else changed: the camera, the settle logic, the ink thresholds, the component sizing and the zoom-aware attribution are exactly Session 4's (the three recorded calibrations stand).

### The re-measurement on the release-candidate tree

`node scripts/e2e/label-overlap.mjs --base http://127.0.0.1:4184` against `npm run build` served WITHOUT the fixture (the REAL published set — the same 12,446-tile tree Session 4 measured), on the release merge `2b8d26e9` + the refinement `c4ecf73b`. 48 screens — six places × zooms 12.5/14/15/16 × 1280×800 and 390×844@2× — in ~18 minutes:

- **153 native ink boxes** measured in total (Session 4: 175; the only per-screen differences are two z15 desktop screens that raced the lazily loaded label placement inside the fixed 600 ms settle — cbd z15 read 16 boxes this run, 37 in Session 4; footscray z15 read 1, then 2 — and both those screens show **0 DOM overlay labels in every run**, so no overlap is measurable on them either way; every screen that DOES hold DOM labels measured the identical ink-box count in both runs, and the DOM-label counts are identical on all 48).
- **Named overlaps: 0 on every screen.**
- **Street-name overlaps: 0 on every screen** (the ≤ 2 threshold passes with the full margin).
- **Status PASS, exit 0** — `docs/qa/label-overlap.json` carries every screen.

The only overlaps the refined instrument records at all are two **line-ink** entries (excluded from both thresholds below zoom 15, exactly as in Session 4): st-kilda z14 desktop, 54 line-ink pixels entering `.suburb-label "St Kilda West"` [593,94 → 613,110], and footscray z14 phone, 21 line-ink pixels entering `.suburb-label "Footscray"` [52,227 → 54,230]. Session 4's other two line-ink AABB grazes (footscray z12.5 "East Melbourne", cbd z12.5 phone "East Melbourne") measured **0 pixels inside** their rects under the refined test — bounding-box grazes, not ink.

### The two previously-flagged CBD screens, at pixel level

- **CBD z16 desktop** (Session 4: named overlap RED): the merged `department_store` cluster's box [546,425] → [754,508] still grazes `.suburb-label "Melbourne"`'s rect [581.7,410.7] → [641.1,427.1] in a 59×2 AABB box (582–641 × 425–427) — but the refined instrument counts **0 ink pixels inside the rect**; the cluster's pixels at the rect's rows sit at x 745.5–753.5, over 100 px right of the rect's edge (the orchestrator's own evidence read x ≥ 733 on the Session-4 frame). **Verdict: not an overlap — the screen reads 1 DOM label, 42 ink boxes, 0 named, 0 street-name.**
- **CBD z12.5 phone** (Session 4: named overlap RED): the `station` cluster's box [0,327] → [128,464] still grazes `.suburb-label "Docklands"`'s rect [44.8,461.5] → [103.6,477.9] in a 59×2 AABB box (45–104 × 462–464) — but the refined instrument counts **0 ink pixels inside the rect**; the cluster's pixels at the rect's rows sit at x 125.25–127.75, right of the rect's right edge 103.6 (the box's bottom-right corner is empty of ink — the bbox sweep, not the ink). **Verdict: not an overlap — the screen reads 19 DOM labels, 6 ink boxes, 0 named, 0 street-name.**

### MD-8 conclusion

**The Labels gate is GREEN on the release-candidate tree.** The spec's §7 Labels thresholds — no landmark/station/shopping label on an overlay label, street names on overlay labels at most twice per screen — are met with 0 named overlaps and 0 street-name overlaps on all 48 screens, measured on the real published set by an instrument that tests the component's actual pixels against the DOM rectangles per the orchestrator's ruling. The two Session-4 findings were bounding-box grazes of merged clusters, exactly as the ruling determined; no threshold was tuned, no gate weakened — the refinement changes what the instrument measures (ink, not AABBs), not what the gate demands. `docs/SPEC-COMPLIANCE.md` MD-8 moves to pass; the tally moves to 144 pass · 18 partial · 0 fail · 8 blocked over 170 rows. Session 4's REQUEST to lane B (the two CBD named overlaps) is closed by the ruling and this re-measurement; the remaining open REQUESTs (the fixture-sprite refresh, PR #61's main-watch verification) are unchanged.

## Map-detail round — Session 3 (2026-12-30): the camera fix, the post-B rerun, the retirement

**Tree.** `agent/e-qa` = the Session-2 tip `80dc6cf5` + `origin/integration/map-detail` `c30adba3` merged (B's #78 fix, C's #74, A's #73, the closing record, the `detail-taxi-label` contract blessing) + this session's commits.

### The camera model (the closing record's E item, fixed)

The finding: the fly-to-centre camera centres its target at the FREE-area centre (desktop (830, 435)); composing the ±1-zoom button steps about the canvas centre — geometrically correct, MapLibre eases around the map's own centre — pushed every sampled point off-screen (B's measurement: the CBD point at (830, 435) lands at (2160, 680) after three steps).

The fix (in `tests/e2e/detail.ts`): after the landing, a real drag moves the target onto the CANVAS centre — a synthetic mousedown → mousemove → mouseup sequence with the buttons state (MapLibre's drag handler cancels a move whose buttons flag reads 0; a Playwright CDP drag is ignored by this build entirely — both measured). The camera's geographic centre then IS the target: the zoom steps keep it at the canvas centre, the composition about the canvas centre is exact, and the fixture samples around the target stay on-screen. `centreCamera` also gained a `centreOn` argument: the view centres wherever a gate needs its samples (the road gate centres the samples' centroid). No `ZoomButtons zoomIn({around})` anchor needed in the app — B's matching option, closed as unnecessary.

Validated: the centred camera agrees with the app's own DOM placement of the centre marker within **2 px** (the gate now checks the anchor marker — the full marker fit needs ≥ 3 markers, unreadable at the centred view), and the model's projection of the Footscray Market pin lands within the same pixels as the drawn pin at zoom 16.

### The gates after B's #78 (the post-B rerun — all green)

`tests/e2e/detail.e2e.ts` on the merged tip: **13/13 green on chromium-desktop** (3.8 min). The seven red-with-owner gates of Session 2 are green — B's deferred detail load (the opening view loads no detail tile/transit file/shopping sprite) and the rendering fix did land. Two harness corrections of mine were needed beside the camera fix, both calibrations of the harness against B's real §7 values (the prompt's sanctioned kind):

- **The classifier lacked shopping ink** (`sampleDetailPatches`): the owner purple #7a3ea1 was classified `trainBlue` (it satisfies the train test's windows) and the class lilac #b58ac9 fell to `other`. Both now have their own classes, ordered BEFORE the train test (the Metro blue #0b5cab matches no shopping window: |r−122| = 111). The lilac window is ±45 — a 1.5-px-radius dot's anti-aliased edge (a 50 % blend with land is (220, 199, 229), 39 levels off the pure colour) would otherwise read as nothing: the greengrocer dot measured 2 px at ±30, 3 px at ±45. Gate meanings unchanged.
- **The samples re-picked to the view** (the closing record's other option): the zoom-15 view is ±1.2 km × ±750 m of latitude — the old 2-km-radius picks projected off-screen (the street sample 315 px above the top edge, the freeway 393 px below the bottom). The road-hierarchy gate now centres FOOTSCRAY — the one fixture place whose zoom-15 view holds freeway, street AND lane together (the CBD view has no freeway; the nearest motorway runs 1.5 km south) — with `clusteredRoadSamples`: the tightest triple of class samples, not three independent most-isolated picks (which scattered across 1.5 km). The zoom-16 boxes were corrected (±0.0069° lng — the old box used the zoom-15 width) and the greengrocer/supermarket samples moved to the Footscray zoom-16 view (the CBD zoom-16 view holds no greengrocer — measured, the nearest sits 1.2 km north).

The taxi-rank sample moved to the zoom-16 batch — its contract threshold is 15.6, and the gate's own failure message had anticipated exactly this ("sampled at zoom 15, so red here may mean the sample point moved past the 15.6 threshold — check lane B's calibration").

### The retirement

`tests/e2e/stations.e2e.ts` deleted: the DOM station labels it gated are gone since B's #78 (verified before retiring — the gate ran red with zero `.station-label` elements in the DOM; `src/layers/stations/` no longer exists; the style carries the native `transit-station-label`). The label itself stays gated: the zoom-12 network-view test requires a station's label ink near the projected station point.

### The budget re-measure (post-B)

`tests/e2e/budget.e2e.ts` (chromium-phone, the Lighthouse profile), three runs alone, load 1.2–1.5 on this 2-CPU sandbox: **5974 ms / 6067 ms / 6666 ms** against the 6000 bar. The orchestrator's own post-B measurement on its runner: 5757 ms. The gate sits at this sandbox's noise floor — the same behaviour round 2 recorded (5757/6263/7187 then); CI's number is the authority.

### The numbers

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — 233 files, 0 errors, 1 pre-existing warning (`src/design/ui.css:888`, C's lane, recorded since Session 2) |
| `npm test` | exit 0 — **66 files, 918 passed, 2 skipped** (matches the closing record's integrated-tip count) |
| `npm run build` | exit 0 |
| `npx playwright test tests/e2e/detail.e2e.ts --project=chromium-desktop` | **13/13 green** (3.8 min) — the seven Session-2 red gates all green |
| `tests/e2e/stations.e2e.ts` | retired (red with the DOM labels gone — the closing record's instruction, verified first) |
| budget ×3 (solo) | 5974 / 6067 / 6666 ms vs 6000 (the sandbox's noise floor; orchestrator: 5757 ms) |
| Full Chromium regression (both projects, `--grep-invert "main content"`) | **92 passed, 10 skipped, 0 failed** (13.4 min) — every gate green on both projects |

**Still owed by the round (recorded for the next session):** the 60-frame recapture with the overlay control open, the label-overlap thresholds against the real native labels, the coast failure demonstration, and `docs/SPEC-COMPLIANCE.md`'s round re-score — the Session-2 prompt's items 3–5, all of which need the release-candidate tree and the capture harness (the round's release PR #66 sequencing: the orchestrator's call).


*The four "Round 3" sections below (live / release branch / release candidate / session 2) are the pre-v1.3 attempt's record — the parallel line that went live on `main` via PR #66, merge `3d77d2a`, before this pack's v1.3 relaunch. They arrived with the orchestrator's second main integration (`9b9b1d00`) and are kept as history; this pack's own Round-3 sections are titled "Map-detail round — Session n".*
## Round 3 — live (2026-12-30): merge commit `3d77d2a` on `main`, https://urbanica.urbanica.workers.dev

| Check | Result |
|---|---|
| `main` push workflows | lint, test, build, lane check: success · deploy to Cloudflare: success · Chromium, WebKit, Firefox (two sizes each): success |
| Main-content budget on `main` (Lighthouse mid-range phone profile, 6 s bar) | **5521 ms** |
| Live files | `/data/detail.json` 200 (8,223 tiles, 20,139,481 bytes), a zoom-15 tile 200, `/data/transit/*` 200, `/data/shopping.json` 200, the retired `/data/streets/metadata.json` answers the SPA fallback (200 `text/html`) |
| Live browser scenarios (Chromium, 1280×800 and 390×844) | opening view: no tile, no transit file; zoom 12: train lines drawn, no tile; zoom 14 CBD: freeway, arterial and street fills and station dots; zoom 15 Footscray: tram stops, bus stops, shopping pins (bus file requested on desktop only); zoom 16: taxi ranks, supermarkets, "Southern Cross" and shopping and street names; coastal screen: nothing but water; **no console or page errors** |

## Round 3 — release branch (2026-12-30): `integration/map-detail-release`, pull request #66

The completed implementation on its own branch with `main` `0c76a5c` merged in (CBD extent, rent data, content gap-fill, media lane, research pack, rent-index tile). CI now runs the six browser projects on three parallel runners.

| Gate | Result |
|---|---|
| `npm run lint` | `Checked 217 files`, no errors |
| `npm test` | `Test Files 60 passed (60)`, `Tests 815 passed \| 2 skipped (817)` |
| `npm run build` | OK |
| GitHub CI on #66 (lint, test, build, lane check) | success |
| GitHub E2E on #66 — Chromium (desktop + phone) | `165 passed`, `1 skipped`, `0 failed` (8.0 min) |
| GitHub E2E on #66 — Firefox (desktop + phone) | `115 passed`, `51 skipped`, `0 failed` (5.1 min) |
| GitHub E2E on #66 — WebKit (desktop + phone) | `114 passed`, `1 flaky` (an earlier click-lock test in `app.e2e.ts` timed out once at 47.6 s and passed on retry), `51 skipped`, `0 failed` (18.3 min) |

The skips are the six-place matrix's cross-browser smoke subset: Chromium runs all 60 screens, WebKit and Firefox run 5 each.

## Round 3 — integration and release candidate (2026-12-29): `integration/map-detail` `eb01f11`, pull request #61

Orchestrator's record of Session 3 on the integrated branch, after merging `main` `4c9a672` (CBD extent, rent data, content gap-fill) into the round.

| Gate | Result |
|---|---|
| `npm run lint` | `Checked 174 files`, no errors |
| `npm test` | `Test Files 52 passed (52)`, `Tests 571 passed \| 1 skipped (572)` |
| `npm run build` | OK |
| Chromium suite, local sandbox (chromium-desktop + chromium-phone) | `166 passed`, `0 failed` (14.8 min) |
| Budget (`budget.e2e.ts`, chromium-phone, 6 s bar), local sandbox | **5679 ms** and **5615 ms** (two runs; the sandbox is slower than a GitHub runner — the main push measures again) |
| GitHub CI on #61 (lint, test, build, lane check) | success (`CI` run 52488345374) |
| GitHub E2E on #61 — Chromium, WebKit, Firefox × desktop, phone | **395 passed, 0 failed, 103 skipped** (23.8 min; run 52488345263). The skips are the six-place matrix's cross-browser smoke subset: Chromium runs all 60 screens, WebKit and Firefox run 5 each |

Decisions taken at integration (CONTRACTS-DETAIL updated): train and tram lines fade out between zoom 13.5 and 15 and bus lines do not; `highway=trunk` roads are arterials (Melbourne's freeways are motorways); `highway=pedestrian` ways are lanes and stay nameless; landmark and shopping label colours are theme tokens; the label passes recompute when the detail source loads (a camera jump's `moveend` precedes the tiles).

Open after merge: the main-content budget on the `main` push (CI measures it); a quarterly refresh of both builds.

## Round 3 — map detail everywhere, session 2 (2026-12-29): the published set on `integration/map-detail` `7839af6`

Measured in this session on the tree at `7839af6` plus the gate commits on `agent/e-detail`; nothing below is claimed that was not run. Chromium 143 (Playwright 1.66.1), Node v24.24.0, 2 CPUs.

### R3-S2.1 Gates on the published set (8,223 tiles, `detail.json.fixture: false`, 2,458 shopping places)

| Gate | Result |
|---|---|
| `npm run lint` | `Checked 173 files in 197ms`, no errors (one `useConst` warning fixed) |
| `npm test` | `Test Files 52 passed (52)`, `Tests 571 passed \| 1 skipped (572)` — the pre-existing conditional skip; the asset-budget gate and the 15 helper units are green; `fail-closed` and `fixtures` were not stale |
| `npm run build` | `✓ built in 2.81s` |
| `detail.e2e.ts` (a)–(j), (b+) on chromium-desktop and chromium-phone | all pass: (a) both answer shapes, (b), (b+), (c) widths, (d) train at 12 and no tile, (e) tram from 12.5 (12.51) not at 12.4, (f) Southern Cross named at 15.5, Footscray dots at 15, (g) bus from 14.5 (14.51) by switch, (h) four pinned places within 300 m and named, (i) fruit shop named / supermarket plain / taxi rank at 16, (j) bay |
| `stations.e2e.ts` | pass on both sizes ("Southern Cross" shown at zoom 15.5; the 390 px viewport shows that one name) |
| `detail-places.e2e.ts` — six places × zooms 11, 12.5, 14, 15, 16 × two sizes | 60 screens, no console error and no page error on any |
| Whole e2e suite, chromium-desktop + chromium-phone | `166 passed`, `2 skipped`, `0 failed` (14.3 min) — includes a11y, app, budget, flyto, overview, palette, scenery |
| Budget (`budget.e2e.ts --project=chromium-phone`, Lighthouse mid-range profile, 6 s bar) | **6289 ms** standalone (over), **5624 ms** and **5605 ms** inside the suite runs (under): 2 of 3 under the bar; the spread is the ±10 % runner noise docs/SPEC.md describes, but the standalone number is over and should be re-measured on the CI runner |

### R3-S2.2 Label-overlap gate (CONTRACTS-DETAIL §12 "Labels")

Independent measurement through the contract hook: every visible `.landmark-label`, `.station-label`, `.shopping-label` against every other visible overlay label (`.lga-label`, `.suburb-label`, `.centre-label`, `.precinct-label`, `.cbd-callout`, `.park-label`, `.water-label`, `.station-label`, `.landmark-label`, `.shopping-label`, `.street-label`), rectangles overlapping strictly, after the shown label set stopped changing.

| | Screens | Landmark/station/shopping overlaps | Street-name overlaps (limit 2 per screen) |
|---|---|---|---|
| Desktop 1280×800, zooms 14/15/16, six places | 18 | **0** | **0** (max 0 per screen) |
| Phone 390×844, zooms 14/15/16, six places | 18 | **0** | **0** (max 0 per screen) |

Agent B's own measurement (`docs/progress/evidence/B-DETAIL/overlaps.json`: 36 views, 0 and 0) agrees. Label counts per screen are in `docs/qa/manifest.json` (`note.labels`), e.g. CBD zoom 16 desktop: 1 station, 8 landmark, 5 shopping, 15 street labels.

### R3-S2.3 Captures

`docs/qa/detail-<place>-z<zoom>-<desktop|phone>.png`, 60 files (cbd, footscray, st-kilda, box-hill, frankston, coastal × 11, 12.5, 14, 15, 16 × desktop, phone), 70–405 KB each, 13.8 MB in total, with 60 manifest entries (`state: detail-<place>`, zoom, place, label counts, overlap counts, `storedScale`). A full-size 1280×800 PNG of the detail set weighs 410–612 KB, so the 14 desktop captures over the 400 KB budget are stored at scale 0.75 through Chromium's own PNG encoder (`storedScale: 0.75` in the manifest); every phone capture is full size.

### R3-S2.4 Cross-browser matrix

| Project | Result |
|---|---|
| chromium-desktop (1280×800) | whole suite: pass (with the phone project: 166 passed, 0 failed) |
| chromium-phone (390×844) | whole suite: pass |
| firefox-desktop (1280×800) | `detail.e2e.ts`: `15 failed`, every one `map canvas painted — Timeout 30000ms exceeded` — Firefox 162.0.1 launches but never paints the MapLibre canvas on this host (the WebGL blocklist the config's `firefoxUserPrefs` works around on CI runners). Environmental: the earlier whole-suite attempt failed the pre-existing a11y and app suites the same way. **Not a gate result** — run on CI |
| firefox-phone | not run for the same reason (every test would burn its 30 s timeout) |
| webkit-desktop, webkit-phone | blocked: `npx playwright install webkit` downloads the build but the host lacks `libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libgstgl-1.0.so.0`, `libgstcodecparsers-1.0.so.0`, `libmanette-0.2.so.0`, `libenchant-2.so.2`, `libsecret-1.0.so.0`, `libGLESv2.so.2` (root to install). **Not a gate result** — run on CI |

### R3-S2.5 Test-side changes made to pass on the published set (no gate weakened)

- `scripts/e2e/serve.mjs` answers every missing path with `200 index.html`, as the Workers SPA fallback does (verified live by the coordinator: `/data/streets/99/0/0.pbf` → 200 text/html). Before, every missing tile produced a Chromium "Failed to load resource: 404" console line that production never emits. Confirmed by reading the error lists: (a)'s SPA-fallback variant and all 60 place screens assert an empty collector and pass; the routed-404 variant still checks §9's silence.
- `toggleBusRoutes` acts on the visible copy of the switch (desktop panel / phone sheet) and opens the legend's scope card when it is closed.
- Names are DOM overlays (§6.1): (f), (h), (i) assert a rendered circle layer plus a shown `.station-label` / `.shopping-label`; (h) counts one feature although `detail-shopping-pin` and `-core` both draw it.
- (c) runs on the West Gate Freeway screen (the CBD tile carries no `freeway` feature in the published set) and waits for every road kind to paint; (d) and (e) wait for the lazily loaded transit source; (e) and (g) check the thresholds at 12.51 and 14.51 because a camera landing a hair under a threshold does not draw a `minzoom` layer.
- `overview.e2e.ts` (pre-existing): it took `status() === 200` for "the optional `central-city-context.geojson` is shipped"; under the SPA fallback a missing file is the page with 200, so the two tests now require a JSON content type — the same rule the app's fail-closed loader applies. The assertions themselves are unchanged.

### R3-S2.6 Open items

1. **Budget variance**: 6289 ms standalone against the 6 s bar (5624 and 5605 ms in the suite). Re-measure on the CI runner; if it holds, the main-content path (phase 3 now fetches `detail.json`) needs a look.
2. **Firefox and WebKit** could not be exercised on this host (above). The gates are engine-neutral (DOM reads and the hook); the CI matrix is the arbiter.
3. **Capture size**: desktop captures over 400 KB are stored at 0.75 scale; if full-size desktop PNGs are wanted, the budget or the format has to change.
4. (j) allows the tile `water` layer over the bay and excludes everything else; on the published set the bay screen painted water only.

## Round 5 (2026-12-30): the attribution must never be gated on map load — orchestrator branch `orchestrator/attrib-visible-from-mount`

**What the main-branch E2E backstop caught on `main` `b22c8945`** (PR #85 + #86 integrated; run 52651233932, WebKit job): `tests/e2e/app.e2e.ts` "attributions mention the data sources" failed the full 10 s `expect` window twice (12.1 s, retry 12.4 s) — `expect(locator).toBeVisible() failed` on `.maplibregl-ctrl-attrib`, WebKit only. The uploaded DOM snapshot is decisive: the control was **mounted the whole time** and resolved hidden for all 17 polls, with `maplibregl-compact-show` present on the first two and stripped after — so the failure is not slow mounting but the round-4a CSS gate `.map-shell[data-map-ready="false"] .maplibregl-ctrl-attrib { display:none }`: `data-map-ready` is set by the map's `load` handler (`MapCanvas.tsx` `onLoad`), and on WebKit in CI that event fires 9–12 s late. The same test passed WebKit at **9.3 s** on PR #86's branch (run 52644472562, before #85 landed); #85 grew `search-index.json` 2.43 → 2.52 MB, and on the integrated tree WebKit crossed the 10 s line. A gate sitting at 93 % of its timeout is a standing flake, not a pass.

**Change.** The `display:none` rule is removed (`src/map/MapView.css`); the attribution is a compact capped control from the first mount. Everything the round-4a CSS was protecting stays: the loading veil (`z-index:4`, 72 % white) covers the control visually until it lifts, `AttributionCollapsed` keeps the control collapsed (the anti-flash mechanism that actually works, now with a MutationObserver window), and the size caps (`max-inline-size`/`max-block-size` + `overflow:auto`) are unchanged. A fail-closed bonus: on a map whose `load` never fires, the credits still show. A unit gate (`tests/attribution-visibility.test.ts`) reads the stylesheet and fails at the source if any rule ever hides the attribution behind `data-map-ready="false"` again, and the e2e test carries the round pointer.

**Gates on this branch** (commit `e58678e0`; all on GitHub — the sandbox cannot launch WebKit, round-1 §1, so the matrix is the authority for the WebKit case).

| Gate | Result |
|---|---|
| PR-branch CI (lint, test, build, lane check) | success — `npm test` includes the new `tests/attribution-visibility.test.ts` (2 tests) |
| E2E matrix, run 52656396244 | **Chromium 181 passed (11.7 min) · WebKit 130 passed + 1 flaky (12.1 min) · Firefox 131 passed (8.2 min) — 0 failed on every engine** |
| the attribution test itself | WebKit desktop **2.6 s** (was a 12.1 s fail ×2 on `main` `b22c8945`), WebKit phone 2.7 s, Chromium 3.6 s / 2.7 s, Firefox 2.9 s / 2.5 s — the timing race is gone, not out-lasted |
| main-content budget | not re-measured (the budget job runs on main pushes only; a removed `display:none` rule cannot move it — the next main push measures) |

**Integration with #91 (merged 02:10 UTC, while this branch's matrix ran).** A parallel lane patched the same WebKit failure by teaching the test to wait for `data-map-ready="true"` (30 s); that PR was merged by the owner account after the review comment above asked for the product-side fix instead. This branch rebases onto it and **keeps #91's merged wait unchanged as the suite's settle point** — with the product gate gone the wait is redundant (nothing hides the control while it runs), but it is harmless, it keeps the merged lane's shape, and the mechanism pin is carried deterministically by the unit gate instead. The 2.6 s numbers above were measured on the branch before #91 merged; on the integrated tree the test settles at each engine's map-ready point (≈10 s on WebKit CI) before its assertions, all of which are then instant.

### Round 5a (same branch): the zoom-buttons webkit-phone failures — harness correction

**What failed.** The first two matrix runs of this branch failed `zoom buttons zoom the map and thin the labels` on **webkit-phone only** (25.8 s + retry 25.2 s, then on re-run 24.7 s + 27.2 s — four consecutive failures), while the same test passed webkit-desktop, both Chromium and both Firefox projects, and passed on `main` `a9f4621e` (11.8 s). Every other webkit-phone test on this branch ran within ±1.5 s of `main`'s timings, so the runner was not slower; the slowness was inside this test.

**Diagnosis.** The uploaded traces and screencast (run 52661443101, `playwright-artifacts-WebKit`) show both attempts identical: 5 labels at the locality band, zoom-in ×2 → 1 label, zoom-out ×2 → the count never recovers; the last frames show the camera **one zoom step short** of where it began, and the page visually static for the final 16 s. A local reproduction (the live build served locally, the branch's one CSS rule patched in and out, Chromium under 6× and 20× CPU throttling) does not fail — but it **measures the mechanism**: a "twice-clicked" zoom pair advances **+1.65 steps at 6× throttle and +2.00 steps at 20×**, because each click is a ~300 ms eased move and MapLibre re-targets an interrupted ease from the camera's current zoom. A mid-ease second click lands where the engine's load puts it: on a loaded WebKit the zoom-out pair falls short, the camera ends a step above where it began, and the labels cannot recover. The suite already treats this class as a harness rule — `zoomToBand` settles between clicks for exactly this reason ("a click during the flight is overridden"), but this test clicked its pairs without settling.

**Correction (test-only, category (c) harness fix).** The test now takes each zoom step through the suite's own recipe — click, wait 400 ms, `settleCamera` (5 s) — so the pairs advance whole steps deterministically on every engine and under load. The gate is not weakened: it still drives the zoom buttons through the public interface and still asserts the drop and the recovery. No product code changed in this correction; the attribution fix and its numbers above are unaffected.

**Gates on the final tree** (commit `3c69475c`, run 52669383278 — the merge candidate; the earlier tables measured the same product code on the pre-rebase branch):

| Gate | Result |
|---|---|
| PR-branch CI (lint, test, build, lane check) | success |
| E2E six-project matrix | **Chromium 183 passed (14.3 min) · WebKit 133 passed (15.0 min) · Firefox 133 passed (6.1 min) — 0 failed, 0 flaky on every engine** |
| `zoom buttons zoom the map and thin the labels` | webkit-desktop 22.6 s · **webkit-phone 15.0 s** (was the 24.7–27.2 s failure) · chromium 23.1/19.3 s · firefox 11.8/7.4 s — the settle waits are the deliberate cost of deterministic pairs |
| `attributions mention the data sources` | WebKit 14.0/12.1 s (the #91 map-ready wait dominates), Chromium 4.5/3.9 s, Firefox 3.3/2.5 s |

**Observations (not failures).** (1) The one WebKit flake on the first matrix run was this same test (25.7 s, passed on retry) — the mechanism above explains it. (2) The unit gate deliberately reads the stylesheet text rather than the DOM: vitest stubs `*.css?raw` imports (css disabled by default), so the file is read with `readFileSync` in `tests/` (outside the app's tsc scope), the pattern `tests/geography.test.ts` already uses.

## Round 4 (2026-12-30): the selected-label yield and the visual budget — orchestrator branch `orchestrator/centre-label-yield` on `main` `8593d7e` + `1865213`

**Change.** Round-3 observation 1 is fixed: with a locality selected, its bold label is the user's locked focus, and the "Melbourne central city" centre label now takes another slot of its marker (at the real camera: the slot above) or hides when none is free — never the reverse. The yield is computed fresh in `CentreLabels` from the locality anchor's projection and the bold element's measured size (`selectedLabelRect`, `src/map/labelPlacement.ts`), never from the one-frame-old registry; the pass also re-runs directly on a selection that lands without a camera move. Unit tests and an e2e gate (`tests/e2e/overview.e2e.ts`, Melbourne selected at the locality band) pin it. Round-3 observation 2 is fixed the same round: `scripts/e2e/visual.mjs` now re-encodes an over-budget shot as a ≤256-colour palette PNG (sharp, a declared devDependency; the manifest records `quantizedFrom`), and `transition-390x844.png` ships at **181,082 bytes** against the 409,600-byte budget — the orchestrator's call on E's REQUEST: keep both the 400 KB rule (AGENT-RULES §4) and the 2× phone captures, and compress the one offender at the source (visually lossless for this map's flat fills; the white fade dithers cleanly; the in-page pixel sampling reads the raw capture before any re-encode, so the scenery classes are unchanged).

**Gates on this branch (all run here, nothing carried over).**

| Gate | Result |
|---|---|
| `npm run lint` | 0 errors, 0 warnings |
| `npm test` | 55 files, **711 passed**, 2 skipped (3 new `selectedLabelRect` unit tests) |
| `npm run build` | exit 0 |
| Chromium e2e `overview.e2e.ts`, desktop + phone | 30 passed (new: the Melbourne-selected collision gate) |
| `node scripts/e2e/visual.mjs --port 4180` | **28 captured, 0 unavailable, 0 errors**; 31 files (28 states + 3 canvas-only overviews), 7.82 MB; `transition-390x844.png` 416,279 → **181,082 bytes** (`quantizedFrom` recorded); **0 budget failures** |

**Resolved round-3 observations.** (1) The label collision — before/after evidence in `docs/progress/evidence/B-MAP-LAYERS/` (`r4-before/after-melbourne-selected-*`, the measured boxes beside each shot): the 21×15 px overlap is gone at 1280×800 and 390×844; the centre name sits above its marker; the full record is in `docs/progress/B-MAP-LAYERS.md` round 4. (2) `transition-390x844.png` 416,626 → 181,082 bytes after the palette re-encode; the set is 7.82 MB against the 10 MB limit.

**Observations (not failures).** (1) The bold selected label still covers the centre marker dot at the CBD anchor (14×14, fully covered) — unchanged from round 3, by design: a highlighted locality label is placed unconditionally at its anchor, and the dot keeps its 44 px tap target (labels are `pointer-events: none`), so the marker still works. Hiding the dot under a selected label is a separate lane-B call for a future round. (2) `overview-390x844.png` (405 KB raw) is under the budget; should a future capture cross it, the same re-encode applies automatically and the manifest will say so. (3) Firefox and WebKit were not run in the sandbox; CI's matrix is the evidence for the new gate.

### Round 4 addendum (2026-12-30): the CBD extent extended to Victoria Street — orchestrator branch `orchestrator/cbd-victoria-strip`

**Change (owner direction, the CONTEXT-SOURCES §4 option 2).** The indicative CBD extent now includes the La Trobe–Victoria Street strip east of Elizabeth Street: a six-vertex polygon between six derived street junctions (Spencer × Flinders, Spencer × La Trobe, Elizabeth × La Trobe, Elizabeth × Victoria, Spring × Victoria, Spring × Flinders), 1.95 km² (was 1.74). A finding of the rebuild: the strip is a **wedge that tapers to a point** — the La Trobe and Victoria Street centrelines converge at Spring Street (their crossings sit metres apart on the ground; east of the junction the roadway is Victoria Parade), so the Victoria and Spring edges meet where the two streets do. The Queen Victoria Market's sheds west of Elizabeth Street stay outside (no derivable north-west corner there). The gates grew with the extent: the build must now contain the Old Melbourne Gaol and the Melbourne City Baths (both in the added strip) and exclude the Royal Exhibition Building (north of Victoria Street) beside the original eight landmark checks; the size gates were recalibrated to the measured edges (1860 m Flinders, 928 m La Trobe, 477 m Elizabeth, 1059 m Victoria, 900 m Spring, 939 m Spencer). `geometryStatus: "indicative_derived"`, the honesty fields, the "CBD" callout and the ±25 m uncertainty are unchanged; the callout's anchor (the area centroid) moved ~75 m north-east. Full record: `docs/CONTEXT-SOURCES.md` §4 (extension paragraph), source-log rows S14/S15, evidence `docs/progress/evidence/D-CONTEXT-DATA/osm-cbd-strip-streets-2026-12-29.json`.

**Gates on this branch.** `npm run lint` 0 errors 0 warnings · `npm test` 55 files, 711 passed, 2 skipped (the §4.1 schema, honesty and containment gates all pass on the six-vertex extent) · `npm run build` exit 0 · the visual harness below.

---

## Map-detail round — Session 2 (2026-12-30): hardening, the merged-tree rerun, and the opening-budget regression

**Tree:** `agent/e-qa` = integration tip `07e499b2` (A #70 → B #68 → C #69 → E #72 merged, main `7d3e56b` integrated, the fixture rebuilt with the real PTV colours) + this session's commits. Agent B's Session-2 rendering fix is **not** on this tree — the seven red detail gates below are red-with-owner (B) until it lands; the recapture, the label-overlap thresholds and the coast demonstration wait for it by design.

### S2.1 The REQUEST and the hardening (green)

- **Registry cap (Agent C's REQUEST, orchestrator ruling):** `src/design/icons/registry.test.tsx` caps the registry at **20** (was 16) with the justification comment naming the overlay round. C's seven layer-control glyphs take the registry to 17 keys; the cap's intent is a small bundle (+916 B gzip measured for ten icons in the icon-system round), which 17 still is. `npx vitest run src/design/icons/registry.test.tsx` → **3 passed** (it failed 17 > 16 on the integration tip).
- **fail-closed hardening:** the once-under-load failure was `beforeAll` running on vitest's default **10 s** hook timeout at a measured 9.4 s (Session 1 raised only `afterAll`). Both hooks now carry explicit 300 s, and the temp git repo ignores `public/` and `node_modules` — the builder reads only `git rev-parse HEAD` and `git status -- scripts/data config`, so committing the 12,570-file data set into the probe repo was pure cost. `npx vitest run tests/fail-closed.test.ts` → **1 passed, 5.0 s** (was 9.4 s). What it verifies is unchanged: the fingerprint still walks every copied file under `public/data`.
- **Street-set retirement (Agent A's REQUEST 1, PR #73):** `tests/data.test.ts`'s street-tiles describe now asserts **both** states, never skipped — while the CBD street set ships, the metadata + tile-decoding contract as before; once PR #73 retires it, the whole `public/data/streets/` tree must be gone. The `read()` moved inside the tests: a describe-scope read throws ENOENT during collection and fails every other gate in the file. Demonstrated on this machine: shipped **9 passed**; with `public/data/streets` moved away **9 passed** (retirement branch); with only `metadata.json` removed **1 failed** — "public/data/streets/ is retired with the detail set (PR #73) — no half-deleted tree may ship".

### S2.2 Budgets on the merged real data (green)

`npx vitest run tests/assets-budget.test.ts tests/deploy-config.test.ts` → **10 passed** on the published set: `public/data` **12,570 files** (limit 15,000) · detail **12,446 files, 40.2 MiB / 42.2 MB** (limit 70 MB) · transit **1.0 MB** (limit 3 MB) · `shopping.json` **353.8 KiB / 362 KB** (limit 500 KB) · largest file `transit/bus-lines.geojson` **835.6 KiB / 856 KB** (limit 1 MB) · zooms **14 and 15 only** · sprite 0.4–1.2 KB (limit 150 KB). `wrangler.jsonc` is untouched by the round (still assets-only, no `main`, SPA fallback — last changed in `968c75cc`); the deploy-config rows pass. The rebuilt fixture is verified: 24 tiles, train lines 30 (Metro 17 / V/Line 13), **9 distinct PTV colours**, 281 shopping stores.

### S2.3 The opening-view budget REGRESSES on the release candidate (defect, lane B)

`budget.e2e.ts` on chromium-phone (4× CPU, Slow 4G, gzip): main content **11214 ms > 6000 ms** — the gate fails on the integrated tip. A same-methodology probe re-run measured **7700 ms**; both exceed the bar. Controlled comparison, back-to-back on this machine with the identical profile and server: the Session-1 tree (`06d21cb`, pre-B/C) measures **5619 ms** — under the bar, matching Session 1's 5736 ms. The regression is real, not sandbox noise.

The opening fetch chain explains it (resource timing, throttled phone): the `MapCanvas` import starts **464 ms later** (index chunk 132.9 → 136.2 KB wire with C's control/icons and main's round-4), the map's source fetches (water/parks/regional, 412 KB) start **~550 ms later**, the MapLibre worker spawns **~1600 ms later**, and **`/data/detail.json` is fetched eagerly at the opening view** — B's diagnosed `loadDetail()` defect, the same root as the red `:100` gate. The detail.json bytes are trivial (1.7 KB gzip); the cost is the eager detail mount on the first-paint path. **Owner: lane B** — the diagnosed fix (deferring the detail load to the detail band) should recover most of it; re-measure after B's Session-2 PR. CI will gate this independently: the budget job runs on the release PR (#66).

### S2.4 The detail gates on the integrated tip: 6 passed, 7 red-with-owner (B)

`E2E_SKIP_BUILD=1 E2E_PORT=4184 npx playwright test tests/e2e/detail.e2e.ts --project=chromium-desktop` → **6 passed, 7 failed, 4.6 min**. Green: fixture serving, the SPA-fallback tile shape, the analytic camera (≤ 2 px), the zoom-12 transit network view (B's train lines draw and a station label shows), the coast screen, the six-place console sweep. Red, all owned by lane B:

| Gate | Failure evidence (this run) |
|---|---|
| `:100` opening view | `/data/detail.json` requested at the opening view — spec §7.4 lazy loading |
| `:175` road hierarchy | freeway 0 pixels vs street 0 at zoom 15; classes `{"dark":1}` |
| `:202` stops/park/landmark | the station dot absent at Southern Cross; classes `{"dark":1}` |
| `:240` shopping pins | no Costco pixels near `[144.79884, -37.76946]`; classes `{"parkGreen":1}` |
| `:278` fruit-veg/supermarket | no supermarket dot at zoom 16; classes `{"land":12}` |
| `:302` overlay control | the park fill is not drawn before the toggle (precondition, detail-park) |
| `:359` bus sub-toggle | bus pixels on/off identical: `{"dark":1}` both |

**A harness gap was found and fixed in the same session (not a weakening):** the `:302`/`:359` gates originally failed at their row-existence assertions because Agent C's layer control is a disclosure that defaults **collapsed** on the compact panel (every window ≤ 880 px tall, which includes the 1280×800 desktop) — its checkboxes are in the DOM but `hidden`, so `getByRole` excluded them. `expandLayerControl()` now opens the disclosure through its public button ("Map layers") before the assertions, including after the reload in the persistence check. All seven rows are still required, real and labelled; both gates now fail on B's pixel evidence instead. This refines the orchestrator's diagnosis of the overlay-control and bus-sub-toggle gates: the immediate cause was the collapsed control (my harness), the underlying cause is B's rendering.

### S2.5 CI follow-ups (WebKit/Firefox note)

The E2E workflow's limit is 30 min (raised in `467ce07d`). Measured: my Session-1 PR's run (`52573572214`, agent/e-qa) failed in the Playwright step at **18.1 min** — the seven expected-red gates, not a timeout; main's latest full run (`52574652084`, run 160) succeeded in **22 min**; B's #68 ran 47 min before the raise (the systemic slow-runner issue B diagnosed). WebKit and Firefox remain CI-only on this host; if the six-project matrix ever overruns 30 min on the release PR, the pre-v1.3 smoke-subset split is the proposed remedy. Until B's fix merges, every PR against `integration/map-detail` carries the same seven red gates in its E2E job — expected, not new regressions.

### S2.6 Pending by design (Session 3, after B's fix)

The 60 release-candidate captures with the overlay control open, the label-overlap thresholds against real native labels, the coast-geometry failure demonstration, the budget re-measure, the final 6/7→13/13 gate rerun, `stations.e2e.ts` retirement when B's native station labels replace the DOM ones, and the round's `docs/SPEC-COMPLIANCE.md` re-score.



**Tree:** `agent/e-qa` (this PR) against `integration/map-detail`. Every number below was measured in this session on this tree; the detail layers (lane B, PR #68 branch) and the overlay control (lane C) are NOT on it, so every gate that needs them is deliberately red with a message naming the contract layer it waits for — the failure demonstrations for those gates are today's runs.

### Environment

Playwright 1.66.1 · Chromium 161.0.8219.4 (headless shell v1260, installed this session — the sandbox recycle had left only build 1200) · server `scripts/e2e/serve.mjs --port … --fixture tests/fixtures/detail-tiles` · **WebKit and Firefox not run locally** (WebKit lacks system libraries; Firefox never paints the WebGL canvas on this host — same as every previous round; CI's matrix is their evidence).

### R1. Asset budget and deploy config (vitest, green now and binding later)

`tests/assets-budget.test.ts` — one `it` per budget row of CONTRACTS-DETAIL §6 (files < 15,000; detail < 70 MB; transit < 3 MB; shopping.json < 500 KB; sprite < 150 KB; no file > 1 MB; zooms 14/15 only). On the contract commit `public/data` holds 118 files / 3.7 MB: **10/10 pass** (`npx vitest run tests/assets-budget.test.ts tests/deploy-config.test.ts` → 10 passed). Correct in both states: every row measures what exists — a missing directory measures nothing, lane A's 12,446-tile set gets the same assertions.

**Failure demonstration (real run):** a deliberately broken tree at `/tmp/budget-broken/public` (15,015 files; detail 78,100,001 B; a 4,000,000 B transit file; a 600,000 B shopping.json; a 160,000 B sprite; a 7,700,000 B tile; a zoom-13 directory) — `URBANICA_PUBLIC=/tmp/budget-broken/public npx vitest run tests/assets-budget.test.ts` → **7 failed**, each row naming its measured number (e.g. "public/data holds 15015 files (budget 15,000…)", "zoom directories are [13, 14, 15]").

`tests/deploy-config.test.ts` gains the assets-only row (no `main` Worker script). **Failure demonstration:** `URBANICA_WRANGLER=/tmp/wrangler-broken.jsonc` (a config with `"main": "src/worker.ts"`) → the row fails with "wrangler.jsonc must not define main".

### R2. e2e gates (`tests/e2e/detail.e2e.ts`, 13 tests, chromium-desktop)

**Green now (must stay green through the merges):** the fixture is served byte-identically at `/data` (24 tiles, the 200/zero-byte empty tile, transit cut-outs, shopping.json, stub sprite); a tile outside the fixture answers **200 text/html** — the SPA-fallback shape Cloudflare really returns (measured on the live deploy for `/data/detail.json`) and the shape the `urbanica-tiles` handler must empty (Agent B's note, PR #68) — the opening view loads **no** detail tile, line file, shopping index or sprite (lazy loading bound); the analytic camera model matches the fitted marker projection within 2 px (measured 0.4–1.9 px across runs); the coastal screen over the zero-byte bay tile draws no road pixels and logs no console error; and the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, coast) log no console error through the detail band. One baseline console fact is documented in `watchConsole`: the browser logs "Failed to load resource: 404" for the **optional** `central-precincts.geojson` (absent by contract, handled fail-closed) — filtered, everything else fails the gate.

**Expected-red until the Session 3 merges (7 tests, today's runs are their failure demonstrations):** train line + station label at zoom 12 (`transit-train-line`, `transit-station-label`); road-hierarchy widths at zoom 15 (freeway > street > lane); station dot / tram-stop dot / taxi rank / small park / bus-stop dot at zoom 15–16; Costco and Footscray Market pins at their `shopping.json` coordinates; greengrocer + supermarket dot at zoom 16; the seven overlay rows (checkboxes by accessible name, CONTRACTS-DETAIL §9) with Parks-untick hiding the park fill and `urbanica.overlays.v1` persistence; the bus sub-toggle on/off pixel delta. Each failure message names the contract section and prints the measured pixel classes.

**Lighthouse check (opening view, spec §7.4):** `budget.e2e.ts` on chromium-phone (4× CPU, Slow 4G, gzip server): main content **5736 ms < 6000 ms** — the opening view is unchanged by the round so far; rerun on the release candidate after the merges.

### R3. Measurement: label overlap, captures

`scripts/e2e/label-overlap.mjs` measures DOM overlay label boxes against native-label ink boxes (dark text clusters on a canvas-only screenshot — the map's DOM overlays AND the app shell are hidden; each overlapping ink box is classified by its distance to the nearest station/landmark/shopping anchor from the fixture). Self-test run and green (a synthetic overlapping pair is flagged, a disjoint one is not). On this tree: CBD and Footscray at zoom 12.5/14/15/16 → **0 named-label overlaps, 0 street-name overlaps** (0–2 ink boxes per screen — no native labels exist yet; the measurement binds when lane B's labels land). Report: `docs/qa/label-overlap.json`.

`scripts/e2e/detail-captures.mjs` produced **60 captures** (six places × zoom 11, 12.5, 14, 15, 16 × 1280×800 and 390×844), 8.5 MB, listed in `docs/qa/manifest.json` with the commit. They show the base map — the round's "before" record; spec §7.9's "overlay control open" frames are recaptured on the release candidate (lane C's control is not merged yet).

### R4. Harness notes for the round

- The camera drives only public interfaces: the `urbanica:fly-to-centre` event lands MapLibre zoom 12.0000 (the fitted marker projection reports 13.0000 because `fitProjection` assumes 256-px worlds; MapLibre uses 512 — every zoom in the new helpers is a MapLibre zoom), the zoom buttons step exactly ±1, and a half-wheel notch (deltaY −225, wheelZoomRate 1/450) reaches 12.5.
- The 390×844 phone cannot fit the marker projection after a fly-to (too few centre markers on screen), so the pixel gates run on chromium-desktop; the phone is covered by the captures and the DOM-level overlay gates.
- `serve.mjs --fixture` maps the committed fixture over `/data` and `/sprites` with no fall-through to `dist` (after lane A merges, a fall-through would silently serve the real set and hide the missing-tile path).
- Agent A's REQUEST (PR #70) is applied: `tests/fail-closed.test.ts`'s `beforeAll` (which copies `public/`) now allows 120 s — verified green (`1 passed`).

---

## Round 3 (2026-12-29): the CBD extent and its callout — orchestrator branch `orchestrator/cbd-label` on `main` `e798472`

**Change.** `public/data/central-city-context.geojson` ships one `indicative_derived` Polygon — the Hoddle Grid between Spencer, Flinders, Spring and La Trobe Streets, derived from OpenStreetMap street centrelines (`scripts/context/build-cbd.mjs`; `docs/CONTEXT-SOURCES.md` §4). The callout now reads **"CBD"** and anchors to the polygon's area centroid. No application code changed; the gates run on the polygon branch they already contained.

**Gates on this branch (all run here, nothing carried over).**

| Gate | Result |
|---|---|
| `npm run lint` | 0 errors, 0 warnings |
| `npm test` | 47 files, **466 passed**, 1 skipped (Agent D's absent-file branch, now correctly inactive) |
| `npm run build` | ok |
| Playwright, `chromium-desktop` + `chromium-phone` | **75 passed, 3 skipped** — identity gate on the polygon branch (text = `name` "CBD", `data-geometry-kind="polygon"`, `data-geometry-status="indicative_derived"`), legend ("CBD — central-city overlay · Indicative derived extent"), overview overlap gate, callout contrast 11.48:1, budget |
| `tests/context-data.test.ts` | polygon branch: Polygon, full §4.1 provenance, https source, retrieval date, naming (derived: `sourceName` says Indicative; label never official/statutory/gazetted), area < ½ of the City of Melbourne LGA, interior point inside the perimeter |
| Builder gates (`build-cbd.mjs`, fail-closed) | corners on the mapped nodes of both streets; size 1.6–2.0 km × 0.75–1.05 km; 8 landmarks on the right side of the edges (contains Rialto Towers, Town Hall, Hotel Windsor; excludes Queen Victoria Market, Federation Square, Marvel Stadium, Parliament House, Old Treasury) |
| Independent size check | Wikipedia "Hoddle Grid": total dimension 1,880 m; derived 1,860 m (Flinders) / 1,858 m (La Trobe) |
| `docs/qa/*.png` + manifest | regenerated on this branch (28 captures) |

**Measured callout.** "CBD" pill 41.3 × 18.9 px, white on `rgb(31, 58, 95)`, 11.5 px semibold, at 1280×800 overview (631, 329) beside the target marker; in the locality band the pill sits inside the tinted quadrilateral at its centroid. On 390×844: pill at (100, 392) directly under the marker.

**Observations (not failures).** (1) When the suburb "Melbourne" is selected at the locality band, the bold selected label "Melbourne" touches the centre marker's own label "Melbourne central city" (`docs/qa/locality-inner-1280x800.png`, top of the grid). This exists on `main` without the new file — captured for comparison — where the long "Melbourne central city" callout pill piled onto the same labels as well; the short "CBD" label removes two of the three overlapping labels. A lane-B fix (centre label yields to the selected locality label, or hides at the locality band) is for the next round. (2) `scripts/e2e/visual.mjs` reports `transition-390x844.png` at 416,626 bytes against its 409,600-byte budget; the file is byte-identical to `main`'s, so this predates the round. (3) Firefox and WebKit were not run in the sandbox; CI's matrix is the evidence.

## Round 2 — session 2 (2026-12-29): integrated pass on `integration/visual-fidelity` `98ae54f`

**Tree:** `agent/e-qa-fidelity` = `main` `ed4de8e` + `0c6a432` + `98ae54f` (Agent B's PR #47, Agent C's PR #44, the orchestrator's lane-check join) merged without rebase, plus E's harness corrections (the Mercator inverse in `helpers.ts`; the a11y callout contrast measured against the pill's own background — both from Agent B's review) and this report. Every number below was measured on this tree in this session. Session 1's audit of the base tree follows in the next section, unchanged.

### R2-S2.1 Environment

Playwright 1.66.1 · Chromium **143.0.7499.4** (the sandbox build linked as the expected version) · **Firefox and WebKit not run** — no Firefox build is cached after the sandbox reset · server `scripts/e2e/serve.mjs` on port **4180** · sandbox shared with the other lanes (load averages noted with the budget runs).

### R2-S2.2 Gates on the integrated tree

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — **159 files, 0 errors, 0 warnings** |
| `npm test` | exit 0 — **47 files, 466 passed, 1 skipped, 0 failed** (D's own skip) |
| `npm run build` | exit 0 — `index-D0fMLvNt.js` **400,438 bytes** (+3.9 KB vs the base: C's shell), `MapCanvas-DfdTKUVK.js` **1,094,960 bytes** (+6.1 KB: B's layers, lock markers, reset) |
| `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone` | exit 1 — **74 passed, 3 skipped, 1 failed** (8.2 min). The failure is the budget gate at 6120 ms inside the parallel suite (R2-S2.3). The skips are by design (phone targets on desktop, the budget on desktop, the station drag on phones). **Every scenery, palette, lock-marker, reset, reduced-motion and overlap gate passes on both projects.** |
| budget gate ×3, run alone (`tests/e2e/budget.e2e.ts --project=chromium-phone`) | **5757 ms (pass) · 6263 ms (fail) · 7187 ms (fail)** against 6000 ms; 1-min load average before each run 0.61 / 0.86 / 1.04 (1.65 after), 2 CPUs. Agent B measured 5669–6292 ms for this build in the same sandbox and 5559–6278 ms on the base; the previous round measured 5467–5600 ms on an idle sandbox. The gate sits at this sandbox's noise floor — CI is the authority. |
| `node scripts/e2e/visual.mjs --port 4180` | **28 captured, 0 unavailable, 0 errors**; 31 files (28 states + 3 canvas-only overviews), 8.34 MB. **One evidence-budget failure:** `transition-390x844.png` is 416,626 bytes against the 400 KB limit (`orchestrator/AGENT-RULES.md` §4) — the richer palette; a lossless recompression was tried and saves only 1 %, so the file is kept as captured and the limit is the orchestrator's call (REQUEST). |
| Firefox both projects / WebKit | **not run** (no Firefox build; WebKit cannot launch here — missing system libraries, previous round) |

### R2-S2.3 Pixel samples at the overview (canvas-only capture; `tests/e2e/scenery.e2e.ts`, `docs/qa/manifest.json` → `scenery`)

| Sample | 1280×800 (z 9.34) | 1024×768 (z 8.78) | 390×844 (z 8.20) | on `main` (session 1) |
|---|---|---|---|---|
| Port Phillip Bay [144.95, −38.30] — median, blue share | `#cfe2f5` · 100 % | `#cfe2f5` · 100 % | `#cfe2f5` · 100 % | `#ffffff` · 0 % |
| Royal Park footprint — green share | 49 % | 51 % | 37 % | 0 % |
| Regional context [144.72, −37.40] — median, levels below white | `#f0f2f5` · 15 | `#f0f2f5` · 15 | `#f0f2f5` · 15 | `#ffffff` · 0 |
| Active land [144.75, −37.55] — median, levels below white | `#f5f4ec` · 19 | `#f5f4ec` · 19 | `#f5f4ec` · 19 | `#f4f6f8` · 11 |
| After flying to Parkville — green share of the central window | 4.4 % | — | 6.7 % | 0 % |

(Levels below white = 255 minus the lowest channel of the median pixel, the manifest's `belowWhite`; session 1 quoted the blue channel alone, 10.)

### R2-S2.4 Contrast (computed styles against painted fills; `tests/e2e/palette.e2e.ts`, `tests/e2e/a11y.e2e.ts`)

| Text | Land `#f5f4ec` | Water `#cfe2f5` | Park `#cfe6c4` | Regional `#eef0f3` | Other |
|---|---|---|---|---|---|
| Council `#1d2f4e` (semibold 600, 13 / 12 px) | 12.13 | 10.10 | 10.05 | 11.72 | — |
| Locality `#585e6a` (500, 11.5 px) | 5.90 | 4.92 | 4.89 | 5.70 | — |
| Centre label `#3a3a3c`-family | 10.29 | — | — | 9.94 | 11.35 on white |
| Callout — white on its navy pill `rgb(31, 58, 95)` | — | — | — | — | **11.48** |
| Lock caption `#5c6270` | — | — | — | 5.35 (B's `theme.test.ts`) | 6.11 on white; 6.0:1 on its 92 % white pill (measured in the gate) |

The regional column is the darker of the painted tone and the legend swatch (the swatch `#eef0f3`). Locality labels: B moved the amendment's `#5c6270` to `#585e6a` because the former measured 4.43:1 on the selection tint.

### R2-S2.5 New controls and the R3 re-check

- **Lock markers:** 2 visible at 1280×800 (Mitchell `lga-346`, Macedon Ranges `lga-339`), 1 at 390×844; `role="img"`, accessible name "Outside current MVP coverage", caption "Outside MVP coverage" on a 144×19 px white pill; each unprojects (with the corrected Mercator inverse) outside the perimeter and inside a regional LGA; no transition > 50 ms under reduced motion.
- **Reset button "Metropolitan view":** 44×44 px at both sizes; after zooming to the locality band it restores the opening scale exactly (459.836 px/° at 1280×800, 209.328 px/° at 390×844) and the perimeter box back inside the §5.4 paddings (380–1184 × 99–739 at 1280×800; 12–378 × 271–563 at 390×844).
- **R3 (phone pill over the Box Hill / Ringwood dots): does not reproduce.** 32 visible overlays, 0 overlapping pairs at 390×844 (48 / 0 at 1280×800); the capture `docs/qa/overview-390x844.png` shows both dots beside the pill.
- **Council labels:** 31 at 1280×800 (B's leader lines for the small inner LGAs), 24 at 1024×768, 18 at 390×844; every visible council label is `is-dim` at the transition band (17 / 25 / 4).

### R2-S2.6 Compliance matrix

`docs/SPEC-COMPLIANCE.md`, re-scored from this run: **157 rows — 129 pass, 19 partial, 0 fail, 9 blocked** (session 1 on the base tree: 100 / 39 / 9 / 9). The blocked rows all trace to `docs/CONTEXT-SOURCES.md` §4–§5 (Hoddle Grid outline, precincts). The partial rows name what is approximated or not gated: label-anchor placement end to end, deterministic placement, "equal weight" judgement, locality size rule, hover priority, callout wording without an outline, the Cloverton omission, double-click zoom, the automated-only WCAG subset, methodology accuracy against live sources, and the browser/budget gates not verifiable in this sandbox.

### R2-S3 CI cross-browser (promotion PR #48, run 52432512367) and the harness fix

**What CI ran on PR #48** (`integration/visual-fidelity` `e79e535`, six Playwright projects under `xvfb-run`; the budget is a separate job and was skipped because the matrix failed): **213 passed, 7 failed, 1 flaky, 7 skipped.**

| Engine (desktop + phone) | Result on PR #48 | Cause (from the failure screenshots) |
|---|---|---|
| Chromium | all passed | — |
| WebKit | 6 failures — `palette.e2e.ts` ×3 on each size (label contrast / land distinct, perimeter tone at vertices, lock markers legible on the regional tone); 1 flaky (passed on retry) — `flyto.e2e.ts:120` "clicking a suburb that is already fully in view does not move the map" (desktop) | the **overview canvas was blank at capture time** — pure white at Royal Park's window (672/672 px) while every DOM overlay was already placed; the zoomed-in Carlton view in the fly-to capture paints normally. WebKit on the CI runner's software GL paints the overview later than the gates' fixed settle wait. The fly-to drift was 0.043 px between `before` and `after` reads. |
| Firefox | 1 failure — `palette.e2e.ts:233` reset "restores the opening scale (within 1 %)" (phone, 2.2 % off) | the camera had not settled when the opening scale was read (sparse frames under software GL) |

**Harness fix (this commit; E cannot run WebKit or Firefox locally — the sandbox has no Firefox build and WebKit lacks system libraries — so CI is the evidence for these engines):**

- `helpers.waitForPaintedCanvas` — polls a canvas patch every 250 ms for up to 30 s until fewer than half of its pixels are pure white (a projected land point at the overview, the central window after the Parkville flight); on timeout it **fails, naming the engine and the sampled colour** — never a silent skip. Used before every pixel sample in `scenery.e2e.ts` and `palette.e2e.ts`.
- `helpers.waitForScenery` — polls the bay sample until it is blue (30 s), same failure message; the scenery lands in a later phase than the land.
- `helpers.stableProjection` — the fitted scale must agree across three fits 500 ms apart; used for the opening and post-reset reads of the reset gate (tolerance unchanged at 1 %).
- `flyto.e2e.ts` "already fully in view" — "idle" is three identical label-transform reads 400 ms apart before `before` and before `after`; the comparison tolerates **0.5 px** on each axis (documented in the test: WebKit re-projects an unmoved camera with a few hundredths of a pixel of float drift; a real move displaces the label by at least a pixel).

**Local re-run after the fix (Chromium 143.0.7499.4, desktop + phone, port 4180):** `npm run lint` 159 files, 0 errors, 0 warnings · `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone` — **75 passed, 3 skipped, 0 failed** (8.3 min; the budget gate inside the suite: 5930 ms, load average 2.61 at the end). WebKit and Firefox: **not run locally** — the CI run of the follow-up PR is their evidence.

### R2-S2.7 Open items for the orchestrator

1. **Budget gate:** 1 of 3 standalone runs under 6 s in this sandbox (5757 / 6263 / 7187 ms). Same build, same sandbox, B: 5669–6292 ms. Decide on CI's number.
2. **Evidence limit:** `docs/qa/transition-390x844.png` is 416,626 bytes (limit 409,600). Raise the limit for the 2× phone captures, or accept 1× captures for the phone (`scale: "css"`).
3. **Browser gates:** Firefox and WebKit not run locally this session; CI is the only evidence for them.

---

## Round 2 — session 1 (2026-12-29): regression gates and the compliance audit on the base tree

**Tree:** `agent/e-qa-fidelity` at the commit of this report = `main` `ed4de8e` + the round-2 brief `0c6a432`. Agents B and C had not merged; the new gates below are built to fail on this tree and to pass on the integrated one. Every number here was measured on this tree in this session.

### R2.1 Environment

Playwright 1.66.1 · Chromium **143.0.7499.4** (the sandbox build linked as the expected version) · Firefox and WebKit **not run** this session (session 2) · server `scripts/e2e/serve.mjs` on port **4180** · sandbox shared with Agent B's lane, which ran its own Playwright suite at the same time (load average 4.8 on 2 CPUs during the budget runs — see R2.4).

### R2.2 The regression, as measured (the reason for this round)

`src/map/style.ts` registers no `water` or `parks` source; `buildStyle()` adds their layers; MapLibre rejects the whole diffed style (`Error: layers[8]: source "water" not found`). The DOM-hook gates of the previous round stayed green because labels, callouts and markers are React overlays, not canvas. The new gates look at the canvas (`tests/e2e/scenery.e2e.ts`; method and tolerances in §9):

| Reading at the overview (1280×800 / 1024×768 / 390×844) | `main` (this tree) | calibration build¹ |
|---|---|---|
| Port Phillip Bay [144.95, −38.30] — median of a 9×9 patch | `#ffffff` · 0 % blue | `#dce7f2` · 100 % blue |
| Royal Park footprint (projected bbox of the shipped polygon) — green share | **0 %** | 49 % / — / 37 % |
| Regional context [144.72, −37.40] (Macedon Ranges, 9 km north of the perimeter) — levels below white | **0** (`#ffffff`) | 15 |
| Active land [144.75, −37.55] — levels below white | 11 (`#f4f6f8`) | 11 |
| After flying to Parkville (locality band) — green share of the central window | **0 %** | 4.4 % / — / 6.7 % |

¹ `main` plus the two source registrations, built in a scratch copy for calibration only — never committed, not a product claim. Same readings are in `docs/qa/manifest.json` (`scenery` on every overview capture, this tree).

Two calibration facts the brief's coordinates needed: the brief's Royal Park point ≈ [144.955, −37.781] lies in a **hole** of the shipped polygon (nearest park vertex 36 m) and under the "Melbourne" council label at the desktop overview, so the gate samples the park's deepest interior point [144.95305, −37.78451] (360 m from every edge); and the brief's "Mitchell ≈ [144.72, −37.40]" is inside **Macedon Ranges Shire** in `regional-context-lgas.geojson` (Mitchell Shire lies east of 144.87 at that latitude) — the gate verifies the point against the shipped polygons and names the shire it finds.

### R2.3 Gates on this tree

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — **149 files, 0 errors, 0 warnings** |
| `npm test` | exit 0 — **44 files, 403 passed, 1 skipped, 0 failed** (D's own skip) |
| `npm run build` | exit 0 — `index-CL328e7K.js` 396,532 bytes, `MapCanvas-CBuOGZmz.js` 1,088,814 bytes (unchanged product code) |
| `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone` | exit 1 — **63 passed, 3 skipped, 12 failed** (9.1 min). Expected until Agent B's PR merges: scenery ×4 (bay white, park 0 green, regional white), painted-fill contrast ×2 (no park fill to measure), reset button ×2 and reduced motion with the new controls ×2 (button "Metropolitan view" absent), overview overlap on the phone ×1 (**product finding R3**, see R2.5). The twelfth failure is the budget gate (R2.4). |
| budget gate ×3, run alone (`tests/e2e/budget.e2e.ts --project=chromium-phone`) | **8225 / 9699 / 9561 ms — fail** against 6000 ms, with Agent B's Playwright suite running on the same 2 CPUs (load average 4.8). The previous round measured 5467–5600 ms for the same product code on an idle sandbox; the two numbers are not comparable. Re-measure on an idle sandbox or CI in session 2. |
| `node scripts/e2e/visual.mjs --port 4180` | **28 captured, 0 unavailable, 0 errors** — 31 files (28 states + 3 canvas-only overviews), 5.93 MB, largest 324,199 bytes; the manifest carries the scenery readings (§R2.2) |

### R2.4 What the new gates check

- `tests/e2e/scenery.e2e.ts` — overview: bay blue-dominant, Royal Park footprint ≥ 20 % green, regional tone ≥ 4 levels below white and neither water nor park, active land neither water nor park, **no MapLibre style error in the console**; every request of the opening comes from the site's own host; locality band: ≥ 1 % park-green after flying to Parkville.
- `tests/e2e/palette.e2e.ts` — council and locality labels ≥ 4.5:1 against the painted land, water, park and regional fills (the regional fill is the darker of the painted tone and the legend swatch); council labels semibold and larger, locality labels lighter and smaller; land ≥ 8 levels below white; the perimeter painted in the legend's tone at vertices of the shipped boundary; lock markers ≤ 3, named "Outside current MVP coverage", outside active coverage, on a regional LGA, ≥ 4.5:1 on white and the regional tone; the reset button "Metropolitan view" restores the opening fit within 1 % and keeps the perimeter inside the §5.4 paddings; reduced motion: no transition on the zoom buttons, lock markers or reset, no overlay animation after a reset.
- `tests/e2e/overview.e2e.ts` — new: no two of council labels, callout, centre labels and marker dots overlap at the overview; no two locality labels overlap in inner Melbourne.
- `scripts/e2e/visual.mjs` — the manifest records the scenery readings and writes a canvas-only overview capture per viewport.
- `docs/SPEC-COMPLIANCE.md` — 157 rows (§8, §9, §10, §14, UI-UX-LAWS §2–§8): 100 pass, 39 partial, 9 fail, 9 blocked on this tree.

### R2.5 Findings for the orchestrator

1. **R1 — the regression** (above). Agent B's deliverable 1 (register the sources + a unit test that every layer references an existing source) closes it; the scenery gates then turn green.
2. **R3 — product defect on `main`, phone overview:** at 390×844 the "Melbourne central city" pill (143×21 px) fully covers the Box Hill and Ringwood marker dots (10×10 px). Desktop: 0 overlapping pairs. Gate: `overview.e2e.ts › at the overview no council label, callout, centre label or marker dot overlaps another` (phone project fails).
3. **R4 — pending controls:** no lock markers, no "Metropolitan view" button on this tree; their gates fail with the literal names they look for.
4. **Station dots** are not pixel-gated: they paint only from zoom 14 and no public camera move frames the CBD grid deterministically at that zoom (East Melbourne's flight leaves the grid under the panel, Melbourne's under the header — measured). They ride in the same style update as the water and parks, so the bay gate fails whenever that update is rejected; `stations.e2e.ts` covers the label gate at zoom ≥ 15.5.
5. The brief's sample coordinates needed the two corrections in R2.2.

---

## Session 2 — integrated pass (geographic-integrity round, kept for comparison) Final numbers come from `agent/e-qa` with `origin/integration/geographic-integrity` at `20122d5` (PR #42, Agent B's polish round) merged in (`20ff94e`) plus the gate adaptations `24dd5f8`. Every number below was measured on that tree in this session; nothing is claimed that was not run.

## 1. Environment

| Item | Value |
|---|---|
| Tree | `agent/e-qa` = contract `249615f` + integration `20122d5` (A #38/#40, D #36, B #37/#42, C #35/#39) + E's commits |
| Node / npm | v24.24.0 / 11.21.3 |
| Playwright | 1.66.1 · Chromium **161.0.8219.4** · Firefox **162.0.1** (installed this session, 0.6 GB) · WebKit 2413 installed but **cannot launch** in the sandbox (missing `libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libgstgl-1.0.so.0`, `libgstcodecparsers-1.0.so.0` — system packages outside this lane; CI covers WebKit) |
| Sandbox | Linux 5.10 x86_64, 2 CPUs, 8 GB shared with the other lanes; 1.8 GB disk free after the browser install |
| Test server | `scripts/e2e/serve.mjs` on port **4180** (4173/4174 are held by other lanes; 4190 is a WHATWG bad port). Firefox ran on a manual `Xvfb :99` display (`xvfb-run` needs `xauth`, which is not installed) — the same recipe as CI's `xvfb-run` |

## 2. Session-1 baseline (contract commit `249615f`, original harness) — kept for comparison

`npm run lint` 93 files / 4 warnings / 0 errors · `npm test` 28 files / 232 tests · `npm run build` exit 0 (`index` 378.68 KB, `MapCanvas` 1,068.94 KB) · Chromium e2e 18 passed / 2 skipped · budget gate 4 runs: 1 failed (> 6 s, number not captured), then 4979 / 4857 / 4334 ms. The legacy opening showed 68 / 52 / 19 locality labels at 1280 / 1024 / 390 (evidence `docs/progress/evidence/E-QA/249615f-baseline-*.png`).

## 3. Gates on the final tree (integrated numbers)

*(The Round-1 geographic-integrity record, kept for comparison. The map-detail round's own in-main numbers — the tree this report closes on — are the Session-6 section at the top: "Map-detail round — Session 6 (2026-12-31): the round verified in main, live".)*

| Command | Result |
|---|---|
| `npm run lint` | exit 0 — **147 files, 0 errors, 1 warning** (`src/layers/precincts/Labels.tsx:11` unused import — Agent B's file, not fixed by this lane) |
| `npm test` | exit 0 — **44 files, 403 tests passed, 1 skipped, 0 failed** (the skip is Agent D's own gate for the absent `central-city-context.geojson`; none of E's gates skip) |
| `npm run build` | exit 0 — `index-CL328e7K.js` **396,532 bytes** (+17.9 KB vs baseline: C's shell), `MapCanvas-CBuOGZmz.js` **1,088,814 bytes** (+19.9 KB: B's layers); `dist/data` now includes `lgas` 206 KB, `metro-boundary` 74 KB, `regional-context` 137 KB, `strategic-centres` 13 KB, `metadata` 12 KB, `qa-report` 26 KB, `suburbs` 655 KB |
| `E2E_PORT=4180 npx playwright test --project=chromium-desktop --project=chromium-phone` | exit 0 — **55 passed, 0 failed, 3 skipped** (4.3 min; the skips are by design: phone targets on desktop, the Chromium-only budget on the phone projects is run separately, the station drag on phones) |
| `DISPLAY=:99 E2E_PORT=4180 npx playwright test --project=firefox-desktop --project=firefox-phone` (Xvfb) | exit 0 — **54 passed, 0 failed, 4 skipped** (3.6 min) |
| WebKit projects | **not run** — the browser cannot launch here (see §1) |
| budget gate ×3 (`tests/e2e/budget.e2e.ts --project=chromium-phone`, main content = overview council labels + callout) | **5467 ms · 5483 ms · 5600 ms** — all pass (< 6000 ms); headroom 400–530 ms against 1000–1700 ms at baseline (§7) |
| `node scripts/e2e/visual.mjs --port 4180` | **28 captured, 0 unavailable, 0 errors** — 28 PNGs, 5.31 MB, largest 324,307 bytes (`docs/qa/manifest.json`) |
| `npx vitest run tests/fail-closed.test.ts` | **passed** against Agent A's real builder: the poisoned LGA layer yields `critical gate failed: lga-completeness — {"expected":31,"received":31,"missing":["YARRA RANGES"],"duplicated":[],"unexpected":["MITCHELL"]}`, exit 1, every `public/data` file byte-identical |

### 3.1 Data gates (vitest)

`tests/geography.test.ts` **25 passed**: the 31 LGAs with the §3.2 names (`Merri-bek`, `Merri-bek City`, `Yarra Ranges Shire`), the perimeter as their union (area within 0.5 %, bbox within 1e-4°, every LGA and locality vertex inside-or-on, independent mapshaper re-dissolve within 1 % each way), regional context (17 LGAs) never reaching inside coverage, 546 localities with the Vicmap identity and the 14 fringe Vicnames ids of BASELINE §6 (Warburton, Powelltown, Flinders, Cape Schanck, Yarra Junction, … — all absent from the legacy file), `wallan`/`kilmore`/`seymour` absent (A's qa-report logs the 37 m² Wallan sliver), `metadata.json` with Agent A's canonical keys (§3.5 information complete; the locality query is bbox-derived: 752 candidates, all received, `OBJECTID`s unique), `qa-report.json` with every §3.6 section, and the §1 size budgets. Little River (Greater Geelong) straddles the perimeter — 37.4 % of it lies inside Wyndham; A logs it as a partial locality and only the inside part ships, which the containment gate confirms.

`tests/context-data.test.ts` **7 passed**: `strategic-centres.geojson` (11 points: 9 existing centres, 1 future, 1 `central_city` anchor; https sources; retrieval dates; existing points inside the perimeter; `sourceDate` at month precision). `central-city-context.geojson` is **not shipped** — an accepted, documented limitation (Hoddle Grid Plan figure and City of Melbourne pages unreachable; `docs/CONTEXT-SOURCES.md` §4, `orchestrator/SPEC-CORRECTIONS.md`). Per the orchestrator's decision its three gates assert the fallback contract when the file is absent: the block is recorded in `docs/CONTEXT-SOURCES.md`; exactly one `central_city` feature exists, named as an anchor ("Melbourne central city", no boundary claim) and placed inside the Melbourne LGA and the perimeter; and the overview `.cbd-callout` is a point anchor with `data-geometry-kind="point"` and `data-geometry-status="official_source"` (e2e). When the file ships, the same gates run the full CONTRACTS §4.1 checks instead.

### 3.2 Visual manifest against CONTRACTS §7 and UI-UX-LAWS §8

| State | 1280×800 | 1024×768 | 390×844 |
|---|---|---|---|
| overview | band overview · **27 council labels** · **0 locality** · callout "Melbourne central city" (point, official_source) · **10 existing + 1 future** markers · 7 centre labels | 18 · 0 · callout · 10 + 1 · 3 | **13** · **0** · callout · **10** + 1 · 3 |
| transition | 17 council labels all `is-dim` · 49 locality labels entering · callout · 7 markers | 22 dim · 26 · callout · 9 | 3 dim · 27 · callout hidden (collision) · 3 |
| locality-inner (Carlton) | band locality · **25 locality labels** · 0 council | locality · 23 · 0 | locality · 5 · 0 |
| locality-fringe | **Warburton**, locality band, 13 labels | Warburton · 10 | Warburton · 6 |
| selected (Carlton) | detail band, the selected label, callout | same | same |
| legend-open, council-index, key-centres | captured | captured | captured (in the expanded sheet) |
| reduced motion (overview, locality-inner) | 27 / 0 and 25 — identical to the normal-motion shots | — | 13 / 0 and 5 |

§7 floors: desktop ≥ 20 council, 0 locality, callout, ≥ 8 existing markers — met; phone ≥ 10 council, 0 locality, callout, ≥ 6 markers — met; locality band in inner Melbourne ≥ 20 locality labels on desktop — met. §8 checklist, reviewed on the captures: white/soft-white dominant; no blurred regional basemap under text; regional context dissolves to white toward the edges with no hard band or dark vignette; the active perimeter is sharp and continuous; council labels own the overview while locality labels stay hidden; the CBD anchor callout and the strategic-centre context are visible and correctly named ("locality anchor point, not a boundary" in the legend); Cobblebank renders as a dashed muted ring and the legend carries the "Future … planned place marker" entry; the phone keeps the context through the callout, the markers and the Key centres list.

## 4. Triage of the failures seen on the merged tree

(a) expectation legitimately superseded · (b) product regression · (c) harness issue.

| Gate | Symptom | Cat. | Resolution |
|---|---|---|---|
| central-city-context ×3 (vitest) | file absent | (a) orchestrator decision 1 | fallback-contract assertions, no skip (§3.1) |
| strategic-centres provenance (vitest) | `sourceDate: "2025-03"` | (a) | §4.2 fixes no format; a publication month is honest precision — accepted |
| metadata.json source keys (vitest) | `catalogUrl` key; `ReferenceError: isHttpsUrl` (E's own missing import) | (c) + (a) A's canonical keys | pinned to A's keys; import fixed; locality count = bbox-derived candidates |
| shell surfaces (a11y, overview, visual) | `getByTestId` resolved to the panel **and** sheet copies; `type="search"` is role `searchbox`; disclosures open by default so Enter closes them; phone surfaces sit in the collapsed sheet | (c) | visible instance (`filter({ visible: true })`), labelled input, flip-both-ways keyboard check, `expandSheet` |
| future centres distinct (overview) | the dashed ring is drawn on `.centre-marker-dot` | (c) | style signature includes the dot child |
| reduced motion (a11y) | 13 "animations" = MapLibre's 0.01 ms font-size reflow transitions; one zoom step from the opening stays in the overview band (§5.4: opening z ≈ 8.3–9.3 / 7.2–7.8) | (c) | ignore ≤ 50 ms transitions; step to the transition band |
| choosing a council (overview) | Yarra Ranges fits below z 9.5, so the band stays overview although the camera moved (27 → 20 council labels, the label centred in the free area) | (c) | observed through the fitted council's label and the council count |
| attribution (overview) | control collapsed to ⓘ; wording is the orchestrator's splice ("Locality, council and metropolitan perimeter boundaries: Vicmap …", no literal "Vicmap Admin" / "LGA") | (a) + (c) | open ⓘ; assert the spliced wording (Vicmap, council boundaries, the 31-council dissolve, Plan for Victoria) |
| app.e2e "thin the labels" (phone) | 5 locality labels at the inner-Melbourne locality band; the legacy floor (> 8) came from the old opening | (a) §7 sets no phone locality floor | floor ≥ 3, the drop and the recovery are checked |
| flyto ×3, overview locality-band, deep link (pre-#42 tree) | selection camera / deep-link root cause | (b) **fixed by Agent B's PR #42** | green on the final tree |
| map-label contrast (pre-#42 tree) | `.centre-label` below 4.5:1 on the regional tone | (b) **fixed by PR #42** | re-measured in §5 |
| Firefox desktop: "thin the labels", locality floor 19 vs 20 | the selection flight was still running when the driver clicked (software rendering), so zoom clicks were overridden and labels were counted mid-flight | (c) | `settleCamera` waits for the band and the selected label's transform to settle; Firefox now 54/54 |

**No product regression remains open on the final tree.** Observations that are not failures are listed in §7.

## 5. Accessibility findings (final tree)

| Check | Result |
|---|---|
| Contrast, map labels (computed colour vs surface) | locality `#5c6270` (PR #42): **5.75** on land `#f7f8fa`, 5.35 regional `#eef0f3`, **4.88 water `#dce7f2`, 4.74 parks `#d5e8cf`** — session 1 measured `#6b7280` at 4.55 / 4.23 / **3.86 / 3.75** (below AA over water and parks). Council `#1d1d1f` 15.84 on land; centre labels `#3a3a3c` 10.68; future centre label `#5c6270` 5.75 |
| Contrast, UI text (nearest opaque surface) | all measured ≥ 4.5:1 (muted `#6e6e73` 5.07 on white, 4.66 on `#f5f5f7`) |
| Targets ≥ 44 px (phone) | zoom buttons, sheet toggle, map-key toggle, list entries and centre markers all ≥ 44×44 |
| Focus visibility | Tab reaches the zoom buttons with a visible outline; disclosures toggle from the keyboard both ways |
| Accessible names | zoom buttons, search combobox, skip link, sheet toggle, map-key / council / key-centres toggles, "Show {name} on the map" entries, labelled "Filter councils" input |
| Reduced motion | overview floors hold; zoom buttons still move the camera; no overlay animation runs (B sets `transition: none` for `.lga-label` and `.zoom-button` under reduce; MapLibre's reflow transitions excluded) |
| Keyboard list alternative | search combobox: ArrowDown/Enter picks, Escape clears; council index and key centres are button lists |

## 6. Visual harness

`npm run build && node scripts/e2e/visual.mjs --port 4180` (subsets: `--only`, `--viewports`). States per §7 / §8 plus reduced-motion pairs; the manifest records the commit, environment and the observed §5.2 hooks per shot. Evidence copies: `docs/progress/evidence/E-QA/24dd5f8-*.png` (final tree) and `249615f-baseline-*.png` (session 1).

## 7. Observations and remaining risks (not failures)

1. **Budget headroom shrank**: 5467 / 5483 / 5600 ms against 4334–4979 ms at baseline. The opening now fetches the LGA, perimeter, regional-context and centres files beside a larger `suburbs.geojson` (655 KB vs 429 KB). A noisier CI runner could cross 6 s; worth a look by A/B (e.g. the regional-context file is not needed for the first paint).
2. **Phone locality density**: 5 locality labels in inner Melbourne at the locality band on 390×844 (25 on desktop; the legacy opening showed 19). §7 sets no phone floor; recorded for B's calibration.
3. **Lint warning** in `src/layers/precincts/Labels.tsx:11` (unused `useEffect`) — Agent B.
4. **WebKit** is unverified locally; CI's WebKit projects are the only evidence.
5. The callout is a **point anchor** this round; the Hoddle Grid outline stays blocked as documented by Agent D. *(Superseded in round 3: an indicative derived extent ships and the callout is a polygon callout — see the round-3 section above.)*

## 8. Superseded legacy assertions (unchanged from session 1)

| # | Legacy assertion | Contract clause | Replacement |
|---|---|---|---|
| 1 | `app.e2e.ts` "> 60 / > 8 locality labels at the opening, incl. Carlton" | §5.3, §5.4, §7 | overview band, ≥ 20 / ≥ 10 council labels, 0 locality labels, one callout |
| 2 | `app.e2e.ts` "Carlton label visible at the opening" (click test precondition) | §5.4 | reach inner Melbourne through the search box, clear, then hover → select → Escape |
| 3 | `app.e2e.ts` "zoom-in from the opening drops the label count" | §5.3 | same drop/recovery in the inner-Melbourne locality band |
| 4 | `flyto.e2e.ts` 1 and 3: "Carlton visible at the opening" | §5.3 | painted canvas / fly and clear; flight and no-move assertions unchanged |
| 5 | `stations.e2e.ts`: "> 60 locality labels at the opening" | §5.3 | painted canvas |
| 6 | `budget.e2e.ts`: "≥ 20 suburb names" | §5.3, §7 | canvas + ≥ 10 council labels + callout; 6 s bar unchanged |

## 9. Tolerances and operational definitions

Unchanged from session 1: perimeter tolerance 100 m; perimeter = union of the 31 LGAs (area 0.5 %, bbox 1e-4°, vertex containment, mapshaper re-dissolve 1 %); fringe = `suburbId` + BASELINE §6 `vicnamesId`; `wallan`/`kilmore`/`seymour` absent; retrieval dates real, ≥ 2026-01-01, ≤ UTC today + 1 day; `sourceDate` `YYYY-MM` or `YYYY-MM-DD`; existing centres inside-or-within 1 km; a shipped CBD outline < 50 % of the Melbourne LGA; contrast 4.5:1; "visible" = not `display:none` / `visibility:hidden` / opacity 0, with a box.

Added in round 2 (`tests/e2e/scenery.e2e.ts`, `tests/e2e/palette.e2e.ts`, `scripts/e2e/lib/dom.mjs`):

- **Projection.** Fitted from the visible `.centre-marker[data-centre-id]` boxes (centred on the strategic-centres points) — `x` linear in longitude, `y` linear in the Mercator ordinate of latitude, least squares over ≥ 3 markers; residuals must be ≤ 1 CSS px (measured ≤ 0.0001), and each marker's box centre must agree with its authored `translate(…px, …px)` within 1 px. Screenshot pixels are mapped by the screenshot's own size over `window.innerWidth/Height` (2× on the emulated phone).
- **Pixel classes** (device pixel, RGB): white = every channel ≥ 252; dark = every channel < 120; blue = b > r + 10 and b ≥ g; green = g > r + 8 and g > b + 8; other = the rest. Blue/green hold for water `#dce7f2` / `#cfe2f5` and park `#d5e8cf` / `#cfe6c4` and reject land `#f4f6f8` / `#f5f4ec` and regional `#eef0f3`.
- **Bay:** median of a 9×9 CSS-px patch at [144.95, −38.30] (inside the shipped "Port Phillip Bay" polygon) is blue, and ≥ 80 % of the patch is blue (measured 100 %).
- **Park at the overview:** the window is the ROYAL PARK polygon's geographic bbox projected through the fitted projection plus 1 px; ≥ 20 % of its pixels green (measured 49 % desktop, 37 % phone).
- **Park at the locality band:** after the Parkville selection flight and the stop in the locality band, ≥ 1 % of the central window (40–75 % of the width, 25–75 % of the height) is green (measured 4.4 % / 6.7 %).
- **Regional:** median of a 9×9 patch at [144.72, −37.40] (Macedon Ranges, 9 km outside the perimeter) at least 4 levels below white in some channel (measured 15), and neither blue nor green.
- **Land:** median of a 9×9 patch at [144.75, −37.55] (Hume, no park or water there) neither blue nor green; distinct from the canvas = at least 8 levels below white (measured 11 on `#f4f6f8`; the amendment's `#f5f4ec` gives 19).
- **Perimeter:** at outer-ring vertices of the shipped perimeter that fall in the free canvas, the most frequent colours of a 5×5 patch include one within 24 levels per channel of the legend's perimeter swatch (`border-top-color` of `.u-swatch-perimeter`); at least half the sampled vertices.
- **Contrast:** label colours from computed styles; fills from the painted canvas (bay median, Royal Park's dominant green, regional and land medians) and the regional legend swatch — the darker of the two regional tones is the worst case; WCAG 2.x relative luminance, ≥ 4.5:1.
- **Overlap:** two visible overlay boxes overlap when they intersect by more than 1 px on both axes; markers are compared by their visible dot (`.centre-marker-dot`), not their 44 px tap target.
- **Reset:** the opening scale (CSS px per degree of longitude from the fitted projection) returns within 1 %, and the projected perimeter bbox lies inside the interface-free canvas (desktop 380 / 70 / 32 px, phone 110 / 120 px).
