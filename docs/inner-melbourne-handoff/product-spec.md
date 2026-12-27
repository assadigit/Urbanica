# Urbanica — Product, UI/UX and Visual Specification

**Product:** Urbanica  
**Scope:** Inner Melbourne, including surrounding inner suburbs; exclude Greater Melbourne  
**Platforms:** Responsive web app (desktop + mobile)  
**Audience:** Immigrants, newcomers, travelers, and people considering where to live  
**Direction:** Apple-inspired editorial atlas + practical neighborhood intelligence

## 1. Product promise

Urbanica helps people unfamiliar with Melbourne understand the character, affordability, connectivity, and everyday practicality of its inner neighborhoods. The map is the primary exploration surface; useful first-glance understanding is the product purpose.

The preview must answer:

> What are the most important things I need to know about this area as an immigrant on first glance?

The preview is a decision-support summary, not a compressed version of the dedicated area page.

## 2. Geographic model

The product extent is Inner Melbourne and surrounding inner suburbs, not the whole metropolitan area and not merely the City of Melbourne municipal boundary.

Use a three-level hierarchy:
1. Inner Melbourne — product coverage extent.
2. Suburb / primary area — the main selectable unit and dedicated page.
3. Internal precinct / district — meaningful subdivisions within a suburb.

Potential initial coverage includes Melbourne CBD, Carlton, Carlton North, Parkville, Fitzroy, Fitzroy North, Collingwood, Abbotsford, Richmond, East Melbourne, North Melbourne, West Melbourne, Kensington, Docklands, Southbank, South Yarra, and Prahran. Validate the final polygon and list against authoritative geographic sources.

Distinguish official administrative boundaries from locally recognized and editorial precincts. Store a provenance/type for each boundary; never imply an editorial zone is official. Do not invent subdivisions just to decorate the map.

## 3. Experience architecture

### A. Discovery map
The landing experience. Users explore geography, search, switch map modes, and select suburbs or precincts.

### B. First-glance preview
Appears on hover/tap preview and remains open after selection. On desktop it is a floating panel on the **left**. On mobile it becomes a draggable bottom sheet.

### C. Dedicated area page
A shareable page for deeper detail, evidence, transport, landmarks, amenities, housing, local character, and methodology.

## 4. Preview information architecture

Keep the preview scannable in roughly 5–10 seconds. Order content by newcomer decision value:

1. **Lifestyle:** e.g. vibrant, quiet/peaceful, family-oriented, student-friendly, urban/walkable, cultural, green, nightlife-oriented. Allow multiple descriptors.
2. **Affordability:** relative grade plus indicative rent. Always specify currency, weekly/monthly basis, dwelling type, statistic (median/mean/range), period, source, and update date.
3. **Neighborhood character:** neutral, evidence-based descriptors such as upmarket, established, mixed-use, student-oriented, or budget-conscious. Avoid stigmatizing “high class/lower class” judgments.
4. **Transport accessibility:** available modes (train, tram, bus), useful connectivity, and sourced travel context. Route presence alone is not a quality score.
5. **Famous for:** defining local themes such as cafés/restaurants, shopping, universities, business/industry, culture, heritage, parks, entertainment.
6. **Everyday convenience:** concise indicators for groceries, healthcare, schools/childcare, parks, and essential services.

The **area name must be large and prominent**, with generous whitespace and a concise one-sentence description. It should be the strongest textual element in the preview. Avoid overloading the preview with individual POIs or secondary statistics.

## 5. Dedicated area page

Suggested sections:
- Overview, location, boundary, and character.
- Living and housing: rent by dwelling type, housing context, affordability method.
- Getting around: train/tram/bus routes, stops, stations, and travel-time assumptions.
- Landmarks and destinations: parks, institutions, retail, culture, dining.
- Everyday essentials: healthcare, groceries, schools, childcare, recreation.
- Local life: dining, shopping, nightlife, heritage, community character.
- Area profile: sourced contextual indicators with neutral language.
- Internal precincts: map and concise descriptions.
- Data and methodology: sources, dates, definitions, limitations.

