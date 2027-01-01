# A4 — pre-READY reconnaissance session record

**Date:** 2027-01-01
**Agent:** A4 (measure, toolkit, media)
**Assignment:** read-only reconnaissance of `src/measure/`, `src/toolkit/`, `src/media/` and a proposed post-READY breakdown; no implementation before `refactor/READY`.

## 1. What was done

Read `AGENTS.md`, `refactor/SPRINT-KIT.md` (and the #134 amendment), the orchestrator board, the measure and toolkit feature specs, every source file in the three areas, their tests and the two e2e files. Mapped the import graph in and out of the areas, the public surface consumed by other owners, the state dependencies, the export and interaction contracts, and the test gaps. Reproduced the baseline locally. Wrote `refactor/status/a4.md` (inventory, duplication map D1–D21, risks, breakdown, decisions not taken).

## 2. Preservation record

| Commit | Branch | Content | Remote verification |
|---|---|---|---|
| `b14cde519a8402e3ec3cf9cea17c178f76009287` | `refactor/a4-recon` | `refactor/status/a4.md` (reconnaissance) | `git ls-remote` + `git ls-tree origin/refactor/a4-recon` |
| `80cc8ee31abfb8940fa72531546755b72f529690` | `refactor/a4-recon` | status: branch per R1, board correction | same |
| (this commit) | `refactor/a4-recon` | status: amendments acknowledged; this record | same |

Board correction, recorded: `7e57dad65398e8712f340bc604d60c8cd90aa4d5` pushed the status to `refactor/o-board` before R1 was read; reverted append-only by `777eafa985f7cf05f4947c922129541202ed3a0c`. No force-push. The orchestrator's files were not touched.

## 3. Inspection results

- Tracked / staged / unstaged changes: none (`git status` clean on `refactor/a4-recon`).
- Untracked files in the repository: none.
- Ignored files: `node_modules/` and `dist/` from the baseline run (reproducible; not work products).
- Local commits not pushed: none. Stashes: none. Worktrees: the single clone only.
- Sub-agent outputs: none (no sub-agents spawned).
- Outside the repository: the local clone `/home/z/projects/draft-dff75a9e-7d56-42f2-b3c5-556fef8d871e/Urbanica` (disposable), a watcher script `scripts/wait-for-ready.sh` and a status draft `notes/a4-status-draft.md` in the same sandbox — both reproduced by this record and the committed status; nothing else of value.
- Secrets: the task prompt carried GitHub and Cloudflare credentials; none were committed. The GitHub credential lives only in the sandbox's git credential store.

## 4. Status declaration

| Status | Claim |
|---|---|
| Session complete | ✔ for the reconnaissance assignment (inventory, plan, risks, tests to preserve delivered); ✘ for the implementation assignment — gated on `refactor/READY`, which does not exist. |
| Preservation complete | ✔ — every commit listed above is on `origin/refactor/a4-recon` and was read back from the remote. |
| Integration complete | N-A — pre-READY; no PR is opened from a recon branch (R1). |
| Program complete | ✘ — A4's implementation (three planned PRs) has not started. |

## 5. Unfinished work

All of A4's implementation: `refactor/a4-measure-split`, `refactor/a4-toolkit-split`, `refactor/a4-line-reducers` (and the optional `src/media/strings.ts` split), each after `refactor/READY` exists, tests first, per the plan in `refactor/status/a4.md`.

## 6. Notes for the next A4 session

- Re-read `refactor/status/orchestrator.md` on `refactor/o-board` first; the board wins over the kit where it is newer.
- PR 1 opens only after A0's export-contract snapshot PR (R17) has merged; keep every existing export name on its module (extract + re-export).
- Do not touch `src/media/schema.ts` (T6). Test count never falls (D6). Merge integration before final checks (R11). Biome-format touched files (format ratchet, #132).
