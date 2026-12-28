# Urbanica UI/UX Laws

This document is a concise design contract. The complete requirements and acceptance criteria remain in `../spec.md` (Sections 7–10 and 12–14).

## 1. Product aesthetic

- Apple-style minimalism: predominantly white and soft-white surfaces, restrained typography, generous negative space, quiet borders and subtle elevation.
- The map should feel like a premium exploration atlas with a light video-game discovery metaphor—not a fantasy game HUD.
- Avoid saturated fills, neon, dark vignettes, smoky fog, excessive blur, noisy textures, heavy gradients and decorative clutter.
- Search, headings, legends and information cards must sit on clean white/soft-white surfaces. Never place essential text over busy basemap detail.

## 2. Open versus not-yet-covered context

- Active 31-LGA MVP geography remains crisp, fully legible and visually dominant.
- Outside-MVP regional context may be shown as a subtle teaser, but it must progressively dissolve into white toward canvas edges and UI zones.
- Use a restrained white-to-transparent mask/gradient or equivalent layered rendering. The visual result should be clean negative space, not a blurred map behind the UI.
- Do not render a fully visible blurred regional map beneath headings/cards.
- Lock iconography is optional, small and sparse. A lock means only “not included in this MVP”; it does not mean a statutory planning status or guarantee future roadmap coverage.
- Do not create a fabricated future-expansion polygon. If the future scope is undecided, show only subdued, sourced regional context.
- The fade is presentational only. It must not alter source geometry, computed coverage, the actual metropolitan perimeter or spatial queries.
- The 31-LGA perimeter must remain continuous, crisp and un-faded, including where the surrounding map dissolves to white.

## 3. Map label hierarchy

### Overview / first full-metropolitan view
- Show council/LGA names only as the primary area-name layer: all 31 where legibility permits, using collision-aware placement and sensible line breaks.
- Council labels are larger and semibold/bold, with strong contrast and consistent typography.
- Suppress suburb/locality labels at this zoom. Do not allow locality names to compete with council names.
- Show a separately sourced CBD/Hoddle Grid outline/callout and a limited set of verified strategic-centre markers. These are a distinct strategic-context hierarchy, not substitutes for council labels.
- If all 31 labels cannot be legibly displayed at a viewport, use responsive decluttering plus a searchable/list companion; never shrink text to illegibility or misplace labels outside their geography.

### Transition zoom
- Council labels gradually reduce emphasis/fade as locality labels become eligible.
- Avoid sudden label popping where possible. Respect reduced-motion preferences.

### Locality zoom
- Reveal bounded official locality names progressively, with collision detection and minimum readable size.
- Hide or de-emphasise council labels so the two hierarchies do not compete.
- Use official locality naming and stable source identifiers; do not label every locality as a “suburb” if it is rural.

### Detailed zoom
- Reveal only additional map detail supported by the data and useful at that scale. Keep labels decluttered.

Zoom thresholds must be tuned from real desktop and mobile screenshots, not guessed once. Document thresholds in code/config and test transition states.

## 4. CBD and strategic context

- The first view must help the user immediately locate Melbourne's central city/CBD.
- Prefer the current Melbourne Planning Scheme Hoddle Grid Plan / Local Area Boundary when its geometry and terminology are verified. Label it “Hoddle Grid (CBD core)” if that is what the source represents.
- If using a broader City of Melbourne central-city description or derived digitisation, label it accurately, e.g. “Melbourne Central City (indicative extent)”. Never silently claim an indicative outline is a statutory CBD boundary.
- Never use the entire City of Melbourne LGA as a CBD proxy.
- Show verified metropolitan activity centres as point/anchor markers unless an adopted authoritative centre boundary is available. Do not invent catchment polygons.
- Candidate centres in the spec must be checked against the current Plan for Victoria / current official planning source before display.
- CBD geometry and activity-centre points are independent context layers and must never affect the metropolitan coverage perimeter.

## 5. Cartographic hierarchy

1. Active metropolitan coverage perimeter: strongest geographic outline.
2. LGA internal boundaries and council labels: visible but subordinate to outer perimeter.
3. Locality boundaries and labels: zoom-dependent.
4. CBD/Hoddle Grid context: distinctive but restrained.
5. Strategic-centre markers: limited and collision-aware.
6. Regional context: low-contrast, source-grounded, progressively fading to white.

Keep water, parks and roads quiet. Do not use basemap styling that makes the official boundaries hard to read.

## 6. Layout and interaction

- Preserve the existing application architecture and map engine unless a documented technical blocker requires a change approved by the orchestrator.
- Search remains discoverable and usable without obscuring map orientation.
- Information cards/panels use white or soft-white backgrounds, subtle borders/shadows and clear hierarchy.
- Zoom, reset/locate and layer controls must have clear affordances, accessible names and adequate touch targets.
- On mobile, preserve the CBD and key-centre context through compact labels/callouts or an accessible “Key centres” list. Do not simply drop important context.
- Avoid UI overlays covering the metropolitan perimeter or important labels at common viewport sizes.

## 7. Accessibility and motion

- Maintain readable contrast and text sizes; do not rely on colour alone for open/locked distinction.
- Keyboard navigation and visible focus are required for controls.
- Respect `prefers-reduced-motion`; the map remains understandable with transitions disabled.
- Fades must not reduce the contrast of the active metropolitan outline or important markers.
- Provide accessible text/legend descriptions for the coverage and context layers.

## 8. Visual QA checklist

Capture at minimum: desktop overview, narrow desktop, mobile overview, transition zoom, inner-city locality zoom, outer-fringe locality zoom, and information/legend open.

Pass only if:
- White/soft-white is the dominant UI surface.
- No busy/blurred regional basemap sits beneath text or cards.
- Regional context dissolves naturally into white without a hard band or dark vignette.
- Active coverage edge remains sharp and exact.
- Overview prioritises council labels; locality labels do not compete.
- CBD and strategic-centre context is visible and correctly named.
- The map remains usable on mobile and with reduced motion.
