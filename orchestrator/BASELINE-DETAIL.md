# Baseline Report — map-detail round, Session 0 (orchestrator)

Recorded 29–30 December 2026 (UTC+8) before any lane work. Every number below was measured in this session; commands are reproducible. Round pack: `docs/map-detail-round/` (v1.3), contracts: `orchestrator/CONTRACTS-DETAIL.md`.

## 1. Repository state

| Item | Value |
|---|---|
| Repository | `https://github.com/assadigit/Urbanica` (public; default branch `main`) |
| `main` at session start | `8593d7e` (clone 23:31 +08) |
| `main` during Session 0 | moved to `0c76a5c` — PR #63 (rent index on the affordability tile, from the owner's `owner/rent-index-tile` branch) merged 23:53 +08; integrated into this round's branch by `git merge origin/main` (commit `e881a1d`), no conflicts |
| Integration branch | `integration/map-detail` from `main` (`0c76a5c`), Session 0 tip below |
| Working tree at checkout | clean (`git status --short` empty) |
| Superseded work | an earlier attempt of this round to the pre-v1.3 pack (grouped legend with a single bus switch, chains as named pins, **no overlay control, no brand logos** — QA'd to a release candidate but never merged to `main`) is preserved verbatim on `archive/map-detail-pre-v1.3` (tip `e53add2`, branches `agent/{a,b,c,d}-detail`). Its GTFS-derived transit geometry (feed of 14 November 2026) and its checked pinned coordinates are reused in the fixture; its build scripts on `agent/a-detail` are a reference for lane A. Nothing was deleted. |
| Open pull requests | none against `main` |
| Deploy job | `.github/workflows/ci.yml` → `npx wrangler deploy` on every push to `main` (workflow "deploy to Cloudflare"); `wrangler.jsonc` is assets-only (`./dist`, SPA fallback) — no Worker script, no R2 |

## 2. Live deployment check

- `https://urbanica.urbanica.workers.dev/` serves **`main` @ `0c76a5c` byte-identically**: a clean `npm ci` + `npm run build` of `0c76a5c` reproduces `assets/index-CRuKdeov.js` (441,112 B) and `assets/MapCanvas-wnNSVPzM.js` exactly as served; `GET /data/rent-index.json` (added in `0c76a5c`) answers `200 application/json` 136,098 B; the deploy workflow run for `0c76a5c` concluded `success` (23:53:31Z +08). The Playwright matrix for `0c76a5c` was still running at baseline time — a CI item, not a deploy blocker.
- `GET /data/detail.json` answers `200 text/html` (the SPA fallback) — no detail set exists on `main` yet, as expected. The 102 CBD-only street tiles are live (`/data/streets/16/59155/40212.pbf` → 200, 6,330 B).
- Cloudflare's edge served some probes a cached `index.html` (`cf-cache-status: HIT`); the asset and data-file checks above are from the current deployment and are the evidence for "live = `main`".
- Rollback for this round: revert the round's merge commit on `main` (CI redeploys the previous tree). The site never changes until Session 5.

## 3. Gates

| Command | `main` @ `0c76a5c` (local, clean `npm ci`) | Contract commit (this branch, local, clean `npm ci`) |
|---|---|---|
| `npm run lint` | exit 0 — 203 files, 0 errors | exit 0 — 208 files, 0 errors |
| `npm test` | exit 0 — 55 files, 710 passed, 2 skipped | exit 0 — 55 files, **724 passed**, 2 skipped (adds 14 tests: the §9 overlay store, the `detail.json`/`transit.json`/`shopping.json` schemas) |
| `npm run build` | exit 0 — `index-CRuKdeov.js` (identical to live) | exit 0 — `index-BZ7pxwCb.js`, `MapCanvas-*.js` 1.09 MB, `dist/data` as on `main` |
| `npm run e2e` | not run locally at baseline (CI matrix green on `95c411b`, in progress on `0c76a5c`) | not run (Session 0 adds no browser-visible change; the lanes own the e2e suites) |
| `node scripts/ci/lane-check.mjs` | — | extended this session with the four map-detail lanes (`agent/a-tiles`, `agent/b-map-layers`, `agent/c-ui-shell`, `agent/e-qa`, allow/deny lists per `OWNERSHIP-MANIFEST-DETAIL.md`); smoke-tested against the pushed integration branch |

Operational note (measured, worth remembering): building after `npm install` instead of a clean `npm ci` produced different content hashes than CI (a dependency in the installed tree drifted while the lockfile stayed clean). The shared `node_modules` the worktrees symlink to was reinstalled with `npm ci` after `pmtiles@4.5.0` was added; lanes must never run `npm install` (already an AGENT-RULES law).

## 4. Session 0 changes on `integration/map-detail`

| Commit | What |
|---|---|
| `99f3010` | `docs/map-detail-round/` merged from `research/map-detail-round` (feasibility study, project design, shopping research, pack v1.3, spike scripts, images) |
| `d0fecc4` | `docs/SPEC.md` amendments (spec §6, reconciled with the v1.3 owner decisions — overlays and brand logos); decisions recorded in `docs/DECISIONS.md`; zoom-band amendment in `orchestrator/CONTRACTS.md` §5.3 |
| `b6662a1` | Contract commit: `orchestrator/CONTRACTS-DETAIL.md` (pack copy + the V/Line dashed rule from decision item 4); `detailTilesMeta`, `transitMeta`, `shoppingIndex` Zod schemas and the `DATA` paths (tiles, transit, shopping, sprite) in `src/core/contracts.ts`; the `overlays` flags (`streets, transit, bus, shopping, landmarks, parks, taxi`, localStorage `urbanica.overlays.v1`, bus off on phones ≤768 px) in `src/core/store.ts` + tests; `pmtiles@4.5.0` devDependency (BSD-3, build-time only; lockfile +11 lines, nothing else moved); `scripts/ci/lane-check.mjs` extended |
| `ca28008` | Fixture `tests/fixtures/detail-tiles/`: 24 curated tiles (CBD z14 ×5 + z15 ×12, Footscray z15 ×6, one zero-byte bay tile `15/29580/20120`), `detail.json`, transit cut-outs (30 train / 24 tram / 75 bus, real GTFS geometry), `shopping.json` (281 stores incl. every Costco and Panda Mart branch and the pinned markets), stub shopping sprite (14 placeholder icons, 1× and 2×). Rebuild: `docs/map-detail-round/spike/build-fixture.cjs`; provenance and placeholders in `tests/fixtures/detail-tiles/README.md` |
| `e881a1d` | merge of `main` (`0c76a5c`: rent index on the affordability tile) |
| `aae1389` | `orchestrator/BASELINE-DETAIL.md`, `docs/PROGRESS.md` |
| `91adb6b` | lane-check fix: the deny list actually denies (fixture paths are now rejected for Agent E) — caught by the Session 0 smoke test |

Session 0 tip: **`91adb6b`** (the worktrees and lane branches start here; pull-request base: `integration/map-detail`). Pull-request creation was verified against the GitHub API (a probe between identical branches returned the expected 422 "no commits", which proves the credentials reach PR creation); the `gh` CLI is not installed in this environment — lanes use the API.

Measured fixture facts: 657,580 bytes of tiles (largest 76,786), 954,281 bytes total — larger than the contract's "about 400 KB" estimate because the CBD tiles are the densest in the metropolis; no budget applies to the fixture. Train `colour` values in the transit cut-outs are documented placeholders (`#0b5cab` Metro, `#8d4b9e` V/Line) until lane A writes the real GTFS `route_color` values.

## 5. Worktrees and lanes

Created from the Session 0 tip (all include the fixture and the round docs), each with a symlinked, lockfile-exact shared `node_modules`:

| Worktree | Branch | Prompt |
|---|---|---|
| `worktrees/a-tiles` | `agent/a-tiles` | `docs/map-detail-round/map-detail-pack/docs/prompts/A-tiles.md` |
| `worktrees/b-map-layers` | `agent/b-map-layers` | `docs/map-detail-round/map-detail-pack/docs/prompts/B-map-layers.md` |
| `worktrees/c-ui-shell` | `agent/c-ui-shell` | `docs/map-detail-round/map-detail-pack/docs/prompts/C-ui-shell.md` |
| `worktrees/e-qa` | `agent/e-qa` | `docs/map-detail-round/map-detail-pack/docs/prompts/E-qa.md` |

Merge order A → B → C → E against `integration/map-detail`; sessions 1–2 run in parallel; only the orchestrator deploys (Session 5).
