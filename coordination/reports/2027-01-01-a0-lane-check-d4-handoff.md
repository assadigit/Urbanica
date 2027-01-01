# A0 handoff — the D4 lane-check tightening (PR #141)

Date: 2027-01-01T22:25Z (UTC). Session: A0 (this file's author), one implementation PR. Branch `refactor/a0-lane-check-d4` → `refactor/integration`. A0 merges nothing and never creates `refactor/READY`.

## 1. Task

The routed D4 follow-up (kit §9 "Follow-up routed, not blocking"; A9's recommendation on #134, comment 8269380917; A9 session-5 §4, `refactor/status/a9.md`): tighten the `a8` lane-check allow-list so the D4-frozen folders are no longer admitted — `docs/prompts/` came in through the `docs/` prefix — and flip the lane-check self-test case to assert rejection. Small, single-purpose PR; behaviour of everything else unchanged. Open from the current integration tip; merge integration immediately before the first push; wait for R10 4/4 on the exact head; a single R11 sync only if the branch goes stale after opening; record PR number + head in `refactor/status/a0.md`; do not merge.

## 2. What was done (exact SHAs)

- `25516abdd8f27fbeb62028b67fa5976ab65f3fa3` — `fix(lane-check): A8's lane no longer admits the D4-frozen folders — agents/, orchestrator/ and docs/prompts/` (one file, `scripts/ci/lane-check.mjs`, +8/−3): `agents/` and `orchestrator/` removed from the `a8` allow-list; `deny: ["docs/prompts/"]` added (the `docs/` prefix would otherwise still admit it); the `a8` self-test case flipped — `docs/prompts/x.md`, `agents/a.md`, `orchestrator/x.md` now asserted **rejected**. Exactly the change A9 session-5 §4 measured and recommended.
- `d28ab6b0a6ca01475eb745607a07e08b73678d8f` — Merge remote-tracking branch 'origin/refactor/integration' into refactor/a0-lane-check-d4. **The pre-push integration merge.** The branch opened from the then-tip `7dd80141` (#138's merge); #140 (A1, MapLibre out of the entry) merged before the first push, so the new tip `586dd358` was folded in here — the task's "merge integration immediately before first push", not an R11 sync (no PR existed yet). Pure: tree `653f19e319e6442b173ee40d7b9740973b12b1b5` = `git merge-tree` of the parents (pre-verified); brings in exactly A1's four `src/map` files; none of this branch's files touched.
- **PR #141 opened 2027-01-01T22:22Z** (https://github.com/assadigit/Urbanica/pull/141) with the kit §5 body: what changed, why behaviour is unchanged, exact commands/results, the reproduced A9 §4 probe table, requests and limitations.
- The docs commit carrying this report + the `refactor/status/a0.md` update = the PR head. Its full SHA is recorded in the PR #141 body (edited after the push — a body edit, not a commit) and in A0's head-record comment on #141; a commit cannot contain its own SHA.

## 3. Verification (local, on the merge head `d28ab6b0`; Node 24.24.0, npm 11.21.3, Biome 2.6.12, Vitest 5.1.2, Vite 8.4.6, TypeScript 7.1.2, Linux x64)

| Command | Result |
|---|---|
| `node scripts/ci/lane-check.mjs --self-test` | 52 cases passed, exit 0 (the `a8` case flipped in the same commit; the other 51 untouched) |
| A9 §4 probe table | reproduced with 15 real-git probes on a throw-away local branch (never pushed, deleted): every row matches A9's table; every non-D4 probe identical under the tip's script and this PR's |
| `npm run lint` | Checked 335 files, clean |
| `npm run format:check -- --changed --since=origin/refactor/integration --no-errors-on-unmatched` | Checked 1 file, exit 0 (the exact CI ratchet command) |
| `npx tsc --noEmit` | exit 0 |
| `npm test` | 103 files, 1,538 passed \| 2 skipped (1,540); on the pre-merge tree: 102 files, 1,536 passed \| 2 skipped — this PR adds/changes no test |
| `npm run build` | exit 0; 14,030 built files; entry `index-BXApNQHM.js` 526.57 kB / 156.36 kB gzip, `MapCanvas` chunk 316.38 kB gzip — the post-#140 shape the board records, untouched by this PR |
| `GITHUB_HEAD_REF=refactor/a0-lane-check-d4 GITHUB_BASE_REF=refactor/integration node scripts/ci/lane-check.mjs` | exit 0 |

Still owed on the exact PR head: the R10 four (`lint, test, build, lane check` + the three Playwright jobs) in CI, the orchestrator's R8 review, and A9's `APPROVED <full-head-sha>`.

## 4. Pushes and remote verification

- `refactor/a0-lane-check-d4` pushed as a new branch (fast-forward, never force-pushed): `25516abdd8f27fbeb62028b67fa5976ab65f3fa3` → `d28ab6b0` → the docs head. The remote ref is re-read after each push; the verification of the docs head is stated in A0's head-record comment on #141 (this report is committed inside the push it describes).
- No push to `refactor/integration` or `main`; no merge; no force-push; no deploy.

## 5. Risks and notes

- None beyond the PR body's Limitations: lane-check is ownership-only (an in-lane move of a living contract still passes — reference integrity stays with A8's plan and the R8 review); the self-test still pins the maps without git (the rename-listing rule is probe-verified, not self-test-pinned — A9 session-5 note N2, already in `refactor/status/a0.md` Next).
- The PR should merge before A8's first PR (A9 §4). A8's Wave 1 launch prompt is not yet published, so the window is comfortable.
- If integration advances before the merge, the head goes stale under R11 and A0 performs the single sync with a pure merge — never a second sync unasked.

## 6. Next

- Await R10 4/4 on the exact head; answer any review findings; the orchestrator merges (A0 never merges).
- Next A0 PR (decision D6): remove `--passWithNoTests` from `package.json` — a separate prompt.
