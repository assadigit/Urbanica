# Urbanica Icon System — Implementation Specification

**Status:** Approved direction; implementation not started  
**Owner decision:** Tabler Icons  
**Date:** 29 December 2026  
**Repository:** `assadigit/urbanica`  
**Purpose:** Establish one consistent, maintainable icon system for the Urbanica interface without disrupting concurrent agent work.

## 1. Decision

Use the official **Tabler Icons React package**: `@tabler/icons-react`.

- Official package: https://www.npmjs.com/package/@tabler/icons-react
- Icon catalogue: https://tabler.io/icons
- React documentation: https://docs.tabler.io/icons/libraries/react
- Source repository: https://github.com/tabler/tabler-icons
- Licence: MIT.
- Version observed during specification: **3.62.0** (29 December 2026). Verify the current stable release and compatibility before pinning; do not use a floating version.

Do not install Phosphor, Lucide, Material Symbols, Iconoir or a second icon family. Tabler is the single default icon vocabulary for interface icons.

The package provides React SVG components, supports size/color/stroke props and tree-shaking. Import only the icons used; never import a giant icon registry or dynamically load the complete library.

## 2. Design intent

Urbanica should feel like a calm, carefully designed spatial-information product: modern, dependable, legible and quietly premium. Icons should clarify the interface, not decorate it.

### Visual rules

- Default to Tabler's outline icons.
- Preserve the native 24×24 viewBox and consistent geometry.
- Default stroke width: **1.8** (use 2 when 1.8 makes a small icon weak; do not vary arbitrarily).
- Rounded line caps and joins should remain native to Tabler.
- Icons inherit `currentColor`; do not hardcode a colour in individual icon usages.
- Use the existing Urbanica text, surface, border and accent tokens. Do not invent a new palette for icons.
- Default icons are neutral/muted, not green or blue by default. Accent colour is reserved for meaningful active, selected, success or warning states.
- Do not place every icon inside a circle, coloured tile, badge or decorative container.
- Do not use emoji, Unicode pictograms, hand-drawn substitutes or icons from another library.
- Filled variants are allowed only for a deliberate selected/active state or a clearly justified semantic distinction. Do not mix outline and filled icons randomly.
- Avoid icon-only meaning where a text label is clearer. Icons supplement labels; they do not replace them by default.

### Size tokens

Create a central icon-size scale and use it consistently:

| Token | Size | Intended use |
|---|---:|---|
| `xs` | 14px | Dense metadata only; rare |
| `sm` | 16px | Compact controls, small inline labels |
| `md` | 18px | Default card/category heading icon |
| `lg` | 20px | Standard toolbar and navigation controls |
| `xl` | 24px | Prominent controls and empty-state support |
| `2xl` | 32px | Large illustrative/empty-state use only |

Do not scale icons by arbitrary per-instance numbers unless a real layout need is documented. Icons must align optically with adjacent text; use inline-flex, centred alignment and a consistent gap.

### Colour tokens

Create icon-specific semantic aliases only where they add value, mapped to existing Urbanica tokens rather than new independent colours. For example:
- default / muted: inherit existing text-muted token;
- normal: inherit text token;
- interactive: inherit the parent control's foreground;
- active: existing accent token;
- status: existing status token only if one already exists and is used consistently.

Do not add status colours just for icons. Do not alter the existing overall palette, map styling, selection colour, typography, spacing, surfaces or card layout as part of this work.

## 3. Central implementation, not scattered imports

Create a small, typed icon-system boundary under the UI-owned design area, preferably:

- `src/design/icons/Icon.tsx` — shared rendering wrapper and public component API.
- `src/design/icons/registry.ts` — curated semantic icon-name-to-Tabler-component registry (or equivalent statically imported mapping).
- `src/design/icons/icons.css` — icon-specific CSS tokens and alignment rules, imported by the icon-system module itself so no global entrypoint edit is required.
- Add a short usage note only if useful; do not create a second documentation system.

The exact file layout may adapt to the current source structure after inspection, but preserve the principle: **one central icon API, one size scale, one stroke rule, one semantic registry**.

