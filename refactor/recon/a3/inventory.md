# A3 reconnaissance — inventory (read-only, 2027-01-01)

Tree: `main` 7389aeb1 (= `refactor/integration` minus the two sprint documents). 73 files / 11,821 lines: `src/features/` 52, `src/design/` 18, `src/i18n/` 3 (30 of the 73 are test files).

## 1. Files by size (lines)

| Lines | File | Role |
|---|---|---|
| 1,880 | `src/design/ui.css` | every interface component's CSS, one file |
| 415 | `src/features/ScopeCard.tsx` | `Swatch`, `LegendRow`, `LegendGroup`, `AreaCharacterLegendGroup`, `BoundaryLegendGroup`, `MapLegend`, `ScopeCard` |
| 384 | `src/i18n/en.ts` | 232 English strings, flat `as const` |
| 349 | `src/features/LayerControl.tsx` | group/kind tables, `GroupSwatch`, `GroupRow`, `BusRow`, five `*Kinds` components, `LayerRows`, `LayerControl` |
| 329 | `src/features/scope.ts` | three GeoJSON loaders, `loadBuildMetadata`, fly-to events, `useScopeData`, `afterOpening` |
| 326 | `src/features/SearchBox.tsx` | combobox: `KIND_LABELS` (39 kinds), pick logic, keyboard handling, three inline option branches |
| 302 | `src/features/searchIndex.ts` | index contract, loader, `placeOf`, `flyToPlace`, `brandIconUrl`, `kindIconName`, `kindDotColor` |
| 239 | `src/features/landmarks.ts` | zod schema, matching helpers, zustand store, loader, `useLandmarksData`, `flyToLandmark` |
| 210 | `src/features/walkability.ts` | zod schema, bands, view builder, loader, hook |
| 203 | `src/features/landUse.ts` | zod schema, colours, `landUseColor`, view builder, loader, hook |
| 188 | `src/design/tokens.css` | design tokens + global reset + `[hidden]`, `:focus-visible`, reduced-motion |
| 162 | `src/features/SuburbPage.tsx` | full page (CBD, Carlton) |
| 148 | `src/features/LayerSwatches.tsx` | CSS-drawn swatches (`Road`, `Transit`, `BusLine`, `Dot`, `LogoTile`, `Park`, `Landmark`) |
| 143 | `src/features/seifa.ts` | zod schema, bands, view builder, loader, hook |
| 125 | `src/features/BottomSheet.tsx` | phone sheet |
| 107 | `src/features/rent.ts` | loader, `rentView`, hook |
| 98 | `src/features/LandUseCharacter.tsx` | profile row (land use) |
| 96 | `src/features/SuburbPreview.tsx` | preview: guide line, three profile rows, tile grid, "read more" |
| 94 | `src/features/CouncilIndex.tsx` | filterable council list |
| 93 | `src/features/SocioEconomicProfile.tsx` | `Star`, `Stars`, profile row (SEIFA) |
| 81 | `src/features/Home.tsx` | header, panel, legend, sheet; Escape; brand teal sync |
| 79 | `src/features/KeyCentres.tsx` | key-centres list |
| 76 | `src/features/Walkability.tsx` | profile row (walkability) |
| 75 | `src/features/PreviewPanel.tsx` | desktop panel |
| 61 | `src/design/icons/icons.css` | icon sizes / tones |
| 59 | `src/features/useCompactPanel.ts` | `useCompactPanel`, `usePhoneLayout` (two copies of one matchMedia hook) |
| 53 | `src/features/content.ts` | glob-imported suburb content, `formatDate`, `sourceHost` |
| 51 | `src/features/suburbs.ts` | suburb index loader + `filterSuburbs` |
| 47 | `src/features/Methodology.tsx` | disclosure |
| 45 | `src/features/Credits.tsx` | credits disclosure |
| 40 | `src/design/Tile.tsx` | tile primitive |
| 36 | `src/features/choropleth.ts` | three mutually exclusive layer stores (already a factory) |
| 33 | `src/features/fields.ts` | `fieldText` |
| 25 | `src/design/brand.ts`, `Pin.tsx` | brand teal sync; pin glyph |
| 15 | `src/i18n/index.ts` | `t()` |

Tests colocated in the lane: 22 files in `src/features/`, 3 in `src/design/`, 4 in `src/design/icons/`, 1 in `src/i18n/` (30 files, ≈ 4,300 lines).

## 2. `ui.css` — section map and cascade dependencies

### Sections in file order (line ranges in the current file)

