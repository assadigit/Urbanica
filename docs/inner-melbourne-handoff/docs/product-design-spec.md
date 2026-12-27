# Urbanica — Product, UX & Visual Design Specification

**Status:** Product direction / design handoff  
**Product:** Urbanica  
**Scope:** Inner Melbourne, Australia (not Greater Melbourne)  
**Primary audience:** Immigrants, newcomers, visitors, and people considering where to live  
**Platforms:** Responsive web application — desktop and mobile  
**Visual direction:** Editorial atlas + practical neighborhood intelligence  
**Last consolidated:** 2026-12-27

---

## 1. Product vision

Urbanica is an interactive neighborhood atlas that helps people understand the character and livability of Inner Melbourne. It should make unfamiliar geography approachable and help newcomers answer practical first-glance questions about an area.

The map is the primary exploration interface; helping someone understand whether an area might suit their lifestyle, budget, and daily needs is the product's purpose.

**Product promise:** Explore Inner Melbourne visually, understand each neighborhood quickly, and open a deeper profile when you want evidence and detail.

Urbanica is not simply a map directory, real-estate listing portal, or generic travel guide. It combines editorial cartography with useful, transparent neighborhood information.

## 2. Audience and core user need

Primary user: someone unfamiliar with Melbourne who needs a quick, understandable picture of an area.

The first-glance question is:

> What are the most important things I need to know about this area as an immigrant?

The preview must answer the essentials without requiring the user to open several sections. The dedicated neighborhood page provides the evidence, detail, and context behind those quick answers.

Secondary audiences include visitors, students, people relocating within Melbourne, and locals exploring unfamiliar inner suburbs.

## 3. Geographic scope and hierarchy

### Scope

Use **Inner Melbourne**, including surrounding inner suburbs, and explicitly exclude Greater Melbourne as a whole. This is a product-defined geographic scope, not synonymous with the strict City of Melbourne municipal boundary.

Initial candidate coverage:
- Melbourne CBD
- Carlton and Carlton North
- Parkville
- Fitzroy and Fitzroy North
- Collingwood
- Abbotsford
- Richmond
- East Melbourne
- North Melbourne and West Melbourne
- Kensington
- Docklands
- Southbank
- South Yarra
- Prahran
- Other immediately adjacent inner neighborhoods where supported by consistent boundary and data sources

The final coverage polygon and suburb list must be validated against authoritative geographic data before implementation.

### Three-level geographic model

1. **Inner Melbourne** — overall product extent.
2. **Suburb / primary area** — the principal selectable unit with its own preview and dedicated page.
3. **Internal precinct / district** — optional meaningful subdivisions within a suburb.

Internal precincts may be official, locally recognized, or editorially defined. Every precinct must carry a provenance/type attribute so the UI never implies that an editorial zone is an official administrative boundary. Do not invent arbitrary subdivisions merely to fill the map.

### Boundary visual hierarchy

- Primary selected suburb: clear cobalt-blue outline and restrained translucent blue fill.
- Unselected suburb boundaries: quiet silver/gray strokes.
- Internal precinct boundaries: thinner, faded silver lines; optionally dashed where appropriate.
- Internal precinct labels: smaller, lower-contrast labels than the parent suburb.
- On zoom: internal boundaries and labels become clearer.
- In preview: internal boundaries remain faintly visible where they exist.
- Neighboring suburb labels remain legible but secondary.

## 4. Core product architecture

The experience has three layers:

### Layer 1 — Discovery map
The landing experience. Users explore suburbs and precincts spatially, search, switch map modes, and select an area.

### Layer 2 — First-glance preview
A compact but information-rich panel that appears on hover/tap preview and remains open after selection. It answers the essential newcomer questions. The preview is not a miniature dedicated page.

### Layer 3 — Dedicated neighborhood page
A deeper editorial profile with detailed rental data, transport routes, landmarks, amenities, local character, methodology, sources, and update dates.

## 5. Preview information architecture

The preview should be scannable in approximately 5–10 seconds. Use six content groups, ordered by decision usefulness:

### 5.1 Lifestyle — “What kind of place is this?”
Use descriptive tags such as:
- Vibrant
- Quiet / peaceful
- Family-oriented
- Student-friendly
- Urban / walkable
- Cultural
- Nightlife-oriented
- Residential
- Green / park-oriented

Allow multiple tags. Avoid turning nuanced lifestyle into a single unsupported numerical score.

### 5.2 Affordability — “Can I afford to live here?”
Show:
- A consistent relative affordability grade (e.g. Affordable, Moderate, Expensive, Premium)
- Indicative rent range or median/average, clearly tied to property type and period
- A concise comparison baseline (e.g. relative to Inner Melbourne)
- Data freshness/source affordance

Where possible, show studio/1-bedroom/2-bedroom or house/unit distinctions on the dedicated page. Do not show a naked rent figure without period, currency, dwelling type, and date.