The wrapper should:
- accept a finite TypeScript union of approved semantic icon names, not arbitrary strings;
- accept a size token, with `md` as the normal default;
- inherit colour by default;
- support a narrowly scoped semantic tone only if it maps to existing design tokens;
- forward safe SVG props where needed;
- render decorative icons as `aria-hidden="true"` by default;
- allow an accessible title/label for genuinely meaningful standalone icons;
- avoid rendering duplicate accessible names when the adjacent button or text already labels the icon;
- preserve SVG focus behaviour (icons themselves should not become tab stops);
- avoid `any`, unsafe casts and runtime string-to-component lookup.

Use static named imports from `@tabler/icons-react` so Vite/Rollup can tree-shake unused exports. Do not use the dynamic-imports bundle, a complete icon pack import, a runtime CDN, or a remote icon font.

If a direct Tabler import is already sufficiently consistent and a wrapper would add needless abstraction, explain that in the implementation report and keep a central semantic registry/tokens regardless. Do not over-engineer.

## 4. Initial semantic vocabulary

Audit existing UI before choosing exact glyphs. The following are starting concepts, not permission to force a poor metaphor:

| Urbanica concept | Suggested Tabler icon direction |
|---|---|
| Lifestyle | shopping bag / heart / coffee, whichever best fits the actual tile meaning |
| Affordability | wallet / currency |
| Area type | home / buildings |
| Transport | train / bus / route |
| Known for | star / landmark |
| Essentials | map pin / map |
| Search | search |
| Close / clear | x |
| Back | arrow-left |
| Expand / collapse | chevron-down / chevron-up |
| External link | external-link |
| Information | info-circle |
| Location / selected place | map-pin |
| Map / layers | map / layers |
| Parks / green space | trees |
| Waterway | waves |
| Walking | walk |
| Cycling | bike |
| Accessibility | wheelchair |
| School / education | school |
| Health / hospital | medical-cross / hospital |
| Shopping / services | shopping-bag / building-store |
| Council / local government | building-community |
| Credits / sources | file-text / external-link |

The agent must verify actual exported names in the pinned package before importing. Icon names above are semantic suggestions; use the closest accurate Tabler glyph and record any substitutions. Do not invent an icon or approximate a geographic feature with a misleading symbol.

### Six suburb profile tiles

Apply icons to the six existing tile headings as a focused first use case:
- Lifestyle
- Affordability
- Area type
- Transport
- Known for
- Essentials

Place a small **16–18px** icon immediately before the heading, aligned to the heading baseline/centre. Use the same neutral foreground treatment for all six in the default state. Do not increase tile height, change the tile grid, alter card padding, or add coloured icon containers. The original tile content and status chips remain unchanged.

## 5. Where to use icons

Audit the actual app and add icons where they improve recognition or scanning:
- suburb profile tile headings;
- existing navigation and clearly icon-led actions;
- search, clear, close, back and disclosure controls;
- map controls and layer affordances, where these are interface controls rather than cartographic map symbols;
- relevant category/amenity labels when the interface already exposes those concepts;
- compact status or information affordances where an icon adds meaning.

Do not use this task as an excuse to redesign screens or add new features. Do not add icons to every paragraph, every data value, every list row or every card merely to increase icon density.

### Map/cartographic distinction

This task standardises **UI icons**. It does not automatically replace:
- MapLibre style symbols, sprites, map labels or geographic point symbology;
- data-driven cartographic markers;
- brand marks or the Urbanica logo;
- existing custom map assets whose visual language is intentionally different.

For map markers, first determine whether they are cartographic symbols governed by map-layer design. Leave them unchanged unless the UI owner and map owner agree on a specific migration. Do not change map geometry, data, layer IDs, map styles, attribution or geographic behaviour.

## 6. Repository coordination and no-race protocol — mandatory

The repository has concurrent workstreams and strict ownership. This work must not race them.

### 6.1 Wait for the current UI work

The current integrated release is still in flight: at specification time, PR **#48** (`integration/visual-fidelity → main`) is open. It includes the current UI-shell work (including the earlier UI-shell PR #44) and other agents' changes. **Do not edit UI-owned paths until PR #48, or its superseding integration/release PR, has merged into `main`.** If the release PR is closed without merge or replaced, reassess the active integration branch/PR and obtain the orchestrator's explicit go-ahead before writing.

