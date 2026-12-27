# Urbanica — Compact Context and Decision History

This file captures the latest accepted product decisions so future collaborators can continue without reconstructing the design discussion.

## Origin
Urbanica began as an Apple-inspired Melbourne neighborhood map: minimal, premium, accessible, with silver boundaries, selectable areas, a preview, and light/dark themes.

## Product direction
The concept evolved into an interactive Inner Melbourne neighborhood atlas and practical neighborhood-intelligence experience for immigrants, newcomers, travelers, and people considering where to live.

## User's north-star question
“What are the most important things I need to know about this area as an immigrant on first glance?”

The preview is a quick decision-support surface, not a miniature dedicated page.

## Final accepted decisions
- Responsive web application: desktop and mobile.
- Geographic scope: Inner Melbourne, including surrounding inner suburbs; exclude Greater Melbourne.
- Visual direction: combination of Editorial Atlas (A) and Neighborhood Explorer (B).
- Map style: hybrid — editorial at overview scale, progressively more detailed on zoom.
- Preview: left floating panel on desktop; full-screen map with draggable bottom sheet on mobile.
- Area name: larger and more prominent, with generous whitespace.
- Internal precincts: faded in preview and clearer on zoom.
- Primary selected boundary: cobalt-blue outline and restrained translucent fill.
- Internal boundaries: thin, faded silver.
- Light and dark themes.
- Each area has a dedicated page.

## Preview content (priority order)
1. Lifestyle.
2. Affordability grade and indicative rent.
3. Neutral neighborhood character.
4. Transport accessibility (train, tram, bus).
5. What the area is famous for.
6. Everyday convenience.

## Dedicated page
Deeper information includes housing and rent breakdown, transport routes and travel assumptions, landmarks, amenities, local life, area profile, internal precincts, data sources, and methodology.

## Interaction model
- Hover: subtle preview, no committed selection.
- Click: lock selection and open/update preview.
- Double-click: zoom into the selected area.
- Visible zoom controls and keyboard alternatives are also required.
- Precinct focus preserves parent-suburb context.
- Mobile tap replaces hover and opens the bottom sheet.
- Search/list navigation is an accessible alternative to map-only use.

## Geography
Use a hierarchy of Inner Melbourne product extent → suburb/primary area → internal precinct. Candidate initial areas include Melbourne CBD, Carlton, Carlton North, Parkville, Fitzroy, Fitzroy North, Collingwood, Abbotsford, Richmond, East Melbourne, North Melbourne, West Melbourne, Kensington, Docklands, Southbank, South Yarra, and Prahran. Validate final coverage and boundaries with authoritative sources.

## Visual concepts
Previously generated mockups were discussed and iterated, including early map explorer screens, a responsive area preview, editorial neighborhood explorer, light/dark/mobile variants, and nested precinct boundaries with a more prominent title. They are inspiration for composition and hierarchy only; they are not production UI, verified cartography, or sources for rent/statistical values. The actual image files remain in the conversation handoff ZIP and should be added to repository assets when available in a binary upload workflow.

## Guardrails
- Accuracy and trustworthiness over decoration.
- No Greater Melbourne scope creep.
- Do not invent rent, population, transport, or affordability facts.
- Show source, date, definition, and methodology for metrics.
- Avoid stigmatizing class labels and demographic stereotypes.
- Distinguish official, locally recognized, and editorial precinct boundaries.
- Meet WCAG 2.2 AA target with keyboard, screen-reader, contrast, reduced-motion, and touch support.
