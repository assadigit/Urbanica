# Ownership manifest — map-detail round (v2)

Exact paths per lane. `scripts/ci/lane-check.mjs` enforces it once the orchestrator adds these paths in Session 0 (branches `agent/<letter>-<role>`). Paths not listed belong to the orchestrator.

| Lane | Branch | May change | May read | Progress file |
|---|---|---|---|---|
| Orchestrator | `integration/map-detail`, `main` | `docs/SPEC.md`, `docs/PLAN.md`, `docs/DECISIONS.md`, `README.md`, `orchestrator/**`, `src/core/**`, `scripts/ci/**`, `package.json`, `package-lock.json`, `.github/**`, `tests/fixtures/**`, `docs/13-data-sources.md`, `docs/PROGRESS.md` | everything | — |
| Agent A — tiles | `agent/a-tiles` | `scripts/data/**`, `config/city.json`, `config/city.schema.json`, `public/data/**` (including `public/data/detail/**`, `public/data/detail.json`, `public/data/transit/**`, `public/data/shopping.json`, `public/data/SOURCES.md`, removal of `public/data/streets/**`), `docs/progress/A-TILES.md`, `docs/progress/evidence/A-TILES/`, `assets/shopping-logos/`, `public/sprites/` | contracts, fixture | `docs/progress/A-TILES.md` |
| Agent B — map layers | `agent/b-map-layers` | `src/map/**`, `src/layers/**` (new `src/layers/detail/**`, `src/map/tileProtocol.ts`), `docs/progress/B-MAP-LAYERS.md`, `docs/progress/evidence/B-MAP-LAYERS/` | contracts, fixture, `public/data/detail.json` | `docs/progress/B-MAP-LAYERS.md` |
| Agent C — interface | `agent/c-ui-shell` | `src/design/**`, `src/features/**`, `src/i18n/**`, `src/app/**`, `docs/progress/C-UI-SHELL.md`, `docs/progress/evidence/C-UI-SHELL/` | contracts, layer ids | `docs/progress/C-UI-SHELL.md` |
| Agent E — QA | `agent/e-qa` | `tests/**` (except `tests/fixtures/**`), `playwright.config.ts`, `scripts/e2e/**`, `docs/QA-REPORT.md`, `docs/SPEC-COMPLIANCE.md`, `docs/qa/**`, `docs/progress/E-QA.md`, `docs/progress/evidence/E-QA/` | everything | `docs/progress/E-QA.md` |

## Shared files that need one owner this round

| File | Owner | Why |
|---|---|---|
| `src/core/contracts.ts` (`detail.json` path and Zod schema) | Orchestrator | Shared contract; committed in Session 0 |
| `scripts/ci/lane-check.mjs` | Orchestrator | Adds the paths above |
| `package.json` (`pmtiles@4.5.0` dev dependency) | Orchestrator | Agents never install |
| `public/data/stations.geojson`, `public/data/landmarks.geojson` | Agent A | Removed when Agent B's native station labels are merged; B must not depend on them after that |
| `config/city.json` `transit` and `shopping` blocks | Agent A | Build knobs for the line files and the shopping index |
| The overlay flags in `src/core/store.ts` (`overlays`: streets, transit, bus, shopping, landmarks, parks, taxi) | Orchestrator | Read by B's layers, written by C's layer control; committed in Session 0 (owner has approved the control) |
| `config/city.json` `detail` block | Agent A | All build knobs live here |

## Requests

A lane that needs a change outside its paths writes `REQUEST:` in its progress file: exact path, reason, proposed diff. It continues with a stand-in inside its own paths. The orchestrator answers in the integration branch or in the next contract commit.