At session start:
1. Read `docs/SPEC.md`, `docs/PLAN.md`, `orchestrator/AGENT-RULES.md`, `orchestrator/OWNERSHIP-MANIFEST.md`, `orchestrator/BASELINE.md`, the current UI agent's progress report and this spec.
2. Inspect current Git status, active branches/PRs, current integration/main head, and worktree ownership.
3. Identify the current integration/release PR and verify that it has merged into `main`. At specification time this is PR #48; re-check live GitHub state rather than assuming it is still open or still the relevant PR.
4. If the integration/release PR is still open, or any UI agent still has an active session/PR touching the owned paths, do **read-only discovery only**: inventory existing icons and usages, prepare a proposed mapping and tests plan, then stop. Do not edit shared files, create a competing worktree on the same paths, cherry-pick, or ask another agent to change its scope. Return a continuation prompt for after the release merge and UI ownership is clear.
5. Once the release has merged and UI ownership is clear, create a fresh isolated worktree/branch from the latest `main` (or the explicitly designated current integration base if the orchestrator says so). Never reuse another agent's worktree or branch.

### 6.2 Ownership

The UI shell is Agent C in the current geographic-integrity ownership manifest. Use a distinct branch/worktree for this follow-on, e.g. `agent/c-icon-system`, after the existing C PR has merged. Keep changes inside Agent C's permitted UI paths and the lane-check rules.

- UI-owned implementation: `src/design/**` and only the specific `src/features/**` files that need icons.
- Do not modify `src/map/**`, `src/layers/**`, `src/core/**`, `content/**`, `public/data/**`, `config/**`, `scripts/**`, `tests/**`, `docs/SPEC.md`, `orchestrator/**`, CI, or deployment configuration.
- Do not change `package.json` or `package-lock.json`: they are orchestrator-owned.
- Append the follow-on report to the existing C-owned progress file only if the orchestrator confirms that is the current convention; otherwise request a dedicated report path/manifest update. Never edit an orchestrator-owned document to make the branch pass.
- If the required path is not permitted by the current manifest or lane check, stop and write a precise `REQUEST:` rather than modifying the ownership rules yourself.

### 6.3 Dependency request

The UI agent must send an early `REQUEST:` to the orchestrator for the exact dependency:
- package: `@tabler/icons-react`
- requested version: `3.62.0` (or the latest stable compatible version verified at implementation time; pin exact version)
- licence: MIT
- reason: official tree-shakeable React components for the selected icon family.

The orchestrator alone updates `package.json` and `package-lock.json`, runs the package manager and commits the dependency change. The UI agent may prepare the implementation against the agreed version but must not run `npm install`, `npm ci`, `npm update` or manually edit lockfiles. If the dependency has not been approved/installed in the worktree, do not claim a green build; continue only with work that can be validated and record the blocker.

### 6.4 Sub-agents: parallel work without parallel writes

The lead agent **must use sub-agents** for parallel work, but must keep writes serialised.

Run these independent read-only work packages in parallel:
1. **UI inventory sub-agent:** enumerate current icons, inline SVGs, icon-like text glyphs and icon-bearing controls across the UI; report exact file paths and whether each should migrate, remain custom or be excluded.
2. **Icon mapping sub-agent:** propose and verify Tabler glyphs for the six suburb tiles, current navigation/actions and spatial/amenity vocabulary; report exact export names and any ambiguous metaphors.
3. **Accessibility/performance QA sub-agent:** review wrapper API, aria labelling, keyboard behaviour, tree-shaking/import strategy and expected bundle impact; propose tests and risks.

Sub-agents are read-only during this discovery/review phase. They must not edit files, install dependencies, commit, push or modify shared worktrees. The lead consolidates their findings, then becomes the **single writer** for implementation. After implementation, delegate a separate read-only review to at least one sub-agent. This provides parallel reasoning without concurrent edits or lockfile/worktree races.

## 7. Implementation sequence

1. **Baseline:** confirm current branch/worktree is clean; record base SHA; verify UI-shell PR has merged; inspect current implementation after merge.
2. **Parallel discovery:** run the three read-only sub-agent work packages in §6.4; consolidate a short icon inventory and mapping.
3. **Dependency gate:** request exact package/version/licence from orchestrator; wait for approval and availability.
4. **Foundation:** add central wrapper/registry/tokens under UI-owned design paths. Keep the public API small and typed.
5. **First rollout:** migrate the six suburb tile headings and the highest-value existing UI controls. Prefer small, isolated component diffs.
6. **Broader adoption:** migrate other obvious UI icons only where they can be changed without touching map/cartographic or concurrently owned code. Do not perform a blind global replacement.
7. **Verification:** run relevant tests and gates; check desktop and phone in a real browser; confirm no layout shifts or clipped tile headings. Inspect the built bundle to ensure unused icons are tree-shaken.
8. **Read-only sub-agent review:** ask QA sub-agent to inspect the diff and report missed inconsistencies, accessibility gaps, unnecessary icons and bundle concerns.
9. **Handoff:** commit, push and open PR to the correct integration branch. Do not merge or deploy. Provide screenshots, test output, dependency REQUEST status, changed paths and remaining gaps.

