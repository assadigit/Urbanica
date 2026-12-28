# Baseline Report — Session 0 (orchestrator)

Recorded 2026-12-29 (UTC) before any agent work. Every number below was measured in this session; commands are reproducible.

## 1. Repository state

| Item | Value |
|---|---|
| Repository | `https://github.com/assadigit/Urbanica` (public; default branch `main`) |
| `main` HEAD (pinned base) | `51e9f7c29486204c84cc3f8a00656fce405d93db` — "Add files via upload" (adds `urbanica-multi-agent-pack.zip`) |
| Working tree at checkout | clean (`git status --short` empty) |
| Open pull requests | none |
| Remote branches | `main` + 13 legacy `lane/*` branches (all merged; left untouched) |
| Last CI / E2E on `main` | both `success` for `51e9f7c` (2026-12-28T19:32:39Z) |
| Deploy job | `.github/workflows/ci.yml` → `npx wrangler deploy` on every push to `main` (secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` present) |

## 2. Stack (as installed, `package.json`)

Node 24 (engines `>=24.15`; sandbox has v24.24.0), TypeScript 7.1.2, React 19.3.1, Vite 8.4.6, maplibre-gl 6.23.1, react-map-gl 8.1.1, react-router 8.5.5, Zustand 5.1.1, Zod 4.6.7, Tailwind 4.3.5 (+ `@tailwindcss/vite`), `@base-ui/react` 1.10.0, Biome 2.6.12, Vitest 5.1.2, Playwright 1.66.1, wrangler 4.177.0; data pipeline devDependencies: mapshaper 0.8.36 (CLI), geojson-vt, vt-pbf, pbf, `@mapbox/vector-tile`. No geometry library besides mapshaper; no glyph server (labels are DOM overlays).

## 3. Gates on the pinned base (sandbox, 2 CPUs)

| Command | Result |
|---|---|
| `npm ci` | ok (npm 11.21.3 warns that install scripts for esbuild/msgpackr-extract/workerd were not run — the build and tests work without them) |
| `npm run lint` | exit 0 — 93 files, **4 pre-existing warnings**, 0 errors |
| `npm test` | exit 0 — 28 files, **232 tests passed** |
| `npm run build` | exit 0 — `dist/assets/index-CPOlDAEk.js` 378 KB (116 KB gzip), `MapCanvas-*.js` 1,069 KB (284 KB gzip); `dist/data` 3.1 MB |
| `npm run e2e` | not run locally at baseline (CI green on `51e9f7c`); Playwright Chromium installed in the sandbox for this round |

## 4. Live deployment check

- `https://urbanica.urbanica.workers.dev/` → HTTP 200; served `index.html` references `assets/index-CPOlDAEk.js`, **identical to the local build of `51e9f7c`** (content hash).
- Live `/data/suburbs.geojson` sha256 `ff43fb25d817f0e6280859b43b44119f656d6e6d3aa5c62da908c4198d12f995` = repository file.
- Live `/data/lgas.geojson` → HTTP 200 `text/html` (SPA fallback) — the file does not exist, as expected.
- **Conclusion: production = `main` @ `51e9f7c`.**
- Rollback reference (Cloudflare account `553cb5cf6e54157cbc39f9be2b8d67e2`, worker `urbanica`): current deployment `72b3499b-758d-4375-be60-125b640046e3` (2026-12-28T19:33:56Z), version `aa5efbc1-0cec-4168-9a51-25e53fecc84e`. Rollback path: revert the promotion commit on `main` (CI redeploys the previous tree) or `wrangler rollback aa5efbc1-0cec-4168-9a51-25e53fecc84e`.

## 5. Current data products (`public/data/`)

| File | Content (from `scripts/data/README.md`, verified shape by tests) | Size |
|---|---|---|
| `suburbs.geojson` | 489 metro localities `{suburbId, name, inner}` (35 inner); built with Mitchell∩GAIC + fixed bbox + 50,000 m² drop | 429 KB |
| `water.geojson` | 932 polygons (Vicmap Hydro + OSM bays) | 817 KB |
| `parks.geojson` | 2,450 Vicmap FOI reserves | 787 KB |
| `streets/` | 102 MVT tiles z13–16 + `metadata.json` | ~1.1 MB |
| `stations.geojson` | 9 stations (CBD + Metro Tunnel) | 1.3 KB |
| `landmarks.geojson` | 80 OSM landmark points | 13 KB |
| `SOURCES.md` | credits table | 2.2 KB |

Baseline geographic defects confirmed in `config/city.json` and `scripts/data/build-suburbs.mjs`: `metro.extraLgasInsideUrbanGrowthBoundary: ["MITCHELL"]`, `metro.bboxWgs84: [144.53, -38.35, 145.55, -37.3]`, `dropBelowAreaM2: 50000`, `sources.urbanGrowthArea` (PLAN_UGA `zone_code='GAIC'`), locality attributes reduced to `suburbId/name/inner` (no Vicnames/pfi identity), no LGA or perimeter product, no build metadata or QA report.

## 6. Source audit (live, 2026-12-29)

Service `https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_Admin/FeatureServer` (catalogue `https://discover.data.vic.gov.au/dataset/vicmap-admin-rest-api`, CC BY 4.0).

| Layer | Name | Fields | `maxRecordCount` | Pagination | Last edit (service `editingInfo`) | Count |
|---|---|---|---|---|---|---|
| 9 | Local Government Area Boundaries (aligned to Property) — `LGA_POLYGON` | `OBJECTID, ufi, pfi, lga_code, lga_name, lga_official_name, gazettal_registration, abs_lga_code, label_use_code, task_id, pfi_created, ufi_old, ufi_created, Shape__Area, Shape__Length` | 2000 | `advancedQueryCapabilities.supportsPagination: true` (`resultOffset`) | 2026-12-18T22:50:54Z | 87 LGAs in Victoria; **the 31 canonical names return exactly 31 features** |
| 11 | Locality Boundaries (aligned to Property) — `LOCALITY_POLYGON` | `OBJECTID, ufi, pfi, locality_name, gazetted_locality_name, vicnames_id, label_use_code, task_id, pfi_created, ufi_old, ufi_created, Shape__Area, Shape__Length` | 2000 | `supportsPagination: true` | 2026-12-18T22:53:08Z | **2,973** bounded localities (pagination required) |
| 10 / 12 | topographically aligned LGA / locality layers | — | — | — | — | **not used** (spec §3.1: never mix alignments) |

LGA identifiers: `lga_code` is the stable three-digit code (e.g. 343 Melbourne); `lga_official_name` is upper case with a CITY/SHIRE suffix (`MELBOURNE CITY`, `YARRA RANGES SHIRE`, `MERRI-BEK CITY`).

Fringe regression localities present as bounded localities in the live source (with `vicnames_id`): WARBURTON 103224, POWELLTOWN 102550, FLINDERS 101180, CAPE SCHANCK 100655, PORTSEA 102547, SORRENTO 102777, HEALESVILLE 101443, YARRA JUNCTION 103475, GEMBROOK 101234, COCKATOO 100796, WHITTLESEA 103320, BEVERIDGE 100375 (in the current build only through Mitchell∩GAIC), HARKAWAY 101423, NARRE WARREN NORTH 102297. Regional exclusions to test: WALLAN 103193, KILMORE 101666, SEYMOUR 102727, LITTLE RIVER 101862 (Mitchell / Macedon Ranges / Greater Geelong).

## 7. Contract commit

The contract commit on `integration/geographic-integrity` adds: the extracted pack, `orchestrator/OWNERSHIP-MANIFEST.md`, `orchestrator/CONTRACTS.md` (`geo-map/1.0`), `orchestrator/BASELINE.md` (this file), `orchestrator/AGENT-RULES.md`, the new types and `DATA` paths in `src/core/contracts.ts`, the `agent/*` ownership map in `scripts/ci/lane-check.mjs`, and the five progress-file stubs. Its SHA is `249615fc1c3d6f0f4050c6cf4b1f3497277127bd` (`5af1fdd` amended once to commit the theme token names in `src/map/theme.ts` and the fly-to events); all five agent branches start from it.

## 8. Risks recorded before delegation

- Opening view changes from inner Melbourne (z≈11.8–12) to the full metropolitan overview; existing e2e label-count gates ("> 60 locality labels at opening") are intentionally superseded by `CONTRACTS.md` §7.
- Full-metro fit on a 390×844 phone lands near z≈7.2–7.8, below the current `minZoom: 8`.
- The main-content budget (6 s, Lighthouse mid-range phone) must not regress: new opening files are small and must be fetched through the shared loader.
- `npm test` runs vitest with `scripts/data/data.test.mjs` importing `config/city.json`; config changes and tests change together in A's PR.
- Spec §13's letter mapping differs from this pack's; see the warning in the ownership manifest.
