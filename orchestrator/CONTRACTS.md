# Urbanica — Shared Contracts (geographic-integrity pack)

**Contract version:** `geo-map/1.0`
**Owner:** Orchestrator. Agents code against this file; they never edit it. A needed change is a `REQUEST:` in the agent's progress file (exact path, reason, proposed diff); the orchestrator issues a new contract commit and bumps the version.
**Authority:** `spec.md` is authoritative for behaviour and acceptance; this file fixes the *interfaces* so five agents can work in parallel. Where this file is silent, `spec.md` governs. Where this file conflicts with `spec.md`, `spec.md` wins — file a REQUEST so the contract is corrected.
**Status labels:** every interface below is **committed** in the contract commit unless marked *(agent-calibrated)* — meaning the named agent sets the final value inside the stated bounds and documents it in its progress file.

---

## 1. Data products and paths

All products are GeoJSON `FeatureCollection`s in **WGS84 longitude/latitude** (RFC 7946), served from `public/data/` at the path shown, and listed in `src/core/contracts.ts` → `DATA`. The app fetches each file exactly once per page load through `src/core/loader.ts` (`fetchDataJson`, shared cache).

| Path (under `/data/`) | Producer | Consumer | Status |
|---|---|---|---|
| `suburbs.geojson` | A | B (locality polygons/labels), C (search index) | existing file, rebuilt with new source-identity properties (§3.1) |
| `lgas.geojson` | A | B (fills, outlines, council labels), C (council index) | new (§3.2) |
| `metro-boundary.geojson` | A | B (perimeter, opening camera) | new (§3.3) |
| `regional-context-lgas.geojson` | A | B (subdued regional context) | new (§3.4) |
| `metadata.json` | A | C (methodology/credits), E (tests) | new (§3.5) |
| `qa-report.json` | A | E (release gate), C (methodology) | new (§3.6) |
| `central-city-context.geojson` | D | B (CBD outline + callout), C (legend) | new (§4.1) |
| `strategic-centres.geojson` | D | B (markers + labels), C ("Key centres" list) | new (§4.2) |
| `central-precincts.geojson` | D | B (inner-city precinct outlines/labels) | optional (§4.3) — may be absent |
| `SOURCES.md` | Orchestrator (splices rows from A and D) | C (credits) | existing file |

**Fail-closed loaders.** A dataset that is missing or malformed is simply omitted by the map (its source and layers are not added). The existing `sampleSuburbs` stand-in for `suburbs.geojson` stays as it is; **no stand-in exists for the new files** — the app must never render fabricated LGAs, perimeters, CBD outlines or centres.

**File size budgets.** `lgas.geojson` ≤ 400 KB, `metro-boundary.geojson` ≤ 150 KB, `regional-context-lgas.geojson` ≤ 400 KB, each context file ≤ 60 KB (raw). Each file must stay under the existing 25 MiB gate. `suburbs.geojson` must stay under 1 MiB raw.

**Coordinates** are rounded to 1e-5° (≈1 m), as the existing pipeline does. Simplified display geometry is acceptable; analytical/source geometry stays in the build's working files and is summarised in `metadata.json`.

---

## 2. Canonical 31-LGA list (maintained once)

