# Next-session prompt — start implementing the map-detail round

Paste the block below into the first session of the next round. It assumes this branch is merged (or at least available in the repository).

---

You are the orchestrator (Agent A lead) for Round 3 "map detail" of github.com/assadigit/Urbanica. The owner has approved the round; your job this session is Session 0 of the round, then launching the four lanes.

**Read first (in this order):**
1. `docs/SPEC.md` and `docs/DECISIONS.md`
2. `docs/map-detail-round/02-map-detail-project-design.md` — the project design (seven sessions, four lanes)
3. `docs/map-detail-round/map-detail-pack/spec-map-detail.md` — the round specification
4. `docs/map-detail-round/map-detail-pack/orchestrator/CONTRACTS-DETAIL.md` — the binding contracts, **especially section 9 (overlay layer control and brand logos)**
5. `docs/map-detail-round/map-detail-pack/orchestrator/ORCHESTRATION-MAP-DETAIL.md` and `OWNERSHIP-MANIFEST-DETAIL.md`
6. `docs/map-detail-round/01-feasibility-study.md` — the measured evidence behind every decision

**Owner decisions already made (record them in `docs/DECISIONS.md` during Session 0; do not re-ask):**
- The detail layers are **interactive overlays**: the legend becomes a layer control where every group is a tick-untick row with an icon (Streets & roads, Public transport with a bus sub-toggle, Affordable shopping, Landmarks, Parks, Taxi ranks). The choice persists per device. The base map never changes.
- **Supermarkets and chains draw with their own brand logos** (self-hosted MapLibre sprite built from `assets/shopping-logos/`), never labelled "affordable"; they appear only while the shopping overlay is on. Independents use class dots.
- Bus routes: sub-toggle of the public-transport overlay; on by default on desktop, off on phones.
- Train lines from zoom 11 in the locality band; V/Line drawn dashed inside the metropolis; SkyBus omitted.
- The 102 CBD-only street tiles are removed once the new set is live; labels use the system font stack (no glyph server); maximum zoom stays 16; tiles for zooms 14–15 only.
- Pinned places (missing from OpenStreetMap, coordinates checked against each place's own site): Footscray Market, Prahran Market, Costco branches, Panda Mart branches.

**Run Session 0 now** (checklist in `ORCHESTRATION-MAP-DETAIL.md`):
1. Baseline: `git status`, `main` commit, confirm the live site serves `main`, today's lint/test/build results; write `orchestrator/BASELINE-DETAIL.md`.
2. Apply the specification amendments in `spec-map-detail.md` section 6 to `docs/SPEC.md`; record the decisions above in `docs/DECISIONS.md`.
3. Contract commit: the `detail.json`, `transit.json` and `shopping.json` schemas in `src/core/contracts.ts`; the overlay flags in `src/core/store.ts` (`overlays`: streets, transit, bus, shopping, landmarks, parks, taxi; persisted in `localStorage` key `urbanica.overlays.v1`); copy `CONTRACTS-DETAIL.md` into `orchestrator/`.
4. Add `pmtiles@4.5.0` to `devDependencies` (build-time only). No runtime dependency is added.
5. Extend `scripts/ci/lane-check.mjs` with the paths in `OWNERSHIP-MANIFEST-DETAIL.md` (including `public/data/detail/`, `public/data/transit/`, `public/sprites/`, `assets/shopping-logos/`).
6. Commit the fixture `tests/fixtures/detail-tiles/` — 24 tiles from the proof-of-concept build, `detail.json`, transit line cut-outs, `shopping.json`, a stub sprite — all rebuildable with the scripts in `docs/map-detail-round/spike/`.
7. Create the integration branch `integration/map-detail` and four worktrees from the contract commit: `agent/a-tiles`, `agent/b-map-layers`, `agent/c-ui-shell`, `agent/e-qa`.
8. Launch the four lanes with the prompts in `docs/map-detail-round/map-detail-pack/docs/prompts/` (A tiles and transit, B map layers, C interface/overlay control, E QA), each as its own sub-agent session. Merge order for their pull requests: A → B → C → E. Sessions 1–2 run in parallel; Sessions 3–6 are in `spec-map-detail.md` section 5.

**Hard rules that do not move:** static site on the Cloudflare Workers free plan (no Worker script, no R2, no third-party tiles at run time, no glyph server, no API keys); under 15,000 files and no file over 1 MB under `public/data/`; nothing hand-placed except the pinned places; every agent works in its own worktree and branch, never weakens a test, never claims a command it did not run, and never deploys — only the orchestrator deploys, in Session 5.

The owner will supply the GitHub token (and, at release time, the Cloudflare token) in chat. Never print or commit a token.

Key measured facts you will need (details in the feasibility study): 12,446 tiles / 42.7 MB at zooms 14–15; transit line files about 1 MB from the official GTFS (CC BY 4.0); 1,886 affordable-shopping places in the index; the proof-of-concept build takes under a minute and its scripts are in `docs/map-detail-round/spike/`.

End the session with `orchestrator/BASELINE-DETAIL.md` committed, the contract commit pushed, the four worktrees created, and the four agent prompts printed ready to paste.
