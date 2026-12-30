# Round 3 map detail — orchestrator finalization report

**Session:** orchestrator (Agent A lead), Round 3 "map detail", pack v1.3 — finalization audit of 30 December 2026.
**Scope of this session:** Session 0 (baseline, contract commit, fixture, worktrees, lane launch), the merge waves of the lanes' Sessions 1–3 (PRs #68–#78), two integrations of `main` (`e53add2c`, then `9b9b1d00` resolving the owner's parallel pre-v1.3 release #66 in the v1.3 pack's favour), the release-blocking defect fixes with independent verification, the brand-logo requirement workbook, the self-sourced brand-logo set (13 of 14 chains), and this audit.

**Specification and trackers:** [docs/map-detail-round/spec-map-detail.md](../docs/map-detail-round/spec-map-detail.md) (v1.3) · [orchestrator/CONTRACTS-DETAIL.md](CONTRACTS-DETAIL.md) · [docs/DECISIONS.md](../docs/DECISIONS.md) "Map detail everywhere" (29 December 2026) · [docs/SPEC.md](../docs/SPEC.md) · [docs/PLAN.md](../docs/PLAN.md) · [docs/PROGRESS.md](../docs/PROGRESS.md) (current-round paragraph) · [orchestrator/BASELINE-DETAIL.md](BASELINE-DETAIL.md).

---