The canonical allow-list is `config/city.json` → `metro.lgaNames` (Vicmap `lga_name`, upper case). The schema (`config/city.schema.json`) pins exactly these 31 values and nothing else. Every test, the data builder and `metadata.json` read the list from there; no other file keeps its own copy (E's tests import the config).

```
BANYULE, BAYSIDE, BOROONDARA, BRIMBANK, CARDINIA, CASEY, DAREBIN, FRANKSTON,
GLEN EIRA, GREATER DANDENONG, HOBSONS BAY, HUME, KINGSTON, KNOX, MANNINGHAM,
MARIBYRNONG, MAROONDAH, MELBOURNE, MELTON, MERRI-BEK, MONASH, MOONEE VALLEY,
MORNINGTON PENINSULA, NILLUMBIK, PORT PHILLIP, STONNINGTON, WHITEHORSE,
WHITTLESEA, WYNDHAM, YARRA, YARRA RANGES
```

**Removed from the active coverage model** (A): `metro.extraLgasInsideUrbanGrowthBoundary`, `metro.bboxWgs84`, the top-level `dropBelowAreaM2`, and `sources.urbanGrowthArea`. `MITCHELL` is never part of active coverage.

---

## 3. Geographic products (Agent A)

### 3.1 `suburbs.geojson` — bounded localities clipped to the 31-LGA coverage

Polygon/MultiPolygon features. Properties (TS: `SuburbProps`):

| Property | Type | Rule |
|---|---|---|
| `suburbId` | string | **unchanged rule**: `locality_name` lower-cased, non-alphanumerics → `-`; duplicates get `-2`, `-3`… in source `pfi` order. Existing ids must not change (content files and rent keys depend on them). |
| `name` | string | **unchanged rule**: title-cased `locality_name`. |
| `inner` | boolean | **unchanged rule** (inner LGAs + the four extra names). |
| `localityName` | string | Vicmap `locality_name`, exactly as published. |
| `gazettedName` | string \| null | Vicmap `gazetted_locality_name`, or null. |
| `vicnamesId` | number \| null | Vicmap `vicnames_id`. |
| `pfi` | string \| null | Vicmap `pfi` (persistent feature id). |
| `ufi` | number \| null | Vicmap `ufi` at retrieval time. |

Queries must use the live layer's field names (verified 2026-12-29 on `Vicmap_Admin/FeatureServer/11`: `OBJECTID, ufi, pfi, locality_name, gazetted_locality_name, vicnames_id, label_use_code, task_id, pfi_created, ufi_old, ufi_created`). No locality with a positive clipped area may be dropped; numerical slivers below a documented tolerance are logged one by one in `qa-report.json`.

### 3.2 `lgas.geojson` — the 31 complete official LGA polygons

Exactly 31 features, one per canonical name. Properties (TS: `LgaProps`):

| Property | Type | Rule |
|---|---|---|
| `lgaId` | string | `"lga-" + lgaCode`, e.g. `"lga-343"`. Unique; the feature-state key and test id. |
| `lgaCode` | string | Vicmap `lga_code` (e.g. `"343"`). |
| `name` | string | Display name: Vicmap `lga_name` with the first letter of each **whitespace-separated** word capitalised and the rest lower-cased. Hyphenated parts are **not** capitalised: `MERRI-BEK` → `Merri-bek`. Examples: `Melbourne`, `Yarra Ranges`, `Greater Dandenong`. |
| `officialName` | string | Same rule on `lga_official_name`: `Melbourne City`, `Yarra Ranges Shire`, `Merri-bek City`. |
| `sourceName` | string | Vicmap `lga_name`, exactly as published (`MELBOURNE`). |
| `absCode` | string | Vicmap `abs_lga_code`. |
| `pfi` | string | Vicmap `pfi`. |
| `ufi` | number \| null | Vicmap `ufi`. |

Geometry: the complete official polygon for each LGA (no trimming to built-up area), simplified for display only after analytical QA (§3.7), shared borders kept topologically identical between neighbours.

### 3.3 `metro-boundary.geojson` — derived coverage perimeter

Exactly **one** feature (Polygon or MultiPolygon) whose geometry is the topology-safe dissolve (union) of the 31 LGA polygons. Properties (TS: `MetroBoundaryProps`):

```json
{ "id": "metro-31-lga", "label": "Metropolitan Melbourne — 31 local government areas",
  "derivedFrom": "Vicmap Admin — LGA_POLYGON (aligned to Property), dissolved", "lgaCount": 31 }
```

This is a **derived** product. UI copy must say "derived from the official boundaries of the 31 metropolitan LGAs" and must never call it a gazetted metropolitan boundary, the UGB, or the ABS Greater Melbourne GCCSA.

### 3.4 `regional-context-lgas.geojson` — adjoining non-metro LGAs (context only)

Zero or more features with the same `LgaProps` schema as §3.2, drawn from the same source layer. Selection rule: every LGA **not** in the canonical list whose geometry intersects the metropolitan bbox expanded by 0.12° (longitude) and 0.10° (latitude). A may tighten or widen the margin with a documented reason in `metadata.json`. Mitchell Shire, when included, is complete and styled by B exactly like every other regional LGA — it is never shown as a partial/active area.

### 3.5 `metadata.json` — build provenance (TS: `BuildMetadata`)

Required keys: `boundaryDefinitionId` (`"metro-31-lga-v1"`), `generatedAt` (ISO 8601 UTC), `buildCommit`, `scriptVersions`, `sources` (per source layer: publisher, dataset title, layer id/name, service URL, catalogue URL, licence, `retrievedAt` UTC, `sourceLastEditDate` as returned by the service, `featureCountQueried`, `featureCountReceived`), `lgaCount` (= 31), `lgaNames` (the 31 source names), `bbox` of the dissolved perimeter `[xmin, ymin, xmax, ymax]`, `counts`, `processing` (dissolve, clip, simplify settings and measured displacement/area change, repairs), `qa` (object with `status: "pass" | "fail"` and the gate list). A may add keys.

### 3.6 `qa-report.json` — geographic QA report

Expected vs actual LGA matches, per-source counts (queried/received/unique), every excluded or repaired source feature with its ids, the reason and before/after metrics, the fringe regression results (§6.2 of `spec.md`), the independent-dissolve comparison (symmetric-difference area and %, max boundary displacement in metres, per-LGA area/perimeter deltas, component and hole counts) and the overall `status`. Written only when all critical gates pass; the build exits non-zero and leaves the previous files untouched otherwise.

### 3.7 Processing requirements (binding on A's builder)

Spec §5 is binding. In particular: query bounds derive from the selected LGA geometry; pagination by `resultOffset` is proven complete (service `maxRecordCount` is 2000; the locality layer holds 2,973 features on 2026-12-29); areas and distances are computed in a projected CRS in metres; the dissolve is topology-safe; simplification is measured (max displacement in metres, relative area change) and reported. The build writes every product atomically (temp directory → rename) and never overwrites the previous files when a critical gate fails. A test-only fetch limit may exist only behind an environment variable that CI/release builds cannot set accidentally.

---

## 4. Context products (Agent D)

Context products never alter the metropolitan perimeter, the LGAs or the localities. Every feature carries provenance. Anything unverifiable is omitted and reported in `docs/CONTEXT-SOURCES.md`.

### 4.1 `central-city-context.geojson` (TS: `CentralCityContextProps`)

One or more Polygon features. `contextId` (slug), `name` (**the callout text**; `"Hoddle Grid (CBD core)"` only when the geometry is the Melbourne Planning Scheme Hoddle Grid Plan local-area boundary — the phrase "Hoddle Grid" in a name means `official_source` and is gated in `tests/context-data.test.ts`), `sourceName`, `publisher`, `sourceUrl`, optional `schemeClause` and `mapVersion`, `retrievedOn` (YYYY-MM-DD), `geometryStatus` (`official_source` | `indicative_derived`), and for derived geometry `derivationMethod` and `positionalUncertaintyM`. The whole City of Melbourne LGA is never a CBD proxy.

**Amendment 2026-12-29 (owner direction).** The callout label of a derived extent may be the short name map applications use — the published feature is `name: "CBD"` for the Hoddle Grid extent derived from street centrelines (`docs/CONTEXT-SOURCES.md` §4). The honesty spec §8.6 requires is then carried by the other fields and the surfaces that read them: `sourceName` starts with "Indicative", `geometryStatus: "indicative_derived"` (the legend renders "Indicative derived extent"), `schemeClause` says the extent is not the Hoddle Grid Plan boundary, and `derivationMethod` ends with "not a statutory, planning-scheme or gazetted boundary". A derived feature's `name` must not contain official / statutory / gazetted.

### 4.2 `strategic-centres.geojson` (TS: `StrategicCentreProps`)

Point features. `centreId` (slug), `name`, `placeType` (`metropolitan_activity_centre` | `central_city`), `status` (`existing` | `future`), `source` (document title and version), `sourceUrl`, optional `sourceDate`, `retrievedOn`, `coordinateMethod` (how the point was obtained: official GIS feature, point-on-surface of an adopted polygon, digitised from a named map at a stated scale…), optional `positionalUncertaintyM`. A centre is included only when the current official strategic list (Plan for Victoria or its successor) names it. Future centres must carry `status: "future"`. No catchment polygons.

### 4.3 `central-precincts.geojson` (TS: `CentralPrecinctProps`) — optional

Polygon or Point features for named central-city local areas / urban-renewal precincts **only** where a current adopted plan or planning-scheme source supplies the geometry or an explicit named point. `precinctId`, `name`, `placeType` (`local_area` | `urban_renewal_area` | `activity_centre` | `other`), `designation` (the plan that designates it, with its status: adopted/in-force), `source`, `sourceUrl`, `retrievedOn`, `geometryStatus`, and the derivation fields when derived. If no precinct qualifies, the file is not written.

### 4.4 Attribution rows

D writes the credit lines and table rows for its sources as markdown in `scripts/context/SOURCES-rows.md`; the orchestrator splices them into `public/data/SOURCES.md`. The same wording is used by C (footer credits) and B (map attribution line).

---

## 5. Map contract (Agent B implements; C and E consume)

### 5.1 Source and layer ids

GeoJSON source ids: `lgas`, `metro-boundary`, `regional-context`, `central-city`, `strategic-centres`, `central-precincts`. Existing ids (`suburbs`, `water`, `parks`, `streets`, `stations`) are unchanged.

Layer ids (MapLibre) — paint-only unless marked interactive:

| Layer id | Type | Order (bottom → top) |
|---|---|---|
| `background` | background | 1 (existing) |
| `regional-context-fill`, `regional-context-outline` | fill, line | 2 |
| `regional-fade` *(or equivalent)* | image/fill — the white fade over regional context only | 3 |
| `lgas-fill`, `lgas-outline` | fill, line | 4 (active land; drawn over the fade) |
| `suburbs-outline` | line | 5 (existing locality outlines, faint) |
| `water*`, `parks*` | — | 6 (existing) |
| `suburbs-hover`, `suburbs-selected` | fill | 7 (existing) |
| `lgas-selected-fill` | fill | 7.5 — the chosen council's teal tint (`theme.perimeter`, opacity 0.14 via feature-state `selected`); above water/parks and the suburb tints, below street detail so it never hides it *(map-interaction-legend round, owner direction)* |
| `central-precincts-fill`, `central-precincts-outline` | fill, line | 8 |
| `central-city-fill`, `central-city-outline` | fill, line | 9 |
| `streets*` | — | 10 (existing) |
| `metro-perimeter` | line | 11 — always above the fade and regional context |
| `lgas-selected-outline` | line | 12.5 — the chosen council's outline (`theme.perimeter`, 2.5 px at z8 → 3.5 px at z12, opacity 1), above the perimeter and the detail points, just under the top *(map-interaction-legend round)* |
| `lgas-label-halo` *(optional DOM support)* | — | — |
| `stations*` | — | 12 (existing) |
| `suburbs-selected-outline` | line | 13 (existing, top) |

Only `suburbs-fill` is interactive (hover/click/selection of localities, unchanged). LGA, perimeter, regional, CBD and centre layers are non-interactive.

### 5.2 DOM overlay hooks (the contract E's tests and C's layout rely on)

Labels, callouts and markers are DOM overlays (no glyph server), `aria-hidden="true"` for purely decorative text, hidden with `display: none` when not shown.

| Selector | Meaning |
|---|---|
| `.lga-label[data-lga-id="lga-343"]` | council label; text is `LgaProps.name`; `is-dim` class when faded in the transition band *(agent-calibrated)* |
| `.lga-label[data-lga-id].is-selected` | the chosen council's name, every zoom: 17 px / weight 800 on a white pill (`rgba(255,255,255,0.88)`), while the area carries the teal wash and outline of §5.1's selected layers *(map-interaction-legend round)* |
| `.suburb-label` | locality label (existing selector, unchanged) |
| `.cbd-callout` | the central-city callout; text equals the displayed feature's `name`; `data-geometry-status="official_source" \| "indicative_derived"`; `data-geometry-kind="polygon"` when `central-city-context.geojson` is present, else `"point"` anchored to the strategic-centres feature with `placeType: "central_city"` (a sourced locality anchor, never a boundary claim) |
| `.centre-marker[data-centre-id][data-status="existing" \| "future"]` | strategic-centre marker; ≥ 44 px tap target on phone |
| `.centre-label[data-centre-id]` | strategic-centre name label |
| `.precinct-label[data-precinct-id]` | central precinct label (when the layer exists) |
| `.map-shell[data-zoom-band="overview" \| "transition" \| "locality" \| "detail"]` | current zoom band on the existing `data-testid="map"` element |

### 5.3 Zoom bands *(starting values; B calibrates and documents final values in `src/map/zoomBands.ts`)*

| Band | Zoom | Visible labels |
|---|---|---|
| `overview` | z < 9.5 | Council names (primary), CBD callout, strategic-centre markers + labels. **No locality labels.** |
| `transition` | 9.5 ≤ z < 10.5 | Council names fade/de-emphasise; locality names begin to enter by polygon screen size and collision. |
| `locality` | 10.5 ≤ z < 13 | Locality names primary; council names hidden or faint. |
| `detail` | z ≥ 13 | Existing street, station and park detail; precinct labels inside central Melbourne. |

**Amendment 2026-12-29 (map-detail round, owner-approved; see `orchestrator/CONTRACTS-DETAIL.md`):** the `locality` band additionally shows the train-line network view from zoom 11 (train lines, and labels of stations with `min_zoom` ≤ 13 from zoom 12); tram lines join from zoom 12.5. The `detail` band shows the full detail set from zoom 14 (road hierarchy, tracks, stops, taxi ranks, rivers, small parks, landmarks, shopping), with bus routes from zoom 14.5 only while the public-transport overlay's bus sub-toggle is on. Suburb names stay on the map at zoom 15 and above.

Collision priority in the registry (`src/map/overlay.ts`, pass order, visual-fidelity round): point symbols (centre markers), the central-city callout, council labels, centre labels (each yielding to the ones before) — so leader-lined council names can never push the callout off its target. Locality labels always yield to these and never render in the overview band. Fades honour `prefers-reduced-motion`.

### 5.4 Opening view

The map opens on the **full metropolitan overview**: the `metro-boundary` geometry fitted into the padded viewport (desktop: left 380 px panel + 96 px margin, top 70 px header, bottom 32 px; phone: bottom sheet 120 px and top 110 px free), so that the whole perimeter is visible. Expected zoom ≈ 8.3–9.3 on desktop 1280×800 and ≈ 7.2–7.8 on a 390×844 phone. A deep link to a selected suburb (`/suburbs/<id>`) still opens on that suburb through the existing selection camera.

**Zoom limits (map-interaction-legend round, owner direction 2026-12-30).** The overview fit *is* the minimum zoom: `metroFitZoom` (src/map/bounds.ts) returns exactly the opening metropolitan fit for the current viewport, `MIN_ZOOM = 7` only guards the pre-geometry phase, and `MinZoomSync` applies the floor to the live camera (clamping without a jump) whenever the viewport refits. The zoom-out button is disabled at the floor; the ceiling stays `maxZoom = 16` — the detail set is z14–15 urbanica-tiles and zoom 16 already overzooms them (docs/SPEC.md), so a higher camera ceiling is a data question (a z16+ tile set), not a camera one. The "Metropolitan view" reset restores the overview and never touches the selection stores.

### 5.5 The white fade (regional context only)

Rendering treatment only — never geometry. Acceptance: active coverage and the perimeter stay crisp; regional context progressively dissolves to pure white toward the canvas edges and UI zones with no hard band, dark vignette, blur filter or grey overlay. Suggested technique (B may choose another that meets the laws): an `image` source whose picture is generated at runtime from the metro-boundary geometry (the polygon drawn on an offscreen canvas, heavily blurred, inverted → white where far from the metro, transparent inside and near it), georeferenced with image `coordinates` over the metro bbox plus a margin, placed as a layer directly above `regional-context-*` and below `lgas-fill`. Faint regional outlines remain visible near the perimeter and vanish with distance. Lock markers / "Outside MVP coverage" labels are optional, sparse and never inside active coverage.

### 5.6 Theme tokens (committed in `src/map/theme.ts` by the contract; B calibrates the values, C imports the same object for legend swatches)

| Token | Purpose | Starting value |
|---|---|---|
| `perimeter` | metropolitan perimeter line | `#1f7a8c` |
| `lgaOutline` | internal LGA boundary | `#b8c2cb` |
| `regionalLand` | out-of-scope regional fill | `#eef0f3` |
| `regionalOutline` | out-of-scope regional edge | `#dde2e7` |
| `centralCity` | CBD / Hoddle Grid outline accent | `#8a5a00` |
| `centralCityFill` | CBD tint (very light) | `rgba(255, 214, 140, 0.25)` |
| `centreDot` | existing Metropolitan Activity Centre marker | `#1d1d1f` |
| `centreFuture` | future/planned centre marker | `#8e8e93` with dashed ring |
| `precinctOutline` | central precinct outline | `#c9b37e` |
| `councilLabel` | council label text | `#1d1d1f` |

Existing tokens are unchanged. C must use these names (not literal colours) in legend swatches so map and legend can never drift apart.

### 5.7 Attribution on the map

B extends the map attribution line in `src/map/MapView.tsx` to name Vicmap Admin LGA boundaries and the context sources using D's wording (§4.4). The stand-in credit logic stays.

---

## 6. Interface contract (Agent C implements; E tests)

- **Map key — floating legend** *(map-interaction-legend round, owner direction 2026-12-30)*: the map key floats as a compact card at the map's bottom-right (`.u-map-legend`, `data-testid="map-legend"`, 68 px clear of the right edge and 44 px of the bottom on desktop; above the bottom sheet at 112 px on phone, collapsed to its trigger by default there). It carries the four map-detail groups only — roads, public transport, stops, places (CONTRACTS-DETAIL §6–§8) — with no coverage/centres group; swatches come from `theme` (§5.6) and the switch/state hooks are CONTRACTS-DETAIL's. The left panel's scope card is titled "Councils & centres" and keeps the Council index, Key Centres and Data & Methodology in place; nothing is rendered twice. No Urban Growth Boundary entry exists anywhere.
- **Council index**: a searchable list of the 31 councils read from `/data/lgas.geojson` through `fetchDataJson(DATA.lgas)` (no second download). Choosing an entry sets `useCouncilSelection.selectedLgaId` (src/core/store.ts) *and* asks the map to fly to that LGA by dispatching `window.dispatchEvent(new CustomEvent("urbanica:fly-to-lga", { detail: { lgaId } }))`; B listens, fits the LGA polygon and paints §5.1's selected layers through `promoteId: "lgaId"` feature-state (reapplied on style/source updates by `FeatureStateSync`). **Clearing rule:** another council replaces the highlight; a suburb selection (or its clear — `useSelection.select()`, including re-picking the already-selected suburb from search or a map click) clears it; key-centre selection, the Metropolitan-view reset, pan and zoom preserve it. Hidden or reduced on phones to a compact, accessible list.
- **Key centres list**: an accessible list of strategic centres (existing and future marked distinctly) from `/data/strategic-centres.geojson`, used on narrow viewports where labels are decluttered. Choosing an entry dispatches `urbanica:fly-to-centre` with `{ centreId }`; B fits the view around the centre point (zoom ≈ 12 — the published points carry ±1.3–3 km uncertainty; reduced motion honoured).
- **Cross-lane events (no shared file edits):** `urbanica:fly-to-lga` (`detail.lgaId`, a `LgaProps.lgaId`) and `urbanica:fly-to-centre` (`detail.centreId`). Both are dispatched on `window` by C and consumed by B. Neither changes the selection store.
- **Surfaces**: headings, cards, search and the legend sit on white / soft-white (`--u-surface`, `--u-panel`) with the existing borders and shadows. No full-map overlay gradients in `src/design`/`src/features` — the fade belongs to the map (B).
- **i18n**: all new strings in `src/i18n/en.ts` (English), consumed through `t()`.
- **Copy rules**: "locality" in methodology/attribution; "suburb" allowed in search copy; "31 council areas" only with the data present; the out-of-coverage lock markers read "Outside metropolitan Melbourne" *(map-interaction-legend round; the earlier "Outside MVP coverage" wording is retired)*; the rent tile is labelled "Rent" and the full data credits sit behind the "Data sources & credits" disclosure.
- **Targets**: ≥ 44 px for every control and list entry on phone; WCAG 2.2 AA contrast; visible focus; `prefers-reduced-motion` honoured.

---

## 7. Test contracts (Agent E)

E tests only through public interfaces: the files in §1–§4, the DOM hooks in §5.2, the zoom bands in §5.3 and visible text. Expected at the opening view (`data-zoom-band="overview"`): desktop 1280×800 — ≥ 20 visible `.lga-label`, **0** visible `.suburb-label`, one visible `.cbd-callout`, ≥ 8 visible `.centre-marker[data-status="existing"]`; phone 390×844 — ≥ 10 visible `.lga-label`, 0 visible `.suburb-label`, the callout visible, ≥ 6 markers. In the `locality` band: ≥ 20 visible `.suburb-label` on desktop after zooming into inner Melbourne. These numbers are floors B may exceed but not undercut without a contract change.

---

## 8. Fixtures

B may create synthetic fixtures for unit tests under `src/map/fixtures/` only. Every fixture carries `properties.note = "SYNTHETIC FIXTURE — not geographic data"` and must never be a runtime fallback. E's test fixtures live under `tests/fixtures/`. Nobody commits real-looking but invented geometry to `public/data/`.

---

## 9. Branches, base and merge order

- Pinned base commit: `51e9f7c29486204c84cc3f8a00656fce405d93db` (`main`).
- Integration branch: `integration/geographic-integrity`; agent branches start from the contract commit on it and target it in their pull requests.
- Merge order: A (geographic data + contracts it needs) → D (context data) → B (map layers, tuned on real data) → C (shell/legend) → E (integrated QA). E's harness PR may merge earlier if it passes on the integration branch at that point.
- `scripts/ci/lane-check.mjs` enforces the ownership manifest for `agent/*` branches against the pull request's base branch.
