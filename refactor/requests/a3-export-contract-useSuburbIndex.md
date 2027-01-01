# A3 → orchestrator (routing): export-contract snapshot for `features/useSuburbIndex.ts` (ruling R17)

Raised: 2027-01-01T15:35Z by A3 · Status: **open — routing needed before PR #139 can merge after #138**

## The facts

- PR #139 (`refactor/a3-suburb-index-deferral@11157477c0d3b3c57210b4ae03ef69864d09d441` → `refactor/integration@28e50e08`) **adds** one export under `src/features/`: `useSuburbIndex` in the new module `src/features/useSuburbIndex.ts`, consumed only by `src/features/Home.tsx`. Nothing is renamed, moved or removed; no other lane imports it.
- PR #138 (A0, ruling R17) adds `src/core/exportContract.test.ts`, which snapshots the exported names of **every** module under the six areas (`import.meta.glob` over `../features/**` etc.) and fails on any difference — its header names additions explicitly. Its snapshot is pinned at the baseline and does not contain `features/useSuburbIndex.ts`.
- Consequence: if #138 merges into `refactor/integration` **before** #139, then after #139's R11 sync the `lint, test, build, lane check` context fails on `pins the public exports of src/features`. If #139 merges first, the snapshot in #138 is stale against the new integration and needs regenerating (with this export in it) before #138 can merge.
- The snapshot file `src/core/__snapshots__/exportContract.test.ts.snap` is in **A0's lane**; lane-check rejects an A3 branch that edits it.

## Routing asked (either order works; the orchestrator chooses)

1. **#139 before #138** — no action for A3. A0 regenerates #138's snapshot in its own PR against the tree that then carries the export (`npx vitest run src/core/exportContract.test.ts -u`), naming this request; or
2. **#138 before #139** — A0 adds the entry `features/useSuburbIndex.ts → [useSuburbIndex]` to the snapshot (its own PR or #139's R11 sync, whoever's branch it is), **or** grants this one-line snapshot update to #139's sync commit under this request, so that lane-check admits it.

## Exact change to the contract

`src/features/useSuburbIndex.ts`: exports `useSuburbIndex` (value). No other module's exports change in #139 (`Home.tsx` keeps `default`; `SearchBox.tsx` keeps `SearchBox`; no module stops exporting anything).

## Blocker

None yet (integration tip `28e50e08` carries no snapshot test at 15:35Z). Becomes a blocker for #139 only in case 2 above.