### 5.3 Neighborhood character — “What is the area's social/residential character?”
Use neutral, descriptive classifications such as:
- Upmarket
- Established
- Mixed
- Budget-conscious
- Student-oriented
- Commercial / mixed-use

This must not become a ranking of human worth or neighborhood quality. Explain the evidence and methodology on the dedicated page. Do not infer individual residents' class, identity, or background.

### 5.4 Accessibility / transport — “Can I get around easily?”
Preview:
- Transport modes available: train, tram, bus
- Overall accessibility descriptor/grade
- CBD connectivity or indicative travel time when sourced and contextualized

Dedicated page:
- Stations/stops and routes
- Service/operator links where appropriate
- Travel-time examples, with mode and time assumptions
- Accessible transport information when reliable

Avoid equating the mere presence of a route with excellent access. Consider frequency, proximity, service coverage, and useful destinations.

### 5.5 Famous for — “What makes this area distinctive?”
Use a small number of defining themes:
- Cafés and restaurants
- Shopping / retail
- Universities and education
- Business / industry
- Culture and arts
- Heritage
- Parks and recreation
- Entertainment / nightlife

The dedicated page expands into actual landmarks, institutions, destinations, and locally relevant places.

### 5.6 Everyday convenience — “Will daily life be practical here?”
Summarize access to:
- Supermarkets
- Healthcare
- Schools / childcare
- Parks and recreation
- Shopping and essential services

Do not overload the preview with a long list of individual POIs. Use concise indicators and let the dedicated page explain the nearby options.

### Preview content priority

The most important first-glance answers are:
1. Lifestyle
2. Affordability / rent
3. Neighborhood character
4. Transport accessibility
5. What the area is known for
6. Everyday convenience

The area name must be highly prominent: large editorial typography, generous whitespace, clear parent-region context, and a concise one-sentence description. The area name should be the strongest textual element in the preview.

A small contextual image may be used where it adds genuine local identity, but the map and area name remain primary.

## 6. Dedicated neighborhood page

The dedicated page should explain the preview rather than repeat it. Suggested sections:

1. Overview — summary, location, boundaries, character.
2. Living and housing — rental breakdown by dwelling type, housing stock, affordability methodology.
3. Getting around — train/tram/bus routes, stations, indicative journeys and assumptions.
4. Landmarks and destinations — key attractions, institutions, parks, shopping and cultural places.
5. Everyday essentials — healthcare, groceries, schools, childcare, recreation.
6. Local life — dining, retail, nightlife, community, quietness/activity patterns.
7. Area profile — relevant demographic/socioeconomic context with careful sourcing and neutral language.
8. Internal precincts — map and descriptions for meaningful subdivisions.
9. Data and methodology — source, date, definitions, limitations, update frequency.

Dedicated pages should have their own URL and be shareable/bookmarkable.

## 7. Map experience and interaction model

### Map visual style: Hybrid
The default map should be editorial and calm at the initial overview scale, then reveal more detailed streets, transit, landmarks, and contextual labels as users zoom in.

- At city overview: suburb boundaries, labels, parks, waterways, major roads, and selected landmark cues.
- At suburb focus: street network and internal precinct boundaries become more legible.
- At close zoom: detailed streets, transport stops, and individual POIs can appear without overwhelming the base map.

### Desktop layout
- Left: floating neighborhood preview panel.
- Center/right: dominant interactive map.
- Optional supporting information or map controls should be collapsible and must not compete with the map.
- Area name is oversized with generous whitespace.
- Keep the map visually dominant; avoid three permanently competing columns.

### Mobile layout
- Full-screen map as the base.
- Preview opens as a draggable bottom sheet.
- Bottom sheet has compact and expanded states.
- Preserve map context when the sheet is expanded.
- Touch selection replaces hover.
- Primary actions and controls must remain reachable and not obscure key map content.

### Interactions
- Hover over suburb: subtle preview/highlight, without committing selection.
- Click suburb: lock selection and open/update preview.
- Double-click selected suburb: zoom into it.
- Click internal precinct: focus that precinct while retaining parent-suburb context.
- Hover internal precinct: slightly strengthen its faint boundary and show its label.
- Zoom in: reveal internal precinct boundaries more clearly.
- Escape: clear transient hover/selection where appropriate.
- Keyboard: users must be able to navigate/select areas without a pointer.
- Mobile tap: select area and open bottom sheet; no hover dependency.

Do not rely on double-click as the only zoom mechanism; provide visible zoom controls and accessible keyboard alternatives.

### Map modes (phased)
Potential modes:
- Neighborhood mode — default; boundaries and labels.
- Transport mode — routes, stations, stops.
- Landmarks mode — important places and POIs.
- Affordability mode — carefully normalized affordability visualization with legend and date.

Keep modes mutually understandable and avoid displaying every data layer at once. Preserve current selection when switching modes.

