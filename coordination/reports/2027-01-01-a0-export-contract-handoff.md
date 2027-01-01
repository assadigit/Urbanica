# Agent Handoff Report — A0 / Wave 1 PR 1 (Urbanica Refactor Sprint)

> Handoff rather than finalization: A0's next Wave 1 PRs (D6 `--passWithNoTests` removal; the A8 allow-list tightening) arrive as separate prompts, and PR #138 awaits review.

**Date:** 2027-01-01 (UTC)
**Agent:** A0 — Builder / Wave 0 and Wave 2
**Assignment:** Wait for `refactor/READY` on `refactor/integration` (poll every 5 minutes, 4-hour cap; no branch or implementation before it), then open one PR into `refactor/integration` from the current tip implementing ruling R17 — a vitest snapshot of the public exports of `src/map`, `src/layers`, `src/features`, `src/measure`, `src/toolkit` and `src/core` — with the kit §5 PR body, wait for R10 4/4 `success` on the exact head, and record the PR number and head in `refactor/status/a0.md`. Do not merge.
**Program tracker:** `refactor/status/a0.md` (this PR) and the orchestrator's `refactor/status/orchestrator.md` on `refactor/o-board` (no `coordination/trackers/` entry: the program keeps its status files in `refactor/status/`).

## 1. What was done

- **Gate.** Baseline reproduced read-only at the integration tip `665d00a3` before READY (Node 24.24.0; `npm test` 100 files, 1512 passed | 2 skipped). The release PR #131 was merged into `main` as `124bf96488734bac5173628c02cf255dce83344d` (14:21:24Z) and the orchestrator created `refactor/READY` at `28e50e081c45683bd2b765e209debfeae9e0ac62` (14:44:07Z). A0 read the READY file on the fetched `origin/refactor/integration` at 14:46:32Z and branched from `28e50e08` afterwards. Before that moment no branch was created and no tracked file was edited; the pre-READY work was read-only analysis plus two short-lived untracked probe files under `src/core/` (deleted within minutes, never staged).
- **PR #138** — https://github.com/assadigit/Urbanica/pull/138 (`refactor/a0-export-contract` → `refactor/integration`), opened 14:58Z. Implementation commit `0527fd33da389059b0a7608abb530cfc6f4404a9`: `src/core/exportContract.test.ts` and `src/core/__snapshots__/exportContract.test.ts.snap` (two new files in A0's `src/core/`; no existing file, dependency, config or workflow touched).
  - Per area, every non-test module that exports something is pinned with its sorted export names; type-only exports carry a `type ` prefix, the default export reads `default`. Baseline at `28e50e08`: 121 source files, 118 modules with exports, 733 exports (594 values, 139 type-only).
  - Static listing through Vite's `parseAst` with the language of each file's extension; no module is executed. Export forms the collector does not list (`export *`, `export =`, `export as namespace`, unknown binding patterns) fail the test.
  - `vite` is loaded through a non-literal dynamic import: its type entry references `node` types, and a static import from `src/` makes `tsc --noEmit` report TS2578 (unused `@ts-expect-error`) in nine existing tests. Reproduced: 9 errors with the static import, 0 with the dynamic one (`@types/node` files in the program: 83 vs 0).
- **Verification on `0527fd33`** (all commands run in the branch worktree): `npx vitest run src/core/exportContract.test.ts` → 10 passed, stable on a second run; `npm test` → 101 files, 1522 passed | 2 skipped (1524) = 1,514 + 10; `npm run lint` → 332 files clean; `npx tsc --noEmit` → exit 0; `npm run build` → exit 0 with the baseline entry chunk `index-BYKLZWFf.js` (1,560.61 kB, 429.78 kB gzip); `node scripts/ci/lane-check.mjs --self-test` → 52 cases passed; lane-check on the branch against `origin/refactor/integration` → exit 0; `npm run format:check -- --changed --since="origin/refactor/integration" --no-errors-on-unmatched` → `Checked 1 file`, exit 0.
- **Independent cross-checks.** The snapshot equals an independent listing made with `node:fs` and a separate walker (0 of 6 areas differ). The 594 value exports equal the runtime `Object.keys()` of all 118 modules imported under vitest/jsdom (0 mismatches). A line-level count of `export` statements (725 declarations + 8 names through `{ … }` lists) also gives 733.
- **Mutations** (each applied, run, reverted; the tree is byte-identical afterwards): adding an export to `src/core/store.ts`, renaming `openingPadding` in `src/map/bounds.ts`, turning `export type { Padding }` into `export { Padding }` in `src/map/selection.ts`, a new exporting module under `src/toolkit/`, and `export * from "./store"` in a new `src/core/zzStar.ts` — each fails exactly the affected area's test (the last one fail-closed: `ExportAllDeclaration is not listed`); `-u` regenerates (`1 updated`).
- `refactor/status/a0.md` updated with PR #138, the branch and the SHAs.

