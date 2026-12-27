# Urbanica — Design & Implementation Instructions

## North-star question

Every preview must answer:

**“What are the most important things I need to know about this area as an immigrant on first glance?”**

Use this question to evaluate every UI decision. If an element does not help answer it, consider moving it to the dedicated page.

## Design decisions already accepted

- Product: Urbanica.
- Geographic scope: Inner Melbourne and surrounding inner suburbs; exclude Greater Melbourne.
- Platform: responsive web application (desktop + mobile).
- Visual direction: combination of Editorial Atlas (A) and Neighborhood Explorer (B).
- Map style: hybrid — editorial at overview scale, more detailed as users zoom.
- Preview position: left floating panel on desktop.
- Mobile: full-screen map with bottom-sheet preview.
- Internal precincts: faded in preview and clearer on zoom.
- Area name: larger, more prominent, generous whitespace.
- Primary area boundary: blue outline and restrained translucent fill.
- Internal boundaries: thin, faded silver lines, optionally dashed.
- Dedicated page: every area has a deeper profile.
- Themes: light and dark.
- Interactions: hover preview, click locks selection, double-click zooms; touch and keyboard equivalents required.

## Do

- Prioritize real geographic accuracy.
- Make the selected area name the strongest text element in the preview.
- Keep the map visually dominant.
- Use the six first-glance categories in consistent order.
- Use concise, understandable language for newcomers.
- Distinguish suburb boundaries from precinct boundaries and municipal boundaries.
- Mark precincts as official, locally recognized, or editorially defined.
- Keep internal boundaries faint at overview scale and clearer at closer zoom.
- Keep hover, selection, focus, and zoom states visually distinct.
- Preserve the current selection when changing map modes.
- Provide visible controls as alternatives to double-click.
- Make all map interactions work with touch and keyboard.
- Design light and dark modes intentionally.
- Show rent property type, currency, period, statistic type, source, and date.
- Explain affordability and accessibility grading methods.
- Provide source and freshness metadata for factual content.
- Use a list/search alternative for people who cannot use the map.
- Use real content in production and explicitly labeled placeholders in mockups.
- Keep the dedicated page focused on depth, evidence, and useful details.

## Don't

- Do not expand the product to Greater Melbourne.
- Do not invent arbitrary precincts and imply they are official.
- Do not make the preview a compressed copy of the full page.
- Do not shrink the suburb name to make room for secondary metrics.
- Do not crowd the map with all possible labels and layers.
- Do not use color alone to encode meaning.
- Do not use excessive badges, rating dots, gradients, glass effects, or decorative glow.
- Do not use pure-black dark mode as a simple inversion of light mode.
- Do not present invented rent prices, population values, or grades as real.
- Do not equate transport route count with transport quality.
- Do not label whole neighborhoods simply “safe” or “unsafe.”
- Do not use “high class” or “lower class” as a judgment. Use neutral, evidence-based descriptions such as “upmarket,” “mixed,” “established,” or “budget-conscious,” with methodology.
- Do not imply that demographic composition determines whether an area is suitable for someone.
- Do not require hover for essential information.
- Do not rely on double-click as the only way to zoom.
- Do not let side panels obscure the selected boundary or core map context.

## Interaction acceptance checklist

- [ ] Hover on a suburb previews without locking selection.
- [ ] Click locks selection and updates the left preview.
- [ ] Double-click zooms into the selected area.
- [ ] Zoom controls provide a non-double-click alternative.
- [ ] Internal precinct boundaries are faintly visible when appropriate.
- [ ] Internal precinct boundaries become clearer on zoom.
- [ ] Hover/focus on a precinct emphasizes it without losing parent context.
- [ ] Clicking a precinct preserves its parent suburb relationship.
- [ ] Escape and clear-selection behavior are defined.
- [ ] Touch selection opens a mobile bottom sheet.
- [ ] Keyboard users can search, navigate, select, and clear areas.
- [ ] Screen readers receive meaningful area names and hierarchy.
- [ ] Search/list navigation provides a map alternative.

## Content acceptance checklist

- [ ] Lifestyle is descriptive and multi-dimensional.
- [ ] Affordability grade has a defined baseline and methodology.
- [ ] Rent includes property type and reference period.
- [ ] Neighborhood character is neutral and sourced.
- [ ] Transport accessibility reflects usefulness, not just route presence.
- [ ] “Famous for” includes genuinely defining local features.
- [ ] Everyday convenience summarizes practical services.
- [ ] Dedicated page includes sources, dates, and caveats.
- [ ] All sample data in prototypes is clearly marked illustrative.

## Visual QA checklist

- [ ] Area title has clear prominence and whitespace.
- [ ] Map remains the visual hero.
- [ ] Primary and secondary boundary hierarchy is obvious.
- [ ] Internal labels never compete with parent area name.
- [ ] Light and dark modes maintain comparable hierarchy and contrast.
- [ ] Selected area remains distinguishable without relying on color alone.
- [ ] Mobile bottom sheet does not obscure essential map controls.
- [ ] Motion is subtle and respects reduced-motion settings.
- [ ] UI remains readable at narrow widths and high zoom.
