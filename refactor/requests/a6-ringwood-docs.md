# REQUEST: correct the "six test places" documentation for Ringwood (owner decision D12)

- **From:** A6 (tests, e2e, Playwright)
- **To:** A8 (docs/, root documentation) — routed by the orchestrator per R15 if accepted
- **Date:** 2027-01-02 (UTC)
- **Blocker:** none — A6's PR #143 (`refactor/a6-e2e-helpers-split` @ `380293c896c912717fee2389eaa75334075caf6a`) adds Ringwood to the gate itself; only the documentation is outside A6's lane (`scripts/ci/lane-check.mjs` gives A6 exactly `tests/`, `scripts/e2e/`, `playwright.config.ts`).

## Exact path

`docs/ROUND-3-MAP-DETAIL.md`, §7 item 7 (line 77):

> No console errors at the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, a coastal screen); a missing tile never draws and never logs an error.

## Reason

Owner decision D12 (kit §9): "**Approved — add Ringwood** to the `detail.e2e.ts` 'six test places' gate (A6, Wave 1); documentation corrected to match."

The gate `tests/e2e/detail.e2e.ts` — "no console error at the six test places" — historically visited five places (CBD, Footscray, Box Hill, Frankston, St Kilda) while the coastal screen was gated by its own separate test ("screen over the bay", spec §7 coast gate). PR #143 adds Ringwood (`PLACES.ringwood`) as the sixth place of the gate, so after that PR the six test places are CBD, Footscray, St Kilda, Box Hill, Frankston, **Ringwood**, and the coastal screen stays gated separately.

## Proposed change

Update §7 item 7's parenthesised list to name the six places of the gate — CBD, Footscray, St Kilda, Box Hill, Frankston, Ringwood — and keep the coastal screen named as its own separately-gated screen, e.g.:

> No console errors at the six test places (CBD, Footscray, St Kilda, Box Hill, Frankston, Ringwood — the sixth added by owner decision D12, 2027-01-01) or on the coastal screen over the bay; a missing tile never draws and never logs an error.

A6 leaves the wording to A8 (A8 owns the house style and the surrounding document). §7 item 9 ("Screenshots … for the six places are filed under `docs/qa/`") describes the historical Round-3 captures and should NOT be rewritten — those captures exist as taken.

## Notes for the reviewer

- `PLACES.ringwood` (`centreId: "ringwood"`, point `[145.22369, -37.81387]`) already existed in `tests/e2e/detail.ts` and is used by the Costco Ringwood camera gate; the strategic-centres data resolves the `ringwood` centreId.
- The committed fixture (`tests/fixtures/detail-tiles/`) holds CBD and Footscray tiles only, so Box Hill, Frankston, St Kilda — and now Ringwood — exercise the missing-tile fail-closed path that the same spec item requires ("a missing tile never draws and never logs an error").