## 8. Visual design system

### Overall direction
Combine:
- **Editorial Atlas:** premium, spacious cartography and strong typography.
- **Neighborhood Explorer:** practical, structured first-glance information.

The map is the hero. The interface should feel premium and calm, not like a dense GIS dashboard.

### Typography
- Use Apple's SF Pro family where licensing/platform availability permits; use appropriate system fallbacks elsewhere.
- SF Pro Display (or system display equivalent) for large area names/headlines.
- SF Pro Text (or system text equivalent) for UI, descriptions, labels, and metadata.
- Oversized suburb title with strong hierarchy and generous whitespace.
- Avoid excessive weights, all-caps labels, or too many type sizes.

### Color and materials
Light mode:
- Warm/neutral white canvas.
- Graphite primary text.
- Silver-gray boundary lines.
- Restrained cobalt/blue for selection and primary actions.
- Muted botanical green for parks.
- Pale blue for water.
- Low-saturation supporting map colors.

Dark mode:
- Deep graphite/charcoal map canvas, not pure black everywhere.
- Muted gray boundaries and subdued labels.
- Controlled blue selection glow/fill.
- Parks/water colors adapted for contrast.
- Preserve the same hierarchy and information architecture; do not simply invert light-mode colors.

### Surface and component style
- Restrained floating panels and cards.
- Subtle shadows or translucent surfaces only where they improve separation.
- Moderate corner radii; avoid excessive pill-shaped containers.
- Simple line icons with consistent stroke weight.
- Color should encode meaning, not decoration.
- Avoid excessive badges, rating dots, gradients, glass effects, and ornamental map detail.

### Area selection
- Strong but refined outline.
- Subtle translucent fill.
- Smooth, short transition.
- Neighboring labels may fade slightly to focus attention but must remain understandable.
- No dramatic neon glow or heavy 3D extrusion.

## 9. Responsive behavior

Desktop:
- Left floating preview panel.
- Map occupies most of the viewport.
- Search, mode controls, theme toggle, and zoom controls are reachable without covering the selected geometry.
- Hover preview is available.

Tablet:
- Adapt panel width and map controls.
- Avoid three-column layouts at constrained widths.
- Allow panel collapse.

Mobile:
- Map-first full-screen layout.
- Bottom-sheet preview.
- Touch-friendly targets (aim for at least 44×44 CSS px).
- Sticky/clear primary CTA to the dedicated page.
- Search and map modes accessible without hiding the map.
- Support reduced motion and screen-reader-friendly alternatives.

## 10. Accessibility and inclusive design

- Meet WCAG 2.2 AA as the target.
- Maintain sufficient text and non-text contrast in both themes.
- Do not use color alone to communicate selected, affordable, or accessible states; pair color with text, icons, line patterns, or labels.
- Provide keyboard navigation and visible focus indicators.
- Provide a searchable/list-based alternative to map exploration.
- Use semantic headings, landmarks, labels, and buttons.
- Provide accessible names for map regions and controls.
- Respect reduced-motion preferences.
- Ensure hover-only content is also available on focus/tap.
- Make screen-reader output describe parent suburb and internal precinct relationships.
- Do not use tiny map labels as the only way to identify areas.

## 11. Data trust, provenance, and methodology

Every factual metric should have:
- Source/provider
- Reference period or observation date
- Last updated date
- Definition/methodology
- Geographic level
- Any caveats or sample-size limitations

Specific rules:
- Rent: include currency, weekly/monthly basis, dwelling type, statistic type (median/mean/range), period, source.
- Transport: distinguish route availability from service quality; include distance/frequency/travel-time assumptions where possible.
- Affordability: define baseline and calculation; do not use arbitrary color grades.
- Neighborhood character: explain the basis; avoid stereotypes and unsupported class labels.
- Safety (if ever added): use official, contextualized statistics and avoid simplistic safe/unsafe claims.
- Population/demographics: source and date clearly; do not imply that demographic composition predicts suitability for an individual.
- Precinct boundaries: label official vs locally recognized vs editorial.

Never populate production UI with invented example statistics. Use clearly marked placeholders in design prototypes.

## 12. Search, comparison, and discovery extensions

Potential later features:
- Search suburb/precinct by name.
- Compare two or three neighborhoods.
- Save/bookmark areas and create a shortlist.
- “Find my kind of neighborhood” preference flow using lifestyle and budget preferences.
- Shareable neighborhood links.
- Filters for lifestyle, affordability, transport, landmarks, and amenities.

These are valuable, but should not delay the core atlas and reliable first-glance profiles.

## 13. Content and voice

- Clear, welcoming, practical, and neutral.
- Write for people unfamiliar with Melbourne.
- Explain local terms and transport modes where useful.
- Avoid promotional language and sweeping claims.
- Prefer concise descriptions over marketing copy.
- Describe an area without ranking the people who live there.