## 6. Map visual direction — hybrid

At overview scale, the map should feel like a calm editorial atlas. As users zoom, reveal more detailed streets, transport, landmarks, and precinct boundaries.

- Primary suburb boundaries: silver-gray, restrained and precise.
- Selected suburb: cobalt-blue outline with a subtle translucent blue fill.
- Internal precinct boundaries: thinner and faded silver in preview; clearer at closer zoom.
- Internal labels: smaller and quieter than the parent suburb label.
- Parks and water: muted botanical green and pale blue.
- Keep the map visually dominant; avoid showing every data layer at once.

Selection should feel premium and focused, not neon or 3D. A short, subtle transition is enough.

## 7. Interaction model

- Hover suburb: subtle preview/highlight, without committing selection.
- Click suburb: lock selection and open/update the left preview.
- Double-click selected suburb: zoom into it.
- Always provide visible zoom controls and keyboard alternatives; double-click must not be the only zoom mechanism.
- Hover/focus internal precinct: strengthen its boundary and label while preserving parent context.
- Click internal precinct: focus it while retaining parent-suburb context.
- Mobile tap: select area and open bottom sheet; no hover dependency.
- Escape/clear selection: dismiss or reset transient focus/selection as appropriate.
- Search/list navigation: accessible alternative to map-only exploration.

## 8. Responsive behavior

**Desktop:** dominant map with floating left preview; controls should not obscure selected geometry. Hover is available.

**Mobile:** full-screen map with draggable bottom-sheet preview, compact and expanded states, touch-friendly controls, and preserved map context. Search and map modes must remain reachable.

**Tablet:** adapt panel width and collapse secondary controls; avoid cramped multi-column layouts.

## 9. Visual language

- Apple-inspired minimal, modern, premium, and calm.
- Use SF Pro/system Apple typography where available, with system fallbacks; do not assume SF Pro is licensed for bundling on every platform.
- Strong editorial hierarchy: large area title, concise description, quiet metadata.
- Warm/neutral white canvas, graphite text, silver boundaries, restrained blue selection.
- Dark mode: deep graphite rather than pure black; re-tune map boundaries, labels, parks, water, and selection for contrast rather than mechanically inverting colors.
- Restrained shadows, subtle surfaces, moderate corner radii, simple consistent line icons.
- Avoid excessive pills, badges, gradients, glass effects, decorative glows, and ornamental map detail.

## 10. Accessibility

Target WCAG 2.2 AA:
- Sufficient text and non-text contrast in both themes.
- Never rely on color alone for selected/affordability/accessibility states.
- Keyboard navigation, visible focus, semantic controls, and meaningful map-region labels.
- Search/list alternative to spatial navigation.
- Hover content also available on focus and touch.
- Reduced-motion support.
- Touch targets aim for at least 44×44 CSS px.
- Screen-reader descriptions should preserve suburb/precinct hierarchy.

## 11. Data trust and content rules

Every factual metric needs source, reference period, last-updated date, definition, geographic level, and caveats.

- Rent: currency, period, dwelling type, statistic, source, date.
- Affordability: documented baseline and repeatable calculation.
- Transport: distinguish proximity, frequency, coverage, and journey usefulness.
- Neighborhood character: neutral, evidence-based, non-stigmatizing.
- Precincts: explicit official / locally recognized / editorial provenance.
- Do not invent production figures or use prototype placeholders as facts.
- Avoid simplistic safe/unsafe claims or demographic stereotypes.

## 12. Later opportunities

After the core atlas is reliable: transport/landmarks/affordability map modes, two-to-three-area comparison, saved shortlists, shareable profiles, and an optional “find my kind of neighborhood” preference flow. These are not MVP blockers.
