# Request A2-1 — a shared test-double module under src/layers/ (R17 × lane-check)

Filed by A2 · 2027-01-02 · blocker: the export-contract snapshot and the lane
ownership rules currently make a shared `src/layers/` test-support module
impossible, so the doubles are inlined in every `.test.tsx` file of PR 1.

## The exact path

`src/layers/testing/fakeMap.ts` (or any equivalent non-test module under
`src/layers/` exporting the fake `MapRef`, the offset-size/matchMedia/
`document.fonts` stubs and the tiny geojson fixtures the ten overlay-pass
test files share).

## Reason

PR 1 characterizes all ten DOM overlay passes with jsdom tests that each need
the same fake map + DOM doubles (~110 lines per file, now inlined ten times).
A shared module would remove that duplication before PR 2/PR 3 (which need the
same doubles and will extend them), exactly as the A2 recon scoped it.

## The blocker (verified on this branch)

Two current rules exclude the shared module from a lane PR:

1. **R17 (export-contract snapshot).** `src/core/exportContract.test.ts`
   collects every **non-test** module under `src/layers/**` and pins its
   exports. A new `src/layers/testing/fakeMap.ts` changes the pinned snapshot
   for `src/layers`, failing the quality check on the PR's own head — the
   snapshot must then be "updated in the same PR" (R17's own words).
2. **Lane-check.** The snapshot lives at
   `src/core/__snapshots__/exportContract.test.ts.snap`, which is outside
   A2's `src/layers/` ownership (`scripts/ci/lane-check.mjs`, sprint map
   `a2`). Editing it on a `refactor/a2-*` branch fails the lane check on the
   same head — R10 red either way.

The two rules point at each other: R17 expects the lane PR to update the
snapshot; lane-check forbids the lane from touching the file. This PR resolves
it by adding **test files only** (the collector's TEST regex skips them), so
no public export changes and the snapshot stays byte-identical — but the cost
is the duplicated doubles block in ten files.

## Proposed change

Either of:

- **(a) A0 extends `scripts/ci/lane-check.mjs`**: allow the path
  `src/core/__snapshots__/exportContract.test.ts.snap` on a
  `refactor/a<N>-*` branch **iff** the same diff carries
  `refactor/requests/a<N>-*.md` naming the export change (the request
  protocol R17 already requires). A2 (or A0) then extracts the shared module
  and regenerates the snapshot in one PR — one new module entry under
  `src/layers`, no rename/move of any existing export.
- **(b) A0 owns the extraction**: A0 adds `src/layers/testing/fakeMap.ts`
  itself through the request protocol (A0 is allowed in `src/layers/`? — no:
  A0 owns shared files and `src/core/`, so either way one lane's ownership
  must be crossed; (a) keeps the module inside A2's lane where the tests live).

Note for whoever rules on this: the collector only pins modules that
**export something**, so the inlined-per-file approach used by PR 1 is the
zero-coordination fallback; the shared module is the better long-term shape
for PR 2/PR 3 and for A6's e2e work if they need the same doubles.

## Blocker for

PR 2 and PR 3 of the A2 plan (the split and the overlay-shared hooks), which
will want the same doubles; they can carry the duplication until this is
answered, so this request is not blocking PR 1.
