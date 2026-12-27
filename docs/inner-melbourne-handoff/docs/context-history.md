# Urbanica — Compact Context & Decision History

This file captures the product decisions made in the Urbanica design discussion so future collaborators and AI assistants can continue without reconstructing the conversation.

## Project origin

The user is designing a high-fidelity responsive web application that presents Melbourne suburbs and neighborhoods to immigrants and travelers. The original visual direction was Apple-inspired: minimal, modern, premium, accessible, with light and dark themes, a map, silver boundaries, and a selectable area preview.

## Product positioning

The product evolved from a map of Melbourne suburbs into an **interactive Inner Melbourne neighborhood atlas / neighborhood intelligence platform**. The map is the primary exploration interface; helping newcomers understand where they might belong is the product purpose.

## Geographic scope

User explicitly chose **Inner Melbourne, including surrounding inner suburbs, excluding Greater Melbourne**. This is not limited to the strict City of Melbourne municipal boundary.

Candidate areas discussed include Melbourne CBD, Carlton, Carlton North, Parkville, Fitzroy, Fitzroy North, Collingwood, Abbotsford, Richmond, East Melbourne, North Melbourne, West Melbourne, Kensington, Docklands, Southbank, South Yarra, and Prahran. Final coverage must be validated using authoritative geography.

## Audience and first-glance question

The preview must answer:

> WHAT IS THE MOST IMPORTANT THINGS I NEED TO KNOW ABOUT THIS AREA AS AN IMMIGRANT ON FIRST GLANCE?

The preview is not a miniature dedicated page. It is a fast decision-support surface.

## Preview content model (six categories)

1. Lifestyle — vibrant, quiet, family-oriented, student-friendly, urban/walkable, cultural, etc.
2. Affordability — relative grade plus indicative rent with property type, currency, period, source and date.
3. Neighborhood character — neutral, evidence-based social/residential profile; avoid judgmental “high class/lower class” language.
4. Accessibility / transport — train, tram, bus, useful connectivity, and sourced travel context.
5. Famous for — cafés/restaurants, shopping, universities, business/industry, culture, parks, entertainment, heritage.
6. Everyday convenience — supermarkets, healthcare, schools/childcare, parks and essential services.

The preview should be scannable in 5–10 seconds. Area name must be much larger and more prominent, with generous whitespace.

## Dedicated area page

Every area should have a dedicated page with deeper detail: overview, housing/rent breakdown, transport routes and travel assumptions, landmarks, amenities, local life, area profile, internal precincts, data sources and methodology.

## Geographic hierarchy and nested boundaries

Three levels:
1. Inner Melbourne (product extent)
2. Suburb / primary area
3. Internal precinct / district

User specifically requested faded internal boundaries in the preview when a suburb contains meaningful inner areas. These become clearer on zoom. The parent suburb remains visually dominant. Precincts may be official, locally recognized, or editorially defined; provenance must be explicit. Do not invent subdivisions and imply official status.

## Accepted visual direction

The user accepted a combination of:
- Concept A: Editorial Atlas — spacious, premium cartography, typography, map as hero.
- Concept B: Neighborhood Explorer — useful structured information architecture.

The user also accepted the following final design decisions:
- Map style: **Hybrid** — editorial and calm at overview scale; more detailed streets, transport, landmarks, and internal boundaries as users zoom.
- Preview position: **Left floating panel** on desktop.
- Internal precinct visibility: **Both** — faded in preview and clearer on zoom.
- Area name: large, prominent, generous whitespace.
- Selected primary area: cobalt-blue outline and restrained translucent fill.
- Internal boundaries: thin faded silver, optionally dashed.
- Desktop map dominant; preview left.
- Mobile full-screen map with draggable bottom sheet.
- Light and dark modes both supported.
- Apple-inspired typography, using SF Pro where available with appropriate system fallbacks.

## Interaction model

- Hover: subtle preview/highlight, no committed selection.
- Click: lock selection and open/update preview.
- Double-click: zoom into selected area.
- Provide visible zoom controls and keyboard alternatives; do not rely solely on double-click.
- Internal precinct hover/focus emphasizes it while preserving parent context.
- Mobile tap replaces hover and opens bottom sheet.
- Escape/clear selection behavior should be supported.
- Search/list alternative required for accessible non-map exploration.

## Potential later features

- Map modes: neighborhood, transport, landmarks, affordability.
- Neighborhood comparison.
- “Find my kind of neighborhood” preference flow.
- Saved neighborhoods and shortlists.
- Shareable area pages.
These are later phases, not MVP blockers.

## Roadmap agreed in principle

- Phase 0: geographic, data, and design foundations.
- Phase 1: core atlas MVP, boundaries, interactions, preview, dedicated page, responsive behavior, themes.
- Phase 2: reliable housing/transport/landmark/amenity data, methodology, map modes, comparison.
- Phase 3: personalized discovery, saved lists, sharing.
- Phase 4: refinement and expansion.

## Visual concepts generated during the discussion

Five image assets from the conversation are included in `assets/design-references/`. They are visual direction references, not production UI, not geographic truth, and not a source of verified statistics. Some mockups contain illustrative/incorrect map labels or placeholder figures. Use them only for composition, hierarchy, palette, and interaction inspiration. Do not reproduce their geographic inaccuracies or fabricated figures.

## Important guardrails

- Accuracy and trustworthiness matter more than decorative polish.
- Never invent production rent figures, population statistics, ratings, or boundaries.
- Cite source, date, definition, and methodology for factual metrics.
- Keep neighborhood character neutral and non-stigmatizing.
- Distinguish municipal boundaries, suburb boundaries, and internal precincts.
- Do not cover Greater Melbourne.
- Do not crowd the map with every layer at once.
- Maintain WCAG 2.2 AA target, keyboard navigation, screen-reader support, contrast, reduced motion, and touch-friendly controls.