## 8. Required design tokens / API contract

Names may follow existing naming conventions, but the result must expose a central scale equivalent to:

- `--u-icon-size-xs: 14px`
- `--u-icon-size-sm: 16px`
- `--u-icon-size-md: 18px`
- `--u-icon-size-lg: 20px`
- `--u-icon-size-xl: 24px`
- `--u-icon-size-2xl: 32px`
- `--u-icon-stroke: 1.8` (or document a deliberate 2px default if that better matches actual Tabler rendering)

Use the existing design tokens for colour. Do not duplicate or fork the existing text, muted, accent, border or surface variables.

The wrapper should make the default size/stroke hard to accidentally bypass. Individual components should select semantic names, not set arbitrary stroke, colour and size values on each import.

## 9. Testing and acceptance criteria

### Functional
- The official Tabler React package is pinned and present after orchestrator approval.
- The central icon wrapper and semantic registry are typed; no unbounded string-to-component mapping.
- All rendered icons come from Tabler except documented logo/brand/cartographic exclusions.
- Only statically imported icons are included; no whole-library or remote-font loading.

### Visual
- The six suburb tile headings use coherent Tabler outline icons.
- Icons are crisp and optically aligned at desktop and phone widths.
- Existing card dimensions, tile grid, typography, text, map viewport and responsive layout remain unchanged except for the minimum space needed to accommodate the icon.
- No arbitrary icon colours, coloured circles, icon badges or decorative backgrounds.
- No icon overlaps, wrapping regressions, clipped labels or unexpected baseline shifts.
- Dark/light variants are not in scope unless the current app has them; do not introduce a theme.

### Accessibility
- Decorative icons are hidden from assistive technology.
- Icon-only buttons retain meaningful accessible names on their parent controls.
- No duplicate screen-reader announcements.
- Icons do not become focusable.
- Existing keyboard and focus-visible behaviour is unchanged.

### Quality gates
Run the repository-required gates that are valid for the branch and environment:
- `npm run lint`
- `npm test`
- `npm run build`
- relevant Playwright checks / Chromium screenshots for desktop 1280×800 and phone 390×844.

Follow the current agent rules for shared installs: do not run package install commands from the UI worktree. If tests cannot run because the orchestrator dependency change is pending, report exactly that; never fabricate a pass.

### Bundle
Record before/after build output or a reproducible bundle inspection. Verify that only imported icon components are included and that the icon package does not create a large runtime payload. Do not set an arbitrary bundle budget without a baseline; report measured delta.

## 10. Explicit non-goals

- No redesign or re-layout of the suburb page, profile cards, navigation or map.
- No new map layers, map markers, geographic data, routes or spatial features.
- No new dark mode.
- No custom icon drawing or modification of Tabler SVG path data.
- No icon webfont, CDN or runtime network dependency.
- No replacement of the Urbanica logo or third-party brand marks.
- No blanket rule that every section or text row needs an icon.
- No changes to unrelated agents' files, test infrastructure, CI, deployment or shared contracts.

## 11. Completion report

The lead must report:
- base SHA, branch, worktree and confirmation the prior UI-shell PR merged;
- sub-agents used and their read-only findings;
- exact dependency version/licence and orchestrator approval status;
- all files changed;
- icon semantic map (UI concept → Tabler export);
- tokens/API established;
- existing icons migrated and intentionally excluded;
- lint/test/build/Playwright results (actual command output and counts);
- desktop and phone evidence paths;
- measured bundle impact;
- commits and PR URL;
- blockers, REQUESTs and next-session prompt.

**Definition of done:** Urbanica has one centrally governed Tabler icon system, the six suburb profile tiles use it consistently, the most useful existing UI icon affordances have been migrated without changing product behaviour or layout, accessibility and tree-shaking are verified, and the change is isolated in its own reviewed PR.