| Lines | Section | Styled component (owner) |
|---|---|---|
| 14-57 | typography helpers, `.u-chip` | everywhere (A3) |
| 59-110 | `.u-btn`, `.u-btn-primary`, `.u-iconbtn` | A3 |
| 112-193 | `.u-header`, `.u-logo`, `.u-logo-mark`, `.u-skip` | `features/Home.tsx`, `design/LogoMark.tsx` (A3) |
| 195-336 | search combobox, options, popup footers | `features/SearchBox.tsx` (A3) |
| 338-447 | `.u-search-focus-overlay`, `.u-search-pin*`, `.u-focus-card*`, keyframes `u-search-pin-in` / `u-focus-card-in` | **`src/map/SearchFocus.tsx` (A1)** |
| 449-555 | `.landmark-card*` | **`src/layers/landmarks/Card.tsx` (A2)**; reuses `u-focus-card-in` from the section above |
| 557-612 | `.u-panel`, `.u-preview*`, `.u-intro*` | `PreviewPanel`, `SuburbPreview` (A3) |
| 614-718 | `.u-scope*`, `.u-skyband`, `.u-skyline*`, `.u-pill`, `.u-pin` | `ScopeCard`, `design/Skyline.tsx`, `design/Pin.tsx` |
| 720-958 | `.u-legend*`, `.u-swatch*`, `.u-switch*` | `ScopeCard.tsx` legend parts, `KeyCentres`, `LayerSwatches` |
| 960-1331 | `.u-layer-*`, `.u-lswatch*` | `LayerControl.tsx`, `LayerSwatches.tsx` |
| 1333-1457 | `.u-disclosure*`, `.u-chevron` (+ its placements), `.u-filter`, `.u-list*`, `.u-methodology` | `CouncilIndex`, `KeyCentres`, `Methodology`, every disclosure's chevron |
| 1459-1524 | `.u-tile*` | `design/Tile.tsx` |
| 1526-1613 | `.u-panel-compact`, `.u-preview-compact …`, `.u-credit-line` | `PreviewPanel`, `Credits` |
| 1615-1629 | `.u-credits` | `Credits.tsx` |
| 1631-1732 | `.u-sheet*` + the 768 px panel/sheet switch | `BottomSheet.tsx` |
| 1734-1793 | `.u-page*`, `.u-back`, `.u-tile-grid-wide` (+900 px), `.u-loading` | `SuburbPage.tsx` |
| 1795-1822 | `.u-map-legend*` (compact single-line style), `.u-credits-info*`, `.u-info-icon` | `MapLegend`, `Credits` |
| 1824-1880 | `.u-seifa*`, `.u-stars`, `.u-star*`, `.u-landuse*`, `.u-walk*` (compact single-line style) | the three profile rows |

