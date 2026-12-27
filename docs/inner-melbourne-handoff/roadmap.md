# Urbanica — Phased Delivery Roadmap

## Principle
Build a geographically accurate, trustworthy neighborhood atlas before adding recommendation intelligence. Data quality and usable map interactions matter more than decorative complexity.

## Phase 0 — Foundations
**Goal:** validate scope, geography, data contracts, and design foundations.

Deliver:
- Confirm Inner Melbourne coverage polygon and suburb list.
- Identify authoritative suburb boundaries and municipal boundaries.
- Define official, locally recognized, and editorial precinct types.
- Validate mapping technology for polygon rendering, hover, selection, zoom, and mobile.
- Define design tokens for typography, color, spacing, surfaces, icons, and motion.
- Define schemas and provenance for rent, transport, lifestyle, amenities, and landmarks.
- Establish WCAG 2.2 AA acceptance criteria.

Exit: coverage and boundary provenance documented; a suburb with nested precincts renders correctly; data contracts and design tokens agreed.

## Phase 1 — Core atlas MVP
**Goal:** deliver the primary discovery experience.

Deliver:
- Inner Melbourne map with real suburb polygons.
- Search for suburb and precinct.
- Hybrid editorial map styling.
- Desktop left floating preview; mobile full-screen map with draggable bottom sheet.
- Hover preview, click-to-lock selection, double-click zoom, visible zoom controls.
- Faded internal precinct boundaries in preview, clearer on zoom.
- Large area title and generous whitespace.
- Six first-glance categories: lifestyle, affordability/rent, neighborhood character, transport accessibility, famous for, everyday convenience.
- Dedicated neighborhood page template.
- Light/dark themes and responsive behavior.
- Keyboard and list/search alternatives.

Exit: core flow works on desktop and mobile; preview answers newcomer questions quickly; no invented production data; keyboard, touch, and screen-reader paths exist.

## Phase 2 — Evidence and practical decision support
**Goal:** make profiles and grades reliable.

Deliver:
- Rent breakdown by dwelling type.
- Transparent affordability methodology.
- Train/tram/bus routes, stops, and useful connectivity context.
- Landmark and essential-service data.
- Travel-time examples with assumptions.
- Source/date/methodology display.
- Transport, landmarks, and affordability map modes.
- Neighborhood comparison for two or three areas.

Exit: every metric has source/update metadata; grades are consistently defined; comparisons are like-for-like.

## Phase 3 — Personalized discovery
**Goal:** help users shortlist areas that fit their needs.

Deliver:
- Optional preference flow for budget and lifestyle.
- Transparent match explanations.
- Saved neighborhoods and shortlists.
- Shareable profile and comparison URLs.

Exit: recommendations explain their criteria, preferences are editable, and results do not imply certainty.

## Phase 4 — Continuous improvement
Potential work: better mobile ergonomics, richer amenities, automated data refresh, user feedback on incorrect/outdated information, nuanced accessibility and commute analysis, multilingual newcomer glossary, and performance optimization.

## Recommended implementation order
1. Geographic data model and accurate boundaries.
2. Map rendering and interaction behavior.
3. Preview panel and six-category content model.
4. Responsive layouts and theme system.
5. Dedicated area page.
6. Verified data integration and source metadata.
7. Additional map modes and comparison.
8. Personalized discovery.

## MVP non-goals
- Greater Melbourne coverage.
- Property-listing marketplace.
- Unverified editorial precincts presented as official.
- Unsupported rent, safety, class, or demographic grades.
- All map layers shown simultaneously.
- Personalization before reliable data exists.