## 2. Preservation record

| Branch | Full commit SHA(s) | Pushed | Remote verification | How verified |
|---|---|---|---|---|
| `refactor/a0-export-contract` | `0527fd33da389059b0a7608abb530cfc6f4404a9` test(core): cross-lane export contract (ruling R17) | ✔ | ✔ | `git ls-remote origin refs/heads/refactor/a0-export-contract` head match and `git branch -r --contains` after `git fetch origin refactor/a0-export-contract`, 2027-01-01 14:57Z; PR #138 head `0527fd33…` read through the API |
| | (this report's docs commit) | ✔ | ✔ | becomes the branch head; its full SHA is in the PR #138 body and in A0's head comment on #138 — a commit cannot contain its own SHA |

## 3. Inspection results (SESSION_FINALIZATION_PROTOCOL Step 2)

- Tracked changes: `refactor/status/a0.md` — committed in the docs commit; nothing else modified (`git status` clean after it).
- Staged vs unstaged: files staged by explicit path only (`git add <path>`); nothing left staged or unstaged.
- Untracked files: `src/core/exportContract.test.ts` and `src/core/__snapshots__/exportContract.test.ts.snap` — committed. Two temporary probes (`src/core/zz-runtime-probe.test.ts`, `src/core/zz-glob-probe.test.ts`) — deliberately discarded (scratch cross-checks, never staged; their results are recorded in §1).
- Relevant ignored files: `node_modules/` (npm ci), `dist/` (from `npm run build`) — build products only; no work in them.
- Local commits: all pushed.
- Stashes: none.
- Worktrees: one clone, one branch; no extra worktrees.
- Subagent outputs: none (A0 spawns no sub-agents).
- Deliverables outside the repository: session tooling in the sandbox workspace (`scripts/poll-ready.sh` and its log, `scripts/export-contract-probe.mjs` with its JSON output, `scripts/check-snapshot.mjs`, `scripts/gh-api.sh`, a draft of the test) — reproducible scratch, not needed once the PR exists; the evidence they produced is in §1 and the PR body. The sandbox is disposable. `~/.git-credentials-a0` holds the GitHub token (never printed, never committed).

## 4. Status declaration (the four statuses are separate)

- **Session complete:** ✔ — the gate was honoured, PR #138 is open from the integration tip with the kit §5 body, and `refactor/status/a0.md` records the PR number and the branch; R10 4/4 `success` on the exact head is being awaited and reported (see §5).
- **Preservation complete:** ✔ — SHAs in §2, each remotely verified.
- **Integration complete:** ✘ — PR #138 is open and unmerged (A0 never merges); it needs the orchestrator's R8 review and A9's `APPROVED <full-head-sha>` on the exact head.
- **Program complete:** ✘ — Wave 1 has just started (the sprint's program status is the orchestrator's to declare).

## 5. Unfinished work

- **PR #138 review:** R10 4/4 on the exact head, the orchestrator's review, A9's approval, merge by the orchestrator. If `refactor/integration` advances first, A0 merges it into the branch with a merge commit (R11).
- **D6 (`--passWithNoTests` removal in `package.json`)** — A0's next PR, by separate prompt; A6 then adds the floor (the count is now 1,524).
- **A8 allow-list tightening in `scripts/ci/lane-check.mjs`** (D4: `agents/`, `orchestrator/`, `docs/prompts/`), flipping the self-test case — its own PR before A8's first PR, by separate prompt.
- Wave 2 (cross-folder cycles and the cycle regression test), routing T7 (`setupFiles` in `vite.config.ts`), and the lane-check rename self-test follow-up — as listed in `refactor/status/a0.md`.

## 6. Notes for the next agent

- A changed export in the six areas now fails `src/core/exportContract.test.ts`; the procedure is in the file header: approval through the request protocol, then `npx vitest run src/core/exportContract.test.ts -u` in the same PR.
- Do not add a static `import … from "vite"` to a file under `src/`: it pulls `@types/node` into the program and breaks nine existing `@ts-expect-error` directives (`npm run build` fails with TS2578).
- TypeScript 7.1.2 is the native port: no in-process JavaScript compiler API. For a static listing use Vite's `parseAst` with `{ lang: "ts" | "tsx" | "dts" | "js" | "jsx" }`.
- `import.meta.glob` needs literal patterns and yields keys relative to the importing file (`./x` for the file's own directory).
- There is no `gh` CLI in the sandbox; the REST API with the token from `~/.git-credentials-a0` works (read check runs from `/commits/<sha>/check-runs`, not the combined-status endpoint).

## 7. Explicit non-preserved items (if any)

- The two temporary probe test files and `/tmp/glob-keys.json` (scratch; results recorded above).
- Nothing else.
