# Urbanica — Phased Program & Delivery Roadmap

## Guiding principle

Build a trustworthy, accurate neighborhood atlas before adding recommendation intelligence. The quality of the geography and underlying data is more important than decorative complexity.

## Phase 0 — Foundations and validation

**Goal:** Establish accurate scope, data contracts, and design foundations.

Deliverables:
- Confirm Inner Melbourne coverage polygon and suburb list.
- Identify authoritative suburb boundaries and local government boundaries.
- Define distinction between suburb, official precinct, locally recognized precinct, and editorial zone.
- Select mapping technology and validate polygon rendering, hover, selection, zoom, and mobile behavior.
- Establish design tokens for typography, color, spacing, surfaces, icons, and motion.
- Define data schema for rent, transport, lifestyle, amenities, landmarks, and sources.
- Establish data freshness and provenance conventions.
- Create accessibility acceptance criteria.

Exit criteria:
- Coverage and boundary provenance documented.
- One suburb can be rendered accurately with nested precinct support.
- Data fields and source metadata are agreed.
- Design tokens support light and dark themes.

## Phase 1 — Core atlas (MVP)

**Goal:** Deliver the primary map discovery experience.

Deliverables:
- Inner Melbourne map with real suburb polygons.
- Search for suburb and precinct.
- Editorial hybrid map styling.
- Left floating desktop preview.
- Mobile full-screen map with draggable bottom sheet.
- Hover preview, click-to-select, double-click zoom, visible zoom controls.
- Selection state and clear keyboard alternative.
- Internal precinct boundaries faded in preview and clearer on zoom.
- Large, prominent suburb title with generous whitespace.
- Six first-glance preview categories:
  1. Lifestyle
  2. Affordability and rent
  3. Neighborhood character
  4. Transport accessibility
  5. Famous for
  6. Everyday convenience
- Dedicated neighborhood page template.
- Light and dark themes.
- Search/list alternative to map interaction.

Exit criteria:
- Core map works on desktop and mobile.
- Preview answers first-glance newcomer questions without requiring a page navigation.
- No production placeholder values are presented as facts.
- Keyboard, touch, and screen-reader paths exist.

## Phase 2 — Evidence and practical decision support

**Goal:** Make preview grades and neighborhood pages useful and trustworthy.

Deliverables:
- Rent breakdown by dwelling type.
- Transparent affordability methodology.
- Train/tram/bus routes, stations, and useful connectivity context.
- Landmark and essential-service data.
- Travel-time examples with assumptions.
- Source/date/methodology display.
- Transport, landmarks, and affordability map modes.
- Neighborhood comparison (two or three areas).

Exit criteria:
- Every displayed metric has source and update metadata.
- Grade definitions are consistent across suburbs.
- Comparison uses like-for-like measures.

## Phase 3 — Personalized discovery

**Goal:** Help users discover areas that match their needs.

Deliverables:
- “Find my kind of neighborhood” preference flow.
- Budget and lifestyle filters.
- Matching/explanation logic with transparent criteria.
- Saved neighborhoods and shortlist.
- Shareable comparison and neighborhood URLs.

Exit criteria:
- Recommendations explain why an area matches.
- User preferences are optional and editable.
- Results do not imply certainty or replace personal research.

## Phase 4 — Continuous improvement

Potential work:
- Better mobile map ergonomics.
- More complete amenity and landmark coverage.
- Additional data refresh pipelines.
- User feedback on incorrect boundaries or outdated information.
- More nuanced accessibility and commute analysis.
- Additional languages and newcomer-friendly glossary.
- Performance optimization for complex polygon layers.

## Suggested implementation order

1. Geographic data model and accurate boundaries.
2. Map rendering and interaction behavior.
3. Preview panel and six-category content model.
4. Responsive layouts and theme system.
5. Dedicated neighborhood page.
6. Source metadata and verified data integration.
7. Additional map modes and comparison.
8. Personalized discovery.

## Explicit non-goals for MVP

- Covering all Greater Melbourne.
- Building a property listing marketplace.
- Claiming official status for editorial precincts.
- Presenting unsupported rent, safety, class, or demographic grades.
- Showing every map layer at once.
- Implementing personalization before the core data is reliable.