## 1. Requirement status (Round 3, pack v1.3)

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Session 0: baseline, SPEC/contract amendments, contracts commit (`contracts.ts`, `store.ts`, lane-check, pmtiles, fixture), integration branch + 4 worktrees, lane launch | **Complete, verified** | `BASELINE-DETAIL.md`; lane PRs all merged |
| 2 | Detail tiles z14–15, whole metropolis, self-hosted (A) | **Complete, merged** (#70, #73) | 12,467 files of the 15,000 budget; CBD-only tiles retired |
| 3 | GTFS transit: train lines from z11 (V/Line dashed, SkyBus omitted), tram from 12.5, bus data (A) | **Complete, merged** (#70) | Real PTV colours in the fixture rebuild |
| 4 | Map layers: roads hierarchy, rail/tram, stops, taxi ranks, rivers, small parks, landmarks, native labels, shopping pins, lazy loading (B) | **Complete, merged** (#68, #78); **C-5 and C-6 remain** | C-5: `hiddenLayerIds` must hide bus layers when transit off; C-6: stale attribution segment |
| 5 | Interactive overlay control: tick-untick legend rows with icons, persistence (`urbanica.overlays.v1`), bus sub-toggle (C) | **Complete, merged** (#69, #74); **§9 full-matrix recheck remains** | DOM gates green; pixel gates await E's camera model |
| 6 | Pinned places: Footscray Market, Prahran Market, Costco, Panda Mart | **Complete via B's name-list stand-in** (#78); **A's `pinned: true` per-store flag remains** | shopping.json schema ready |
| 7 | Brand logos: sprite build, official marks, never "affordable", only while shopping overlay on | **Complete with one documented exception** — 13 of 14 delivered, pixel-verified, 35,043 B of 153,600 B budget (commit `ca2742b2`); Panda Mart on the placeholder | `assets/shopping-logos/README.md` (full source/licence record); workbook `docs/map-detail-round/brand-logos-needed.xlsx` |
| 8 | Quality gates (E) | **Partially merged** (#72, #76): opening-view fetch gate and main-content budget (5757 ms of 6000 ms) fixed and independently verified. **The six detail gates were red on a diagnosed camera-model defect — E fixed them off this branch**: PR #81 (`agent/e-qa → integration/map-detail`) carries the drag-centre camera model ("post-B rerun 13/13 green"), the release-capture harness, the 60-frame capture set, the label-overlap measurement, the coast gate, the QA report and the SPEC-COMPLIANCE re-score. **Open, unmerged.** | PR #81; E's branch tip `951400f6` |
| 9 | Session 4: release verification | **Not done** — blocked on merging #81 and re-merging `main` | — |
| 10 | Session 5: merge PR #61 to main, deploy, live checks (orchestrator only) | **Not done** | Cloudflare token rotation first |
| 11 | Housekeeping: reconcile stale PRs #62, #65; token rotation (owner) | **Not done** | Both tokens were pasted in chat |

**Overall program (docs/SPEC.md, docs/PLAN.md):** the MVP is live; Round 2 fill-phase items (remaining inner-Melbourne content, custom domain) and Round 3 Sessions 4–5 remain. The program is **incomplete** — by design, the round continues in the next session.

## 2. Preservation state

| Item | State |
|---|---|
| Branch / HEAD | `integration/map-detail` @ `787caa2a5e9b7674c2b89fa2b3378ebc23e7614f` (+ this report's commit on top) |
| Remote | `origin` = `https://github.com/assadigit/Urbanica.git`; branch in-sync before this commit; re-verified after push (§4) |
| Release PR | **#61 open** (`integration/map-detail → main`); `mergeable_state: unknown` — GitHub had not recomputed after `main` advanced (see §3) |
| Lane branches | `agent/a-tiles`, `agent/b-map-layers`, `agent/c-ui-shell`: all round work merged into integration (verified: `git log integration..origin/<branch>` empty at audit time). A and E each later pushed a **docs-only finalization-audit commit** on their own branches (`c30bf64d` on A, `951400f6` on E — the owner ran the finalization protocol across the parallel sessions); preserved on the remote, unmerged, safe to merge or archive next session. `agent/e-qa` is additionally **ahead with E's Session-3/RC work** — PR #81 open, preserved, unmerged |
| Archive | `archive/map-detail-pre-v1.3` on the remote @ `e53add2c` (verified via `git ls-remote`) |
| Worktrees | `worktrees/{a-tiles,b-map-layers,c-ui-shell,e-qa}` — all clean, zero unpushed commits (a-tiles carries an untracked `node_modules` symlink; never committed, by rule `de09c4c3`) |
| Stashes / submodules / detached HEADs | none |
| Outer sandbox | `scripts/build-logo-workbook.py` **preserved into the repo** at `docs/map-detail-round/spike/build-logo-workbook.py` (regeneration verified cell-identical to the committed workbook). `download/urbanica-brand-logos-needed.xlsx` is the session-scoped copy of the committed workbook. `.tmp-render-check.mjs` was a throwaway render probe; its evidence is recorded in the logos README. |
| Lost with the sandbox recycling | `/tmp/logos/` (raw sources + processing script) and the e2e logs — **no loss**: the processed marks, sources, preparation and verification records are all committed (`assets/shopping-logos/`, `public/sprites/`); gate numbers are recorded in PROGRESS.md |
| Credentials | `~/.git-credentials` was wiped by the sandbox recycling and restored during this audit with the owner-supplied PAT (never printed, never committed) |

## 3. Audit findings (fresh this session)

1. **The sandbox was recycled between turns**: `/tmp` cleared, `~/.git-credentials` lost (restored), the checkout remounted (`/home/z/my-project/Urbanica`; same object store — worktree list and history confirm identity). No repository damage.
2. **`main` advanced** `20f538fd → 9f8d4bcf` (PRs #80–#85: content gap-fill batches 2–4, search-everything, search index v2 with street addresses, search polish with brand logos). **Conflict surface with PR #61:** `src/core/contracts.ts`, `src/i18n/en.ts` (+48 lines of search keys), `orchestrator/CONTRACTS-DETAIL.md` (amended on main). No overlap on `shopping.json`, sprites, logo assets, `store.ts`, e2e helpers. PR #61's `mergeable_state` is `unknown` pending GitHub's recompute — the next session resolves it by merging `main` into integration and reconciling those three files.
3. **Panda Mart on `main` is a recreated badge, not an official mark** (`public/brand-icons/panda-mart.svg`, comment: "recreated from the chain's storefront signage"). It serves the search feature. The map sprite's documented standard is official/Commons marks only ("nothing recoloured, restyled or redrawn"; the build "never a fabricated trademark"). **Do not promote it to `assets/shopping-logos/panda-mart.png` without an explicit owner decision** — the placeholder remains until the official mark arrives or the owner accepts the recreation.
4. **PR #86** (`agent/map-ui-fixes → main`) is a parallel line touching legend/UI — reconcile awareness for Sessions 4–5.

## 4. Remote verification (after the final push)

- `git fetch origin` → `origin/integration/map-detail` advanced to this report's commit; local `HEAD` == remote tip (SHAs compared).
- `git ls-remote origin integration/map-detail` returns the same SHA (evidence command output in the session log).
- `git status` clean; `git log origin/integration/map-detail..HEAD` empty.
- PR #61 open against the branch; PR #81 open from E's branch into it.

## 5. Tests and checks performed (this session's final state)

- Unit/lint/build/data gates: green locally (66 files, 922 passed) and on GitHub Actions (CI run on `787caa2a`: **success**).
- Playwright on `787caa2a`: WebKit and Firefox projects fully green; Chromium fails exactly the six documented expected-red detail gates (camera model — fixed on E's unmerged PR #81); the Playwright collection break the second `main` merge introduced is fixed (`7d7d2a3f`). Desktop local run: 44 passed, 2 skipped (both legitimate project-conditional skips), 6 failed (the six gates).
- The earlier "51 failures" alarm was environmental (missing `chromium_headless_shell-1260` in the recycled sandbox), not code.
- Sprite: 35,043 of 153,600 bytes; every icon cell pixel-verified; live render probe clean.

## 6. Remaining work (ordered) and continuation decision

**NEXT SESSION REQUIRED.** The round's remaining work, in order:

1. Merge **PR #81** (E's drag-centre camera model, gates, captures, QA report) into `integration/map-detail`; re-run the full matrix — the six red detail gates should go green (E recorded "post-B rerun 13/13 green").
2. Merge `origin/main` (`9f8d4bcf` or later) into integration; reconcile `src/core/contracts.ts`, `src/i18n/en.ts`, `orchestrator/CONTRACTS-DETAIL.md` in the v1.3 pack's favour where they conflict; re-run gates. Update PROGRESS.md.
3. Agent B: C-5 (`hiddenLayerIds` hides bus layers when transit off) and C-6 (drop the stale attribution segment); the `ZoomButtons` `zoomIn({around})` anchor if E's model requires it.
4. Agent A: `pinned: true` per store in `shopping.json` (replaces B's name-list stand-in).
5. Agent C: §9 full-matrix overlay recheck over B's merged layers; theme-mirror extension.
6. Panda Mart logo: owner decision — official mark, or accept main's recreated badge for the map sprite (current standard says placeholder until an official mark).
7. Session 4: release verification (all gates green, budget re-measured on a main push, captures reviewed).
8. Session 5: merge PR #61 to main, deploy to Cloudflare Workers (static assets only, free plan — no Worker script, no R2, no third-party tiles, no glyph server, no API keys), live curl/browser checks. Reconcile PRs #62, #65 (and check #86) at release.
9. Owner rotations: Cloudflare token before Session 5; GitHub token after the round merges (both pasted in chat).

**Acceptance criteria:** all six detail gates green with no `expected-red` annotations left; unit gates ≥ 922 passed; the full Playwright matrix green on the integration tip; main-content budget < 6000 ms on the main push; PR #61 merged with a green matrix; the live site serves the detail tile set with zero third-party runtime requests and no file over 1 MB under `public/data/`.

## 7. Final verdict

**Session's assigned work: COMPLETE** (Session 0, merge waves, two main integrations, defect fixes, logo workbook, 13/14 logo delivery, finalization).
**Overall program: INCOMPLETE** (Round 3 Sessions 4–5 and the items in §6 remain; Round 2 fill-phase items remain).
**Preservation: PRESERVED — SAFE TO CLOSE.** Every durable artifact of this session's work is committed and pushed to GitHub; the only unmerged follow-on work (E's PR #81) is itself preserved on the remote with an open PR. Nothing of value remains only in this sandbox.

---

# Continuation-session finalization audit (30 December 2026, evening)

**Session:** the Round-3 closing continuation — the budget breach repair and the round's final acceptance. The earlier audit above left §6 items 1–8 open; this session closed all of them (the #81 merge, the main reconciliation wave, C-5/C-6/pinned/§9, the Panda Mart decision, PR #61's release — carried with the earlier part of this continuation — and the last open item, the main-content budget on the main push).

## The session's work

The budget gate failed on the main pushes (6229/6186 ms on `d20d0b33`, 6487 ms on `cb12322f`) while the wire content was byte-identical to the 5757 ms release: the regression was bootstrapping, not bytes (a CI trace showed the suburbs file gating the map mount, the suburbs preload contending ~1 s of throttled pipe with the entry script, and MapLibre's worker fetched only after the map chunk parsed). **PR #115** (`orchestrator/opening-budget`, merge `20de4e38`): the map mounts on the overview hierarchy — the council labels and the CBD callout are the main content and need none of the 655 KB localities, which stream in behind through the diffed setStyle (data.ts's documented phase order); `index.html` preloads only the five hierarchy files (amending REQUEST C-2's mechanism for the files the main content actually waits on) and the localities fetch is held back until the map code has landed; the worker asset is warmed at entry evaluation through the URL-only `?worker&url` import. The new main rounds (walkability #112, Melbourne boundary overlays #114) were merged in first (`0b859615`). Measured on the main push: **4564 ms** (budget job, run 52726086629); locally 4545–5020 ms on the machine that read 6135–6944 ms before the fix. No test was weakened — the 6000 ms bar, profile and operationalisation are untouched.

## Requirement status (the earlier §6 list, closed)

| # | Item | Status |
|---|---|---|
| 1 | Merge PR #81, six red gates green | **Complete** (13/13; no expected-red annotations) |
| 2 | Merge main, reconcile in the pack's favour | **Complete** (final: PR #110 `d20d0b33`) |
| 3 | B: C-5, C-6, zoom anchor | **Complete** (#95; release merge; not needed by E's model) |
| 4 | A: `pinned: true` per store | **Complete** (#89) |
| 5 | C: §9 full-matrix recheck, theme mirror | **Complete** (#92) |
| 6 | Panda Mart logo | **Complete** (owner-supplied official mark; all 14 chains) |
| 7 | Session 4 release verification | **Complete** |
| 8 | Session 5 release + deploy + live checks | **Complete** (#61 `475974c2`, #110, #115 `20de4e38`) |
| 9 | Budget < 6000 ms on the main push | **Complete this session** — 4564 ms (#115) |
| 10 | Owner token rotations | **Superseded** — the owner supplied fresh credentials in the closing chat (the old GitHub PAT now 401s; the new one verified working; never printed, never committed) |

**Acceptance criteria, final:** six detail gates green, no expected-red annotations ✓ · unit 1235 passed / 2 skipped (≥ 922) ✓ · full Playwright matrix green on the tip ✓ · budget 4564 ms < 6000 ms on the main push ✓ · live site serves the detail set with zero third-party runtime requests ✓ (the live deploy's entry chunk `index-DAZDqkTw.js` is byte-identical to a fresh build of `20de4e38`; the five hierarchy preloads are live).

## Preservation state (audited after a full sandbox recycle mid-finalization)

- `origin/main` = `20de4e388bfad60f2f92b95401aea7be8125f04c` (PR #115's merge); local `main-work` fast-forwarded to it; `git ls-remote` matches; zero local-only commits; working tree clean.
- `orchestrator/opening-budget` @ `5a24aac9` on the remote — fully merged into main via `20de4e38`.
- The recycle restored a stale pre-commit working snapshot; every byte of it was verified to already live on `origin/main` before discarding (the only difference was the walkability round the remote had merged in).
- The lane worktree directories were lost with the recycle; their tips (`7499a8c5`, and the remote agent-branch tips `b65aec63`/`598da01a`) are all ancestors of `main` — no work lost. The stale worktree registrations remain recorded but harmless.
- The diagnostic budget probe and the CI trace extraction were `/tmp` throwaways, wiped by the recycle — their methodology and every reading are recorded durably in PR #115's body and docs/PROGRESS.md.
- Credentials: restored from the owner's closing chat (GitHub PAT verified 200 on the repo API; stored in `~/.gh-api-token` and `~/.git-credentials`, never printed, never committed).

## Remaining work (outside this round's brief)

Round 4 PRs #101/#105/#106 (retail → services → curated lists stack, open against main), C's docs-only PR #111 (against integration/map-detail), and PR #88 (workflow kit) — all preserved on the remote with open PRs. Round 2 fill-phase items per docs/PLAN.md. None block this round's acceptance.

## Final verdict

**Session's assigned work: COMPLETE** — the Round-3 brief's every ordered item and acceptance criterion, including the budget repair this session.
**Overall program: COMPLETE for Round 3** (map detail, pack v1.3); Rounds 4+ continue per docs/PLAN.md with open PRs.
**Preservation: PRESERVED — SAFE TO CLOSE.** Nothing of value remains only in this sandbox; every artifact is committed and pushed.
