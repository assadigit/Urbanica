# Urbanica (working name)

A walking-visitor's map of metropolitan Melbourne: the most essential facts in the fewest words, on a calm map that works on a phone. Free to run, built entirely by AI agents.

**Live:** https://melbourne.urbanica.workers.dev — deploys automatically from `main` (Cloudflare Workers, static assets with SPA fallback). Renamed from `urbanica` on 31 December 2026; the old `urbanica.urbanica.workers.dev` worker keeps serving its last deploy until it is retired in the Cloudflare dashboard.

**State (30 December 2026):** the MVP is about 94% done and live — 546 locality outlines clipped to the 31 metropolitan local government areas, 31 council outlines and the derived metropolitan perimeter, search, preview panel, real sourced content for the CBD and Carlton, median rents and an ABS SEIFA socio-economic profile for every suburb. Round 3 (`docs/ROUND-3-MAP-DETAIL.md`, `orchestrator/CONTRACTS-DETAIL.md`) **is released** (merge `475974c2`, live 30 December 2026): map detail everywhere — from zoom 14 the whole metropolis shows roads of every kind, railway lines and tram tracks, every station, tram stop and bus stop, taxi ranks, rivers, small parks, landmarks and affordable shopping, as self-hosted OpenStreetMap tiles (zooms 14–15; 12,446 tiles, 42 MB); train lines from zoom 11, tram lines from 12.5 and bus routes behind a legend switch, from the Department of Transport and Planning's GTFS data; a curated affordable-shopping index (1,889 places, brand logos for all 14 chains) and a floating map key with one tick-untick row per layer group, the choice persisting per device. The searchable index covers every named feature on the map (57,592 entries). `main` also gained the measure tools and the blue picked-council highlight. The map key also carries the Melbourne boundaries group: two off-by-default switches that set the City of Melbourne's official municipal boundary apart from its neighbouring councils and emphasise the Greater Melbourne extent (the heavier perimeter and a pale tint over the 31 councils), the choice persisting per device like every other overlay.

## What is here

| Path | What it is |
|---|---|
| `docs/SPEC.md` | The only specification. Read it first. |
| `docs/PLAN.md` | The coordinator's plan for the current round. |
| `docs/progress/` | One progress file per agent (A–E), updated every session. |
| `docs/prompts/` | The prompts that start each agent. |
| `src/` | The app: `src/core` contracts, `src/map` + `src/layers` rendering, `src/features` + `src/i18n` interface. |
| `content/` | Per-suburb content files (`<suburbId>.json`); adding one needs no code change. |
| `public/data/` | Served data: locality, council, metropolitan-perimeter and regional-context GeoJSON, strategic-centre markers, water/parks GeoJSON, the metropolitan detail tiles (`detail/`, zooms 14–15, with `detail.json`), the transit line files (`transit/`) and the affordable-shopping index (`shopping.json`), the searchable index (`search-index.json`), build metadata and QA report, `SOURCES.md` credits. |
| `tests/`, `tests/e2e/` | Unit gates (vitest) and Playwright browser gates. |
| `scripts/data/`, `scripts/ci/`, `scripts/e2e/` | Data pipelines (`build-detail-tiles.mjs` and `build-transit.mjs` build the map-detail set from the Protomaps daily build and the GTFS feed), the lane check, the gzip test server. |

## Install and run the gates

Requires Node 24.

```sh
npm ci            # install
npm run lint      # Biome over src, tests, scripts
npm test          # vitest: unit tests + the content and data gates
npm run build     # tsc --noEmit && vite build (the deployable goes to dist/)
npm run e2e       # Playwright: needs dist/, builds it, serves it like Cloudflare (gzip + SPA fallback)
```

A pull request must pass all of these in CI (`.github/workflows/ci.yml`, `e2e.yml`) plus the lane check — `scripts/ci/lane-check.mjs`, which keeps each agent inside its own directories. Before release, Playwright runs on Chromium, WebKit and Firefox at phone and desktop sizes, and the main-content budget must stay under 6 s on the Lighthouse mid-range-phone profile (measured on `main` only).

## How it is built

Five agents (A lead, B data, C map, D interface, E content) plus a coordinator; each works on `lane/<letter>-<topic>` branches and only Agent A merges. The geographic-integrity round (`spec.md`) ran a second set of five isolated lanes on `agent/<letter>-<role>` branches — A geography, B map layers, C UI shell, D context data, E QA — integrated by the orchestrator through `integration/geographic-integrity`; the ownership map, shared contracts and baseline are in `orchestrator/`. The rules, the contracts between lanes and this round's task list are in `docs/SPEC.md` and `docs/PLAN.md`; the history of decisions is in `docs/DECISIONS.md` and `docs/archive/`.

- **Specification:** [docs/SPEC.md](docs/SPEC.md) · **Round plans:** [Round 3 — map detail](docs/ROUND-3-MAP-DETAIL.md), [Round 2](docs/PLAN.md) · **Contracts:** [orchestrator/CONTRACTS-DETAIL.md](orchestrator/CONTRACTS-DETAIL.md) · **Progress:** [docs/progress/](docs/progress/)
- **Agents:** start with [`AGENTS.md`](AGENTS.md) — the routing entry point; coordination & preservation protocols in [`.agent-workflow/`](.agent-workflow/README.md); live trackers in [`coordination/`](coordination/README.md).
- Research: [competitors](docs/12-competitors.md), [data sources](docs/13-data-sources.md), [stack audit](docs/STACK-AUDIT.md), [naming](BRAND-NAMING-STRATEGY.md)