Lines 1795-1880 are written in a compact one-line-per-rule style while the rest of the file is multi-line. The file is not Biome-formatted today (there is no Biome config in the repository; `npm run lint` runs Biome's defaults on `src tests scripts`).

### Rules that win by source order at equal specificity (must keep their relative order)

| Earlier rule | Later rule that must follow it | Why |
|---|---|---|
| `.u-legend-row` (752) | `.u-legend-row-switch` (909) | same specificity (0,1,0); the switch row changes `align-items` |
| `.u-list-item:hover` (1419) | `.u-list-item[aria-current="true"]`, `[aria-current]:hover` (1425-1426) | same specificity (0,2,0); the picked row must stay blue under the pointer |
| `.u-chevron` (1370) | `.u-sheet .u-chevron` (1376) | (0,1,0) → (0,2,0), also used by `toolkit.css` selectors |
| `.u-disclosure-toggle[aria-expanded="true"] .u-chevron` (1381), `.u-sheet[data-expanded="true"] .u-chevron` (1706), `.u-map-legend-toggle[aria-expanded="true"] .u-chevron` (1800) | in this order | three (0,3,0) rules; today each matches a different element, so order is only defensive — kept anyway |
| `.u-legend-heading` (739) | `.u-map-legend .u-legend-heading` (1802) and again (1812) | the compact legend overrides padding/size, then adds `white-space` |
| `.u-swatch` (772), `.u-swatch-dot` (800) | `.u-list-sub .u-swatch` (1447), `.u-map-legend .u-swatch` (1804), `.u-map-legend .u-swatch-dot` (1805) | each later rule re-sizes the same box for its container |
| `.u-credits` (1617) | `.u-credits-info .u-credits` (1822) | margins inside the info disclosure |
| `@keyframes u-focus-card-in` (398) | `.landmark-card` (481) | the landmark card reuses this keyframe; the keyframe must stay defined |

Specificity-driven pairs (safe as long as both rules exist): `.u-preview-top .u-iconbtn` → `.u-preview-compact .u-preview-top .u-iconbtn`; `.u-lede`, `.u-tile`, `.u-tile-grid`, `.u-tile-label`, `.u-tile-value`, `.u-chip`, `.u-preview` → their `.u-preview-compact …` versions; `.u-panel` → `.u-panel-compact`; `.u-tile-grid` → `.u-tile-grid-wide` → `@media (min-width: 900px)`; `.u-legend` → `.u-map-legend .u-legend`; `.u-switch*` → `.u-map-legend .u-switch*`.

Media queries in the file: `(max-width: 768px)` at 551 (landmark image), 1637 (panel hidden, sheet shown), 1813 (legend position); `(min-width: 900px)` at 1783. Three of them are also read in TypeScript: `useCompactPanel` (`(min-width: 769px) and (max-height: 880px)`), `usePhoneLayout` and `MapLegend`'s initial state (`(max-width: 768px)` / `innerWidth > 768`).

### Cross-file dependencies on this stylesheet

- `tokens.css` (imported first by `Home.tsx` and `SuburbPage.tsx`) sets `[hidden] { display: none !important }`, the global `:focus-visible` outline and the reduced-motion override that `ui.css` comments rely on.
- `src/toolkit/toolkit.css` (A4): `@media print` hides `.u-header, .u-panel, .u-map-legend, .u-sheet` with `!important`; `body:has(.u-sheet[data-expanded="true"]) .toolkit-ui { display: none }` reads A3's `data-expanded` attribute.
- Built order today: `tokens.css` → `ui.css` → `icons.css` → `MapView.css` (370 top-level rules in `index-*.css`). No rule in `icons.css` or `MapView.css` competes with a `ui.css` rule at equal specificity.

## 3. Repeated logic (census of exact or near-exact copies)

| # | Pattern | Copies | Where |
|---|---|---|---|
| 1 | loader: `fetchDataJson` → `safeParse` → module cache `undefined \| null \| T` → `console.error` on a bad file | 5 | `rent.ts`, `seifa.ts`, `walkability.ts`, `landUse.ts`, `landmarks.ts` (the last also pushes the zustand store) |
| 2 | `useX()` hook: `useState(null)` + effect + `let live` + `loadX().then(set)` | 4 | `rent.ts`, `seifa.ts`, `walkability.ts`, `landUse.ts` (`landmarks.ts` has a variant with an `enabled` flag) |
| 3 | loader: module `cache` + `inFlight` promise → GeoJSON feature properties → pick fields → sort | 4 | `scope.ts` ×3 (`loadCouncilIndex`, `loadKeyCentres`, `loadCentralCityContext`), `suburbs.ts` ×1; `searchIndex.ts` is the fifth with "do not cache a failure" |
| 4 | `let live = true` effect around a promise | 10 sites / 9 files | every loader hook, `PreviewPanel`, `BottomSheet`, `SuburbPage` ×2, `Home`, `scope.ts` |
| 5 | `const [open, setOpen] = useState(false); const bodyId = useId()` disclosure | 11 sites / 10 files | `CouncilIndex`, `KeyCentres`, `Methodology`, `Credits`, `SocioEconomicProfile`, `LandUseCharacter`, `Walkability`, `MapLegend`, `ScopeCard`, `LayerControl`, `BottomSheet` |
| 6 | matchMedia hook (initialise, subscribe, unsubscribe) | 2 | `useCompactPanel`, `usePhoneLayout` |
| 7 | selection → `suburbs.find` → `loadContent` effect | 2 | `PreviewPanel`, `BottomSheet` (identical) |
| 8 | tile grid with the affordability/rent special case and the draft chip | 2 | `SuburbPreview`, `SuburbPage` (the page adds a source line) |
| 9 | guide-line paragraph with the "Not yet checked" chip | 2 | `SuburbPreview`, `SuburbPage` |
| 10 | profile row shell: container, row, label, title + ⓘ button, body, how-to disclosure | 3 | `SocioEconomicProfile`, `LandUseCharacter`, `Walkability` (class prefix differs: `u-seifa`, `u-landuse`, `u-walk`); the CSS repeats the same three blocks (1824-1880) |
| 11 | legend switch row: `<li class="u-legend-row u-legend-row-switch">` + `Swatch fill` + `label.u-switch-label > input.u-switch + span` | 5 | `ScopeCard.tsx` lines 164-302 |
| 12 | legend note row: `<li class="u-legend-row" data-entry="…-note">` + empty span + `span.u-legend-sub` | 5 | `ScopeCard.tsx` lines 213-303 |
| 13 | `*Kinds` symbol list: `ul.u-layer-kinds[role=list]` + `li.u-layer-kind` rows + note | 5 | `LayerControl.tsx`: `ShoppingKinds`, `NewcomerKinds`, `ServiceKinds`, `FacilityKinds`, `ParksKinds` |
| 14 | checkbox row: `label.u-layer-toggle > input.u-layer-checkbox + Icon + span.u-layer-name + span.u-layer-symbol` | 2 | `GroupRow`, `BusRow` |
| 15 | brand-icon-or-glyph slot: `span.u-option-icon[style=color] > Icon + img(onError hide, onLoad .is-loaded)` | 2 in the lane (+1 outside) | `SearchBox.tsx` landmark branch and place branch; `src/map/SearchFocus.tsx` (A1) has the same markup with `u-focus-card-icon` |
| 16 | `formatStars` | 2 | `seifa.ts:58`, `walkability.ts:113` |
| 17 | date formatting | 5 variants | `formatUtcDate` (UTC, `scope.ts`), `formatDate` (local, `content.ts`), `monthYear` (`rent.ts`), inline `toLocaleDateString` in `LandUseCharacter.tsx` (local) and `Walkability.tsx` (UTC) — **the variants differ on purpose; each is kept** |
| 18 | the option's `.u-option-icon` / `.u-focus-card-icon` CSS blocks | 2 identical blocks | `ui.css` 282-302 and 412-432 |

Import cycle inside the lane: `features/ScopeCard.tsx` ↔ `features/KeyCentres.tsx` (`Swatch` lives in `ScopeCard`, which renders `KeyCentres`). The only cycle in `src/` (confirmed by A2's reconnaissance).

## 4. Accessibility and keyboard (what exists and must keep working)

- **Combobox** (`SearchBox`): `role="combobox"` with `aria-expanded`, `aria-controls`, `aria-haspopup="listbox"`, `aria-autocomplete="list"`, `aria-activedescendant`; listbox and popup carry `tabIndex={-1}` so the scrollable box is not a Tab stop; `ArrowDown`/`ArrowUp` wrap, `Home`/`End` jump, `Enter` picks, `Escape` closes then clears; outside pointer-down closes; options keep focus on the input (`onMouseDown.preventDefault`). `role="status"` announces "no match"; the loading hint is `aria-live="polite"`.
- **Disclosures**: every collapsible is a `<button aria-expanded aria-controls>` over a `hidden` body. The three profile rows instead mount their body only while open (`{open && <div id=…>}`), so `aria-controls` names an absent element while closed — an existing inconsistency, preserved as is (not an approved markup change); noted for A9.
- **Targets ≥ 44 px**: `.u-btn`, `.u-iconbtn`, `.u-option`, `.u-search-input`, `.u-filter`, `.u-layer-toggle`, `.u-list-item`, `.u-disclosure-toggle`, `.u-sheet-toggle`, `.u-switch-label`, `.u-skip`. The compact floating key deliberately reduces `.u-switch-label` to 36 px (`ui.css` 1807); the a11y e2e gate checks zoom, sheet, scope and list targets, not the key's switches. Preserved.
- **Focus**: global `:focus-visible` 2 px accent outline (`tokens.css`), the skip link slides in on focus, `.landmark-card-close:focus-visible`.
- **Decorative elements** are `aria-hidden`: swatches, skyline, logo mark, icons, stars, the sheet grabber, the land-use parts list (the bar carries `role="img"` + label). Lists carry `role="list"` because the global `ul { list-style: none }` drops list semantics in Safari/VoiceOver.
- **Keyboard paths**: Tab reaches skip link → logo → search → panel controls; `Escape` on the window clears the selection (`Home`); council/centre rows are native buttons; the bus sub-toggle is a real checkbox that is `disabled` while its parent group is off.
- **Nested `<li>`**: `BusRow` (`<li class="u-layer-row u-layer-sub">`) is a child of the transit `GroupRow`'s `<li>`; React's `validateDOMNesting` reports `<li> cannot appear as a child of <li>` in development builds. `layerControl.test.tsx:113-117` asserts `transitRow.contains(busRow)`. Proposed correction: wrap the bus row in `<ul role="list">` inside the transit row (valid, containment kept, no CSS, no test change). Visual: the row keeps `u-layer-sub`'s 48 px inline indent.
- Cosmetic defects found (not markup changes): `ScopeCard.tsx:122-123` has a duplicated `/**` opener; `Credits.tsx:38` is mis-indented; style-free class hooks `u-option-glyph`, `u-search-list`, `u-layer-head`, `u-logo-peak` (pinned by `brand.test.tsx`), `is-line-thin`, `u-map-legend-body` (pinned by `mapLegend.test.tsx`) carry no rule and are kept as selectors.

## 5. RTL / LTR

No right-to-left support exists and none is needed by the product: `index.html` is `lang="en"` without `dir`, there is one locale, and `t()` has no direction logic. Every horizontal property in `ui.css`, `tokens.css` and `icons.css` is logical (`inline-start`/`inline-end`, `margin-inline-*`, `border-inline-*`, `text-align: start`); the only physical values are vertical (`bottom`, `top`, `translateY`) or symmetric (`90deg` repeating gradients). One physical detail: the picked council row's bar is `box-shadow: inset 2px 0 0 0` (a left edge). Rule for the refactor: introduce no physical horizontal property.

## 6. `src/i18n/`

`t(key, vars)` replaces `{name}` placeholders; `StringKey` is `keyof typeof en`; `tileLabels` is a separate record keyed by the tile ids. The completeness gate (`index.test.ts`) globs `src/**/*.{ts,tsx}` as raw text, extracts keys from every `t(…)` call and fails on a used-but-missing, defined-but-unused or empty key; only the file named `i18n/en.ts` is excluded from the scan, and six `map.*` keys are pinned by text for the map lane. Consequences for this lane: new component files may call `t("existing.key")` freely; keys must not be renamed; the table must stay in the one file (a split would register every key as "used" and void the unused-key check).

## 7. Tests and visual-regression risk

- **Unit tests in the lane** (30 files) exercise the components through their public props and the DOM; 58 distinct `.u-*` classes and 23 `data-testid` values are referenced by them and by the Playwright gates.
- **Tests that read source as text**: `design/tokens.test.ts` (`tokens.css` and `src/map/theme.ts`), `design/icons/icons.css.test.ts`, `design/icons/guard.test.ts` (the registry's import form), `i18n/index.test.ts` (the whole tree). No test reads `ui.css`.
- **Structure-pinned assertions** to keep green without edits: `layerControl.test.tsx:117` (bus inside transit), `home.test.tsx:49-53` (one scope card in the panel and one in the sheet, no `.u-legend` in the panel, `map-legend` present), `scopeCard.test.tsx` (skyband attributes, pill inside the band), `search.test.tsx:185-193` (inline `style.color` on `.u-option-icon`, the `img` error fallback), `brand.test.tsx:88` (two `path.u-logo-peak`), `mapLegend.test.tsx` (row order, group headings, `data-entry` hooks), `preview.test.tsx` (compact classes, credit counts), `credits.test.tsx` (12 paragraphs).
- **Playwright gates** (`tests/e2e/`): `a11y` (names, Enter toggles, 44 px targets on phone, contrast), `map-ui` (legend placement, rent tile and credits disclosure, stars row, no horizontal scroll at Mount Cottrell, boundary switches), `overview` (scope card, councils, centres, Escape), `search`, `landmarks`, `app` (Escape clears, deep link). There are **no screenshot baselines** (`screenshot: "only-on-failure"`); visual regression is covered only by these functional checks, so every A3 PR attaches before/after screenshots at 1280×800, 1280×700 (compact) and 390×844.
- **Visual-regression hot spots**: the compact panel (`.u-preview-compact` chain), the compact floating key's overrides of legend sizes, the container-query sized profile rows (the Mount Cottrell no-horizontal-scroll regression), the phone sheet's collapsed peek and `data-expanded`, the chevron rotation rules, and the bus row indent.
- **Lint**: Biome runs with defaults; `ui.css:1493` carries the one `noDescendingSpecificity` suppression, which must travel with its rule when the file is split.

## 8. Sandbox notes for reproducing the baseline

`npm ci` → `npm run lint` → `npx tsc --noEmit` → `npm test` (73 s) → `npm run build`; serve with `node scripts/e2e/serve.mjs --port 4173 --fixture tests/fixtures/detail-tiles`. The 404s in the browser console on the opening view are the brand icons that are not shipped yet (the glyph fallback the code documents), not a defect introduced by anything.
