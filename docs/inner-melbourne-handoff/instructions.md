# Urbanica — Design and Implementation Instructions

## North-star question
Every preview must answer: **“What are the most important things I need to know about this area as an immigrant on first glance?”** If a detail does not help answer that quickly, consider moving it to the dedicated page.

## Do
- Prioritize accurate geography over visual decoration.
- Make the selected area name the strongest text element.
- Keep the map visually dominant and the desktop preview on the left.
- Use a mobile bottom sheet, not a squeezed desktop sidebar.
- Keep the six preview categories in a consistent order.
- Use concise newcomer-friendly language.
- Distinguish product extent, municipal boundary, suburb, and precinct.
- Store and display precinct provenance.
- Keep internal boundaries faint in preview and clearer on zoom.
- Keep hover, selection, keyboard focus, and zoom states distinct.
- Preserve selection when switching map modes.
- Provide visible zoom controls and accessible keyboard alternatives.
- Make all essential interactions work on touch and keyboard.
- Design light and dark themes intentionally.
- Explain affordability/accessibility grades and show sources/dates.
- Label all prototype-only values as illustrative.
- Provide a searchable/list alternative to map exploration.

## Don't
- Do not expand coverage to Greater Melbourne.
- Do not imply editorial precincts are official.
- Do not crowd the map with all possible labels and layers.
- Do not shrink the suburb title to fit secondary metrics.
- Do not use color alone to communicate meaning.
- Do not rely on hover or double-click as the only interaction path.
- Do not present invented rent, population, or quality figures as facts.
- Do not equate route count with transport quality.
- Do not use judgmental “high class/lower class” labels; use neutral, sourced descriptions.
- Do not stereotype residents or infer suitability from demographics.
- Do not use simplistic safe/unsafe labels.
- Do not obscure selected geometry with panels or controls.
- Do not add gratuitous gradients, glass effects, glow, or excessive badges.

## Interaction QA
- [ ] Hover previews without locking selection.
- [ ] Click locks selection and updates the left preview.
- [ ] Double-click zooms; visible zoom controls also work.
- [ ] Internal precinct boundaries appear faded at preview scale.
- [ ] Internal boundaries and labels clarify on zoom.
- [ ] Precinct focus preserves parent-suburb context.
- [ ] Escape/clear selection behavior is defined.
- [ ] Touch tap selects and opens the mobile bottom sheet.
- [ ] Keyboard users can search, navigate, select, and clear.
- [ ] Screen readers receive meaningful area names and hierarchy.
- [ ] Search/list navigation works without map interaction.

## Content QA
- [ ] Lifestyle uses descriptive, multi-dimensional tags.
- [ ] Rent includes currency, period, dwelling type, statistic, source, and date.
- [ ] Affordability has a documented baseline and calculation.
- [ ] Neighborhood character is neutral and sourced.
- [ ] Transport accessibility reflects usefulness, not just route presence.
- [ ] “Famous for” reflects genuinely defining local features.
- [ ] Everyday convenience summarizes practical services.
- [ ] Dedicated pages include sources, definitions, dates, and caveats.

## Visual QA
- [ ] Area title has clear prominence and whitespace.
- [ ] Map remains the hero.
- [ ] Primary suburb and internal precinct boundary hierarchy is obvious.
- [ ] Parent labels remain stronger than precinct labels.
- [ ] Light and dark themes maintain readable contrast and hierarchy.
- [ ] Selected area is distinguishable without color alone.
- [ ] Mobile sheet does not hide essential map controls.
- [ ] Motion is subtle and respects reduced-motion settings.
- [ ] Layout remains usable at narrow widths and high zoom.
