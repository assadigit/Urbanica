# Agent C — Interface: overlay layer control, credits and colour variables

**Role:** interface engineer. **Owns:** `src/design/**`, `src/features/**`, `src/i18n/**`, `src/app/**`, `docs/progress/C-UI-SHELL.md`.

## Read first

`spec-map-detail.md`, `orchestrator/CONTRACTS-DETAIL.md` (sections 4, 5, 7), `orchestrator/AGENT-RULES.md`, `docs/UI-UX-LAWS.md`, `docs/ICON-SYSTEM-SPEC.md`, `src/features/Credits.tsx`, the legend code in `src/features/`, `src/i18n/en.ts`, `src/design/tokens.css`.

## Mission

Make the interface tell the truth about the much busier map: the legend becomes an interactive layer control — every overlay group is a tick-untick row with its icon — plus credits that name both data sources, colour variables for the new map colours, and panels that stay readable over streets, lines and pins.

## Parallel-safe work

You do not need the real data. Use the fixture area for visual checks once Agent B's layers are on the integration branch; before that, work from the contract's colours and ids. Do not edit map code, data or tests under `tests/`. The rows write the overlay flags in the Zustand store (`src/core/store.ts` is orchestrator-owned and carries the `overlays` keys from contract section 9, committed in Session 0; if a key is missing, file a `REQUEST:` and use a local store meanwhile).

## Required work

1. **Overlay layer control.** One tick-untick row per overlay group (contract section 9), each with its 20×20 inline-SVG icon in the icon system's style and the group's swatches in the contract colours: "Streets & roads", "Public transport" (containing the bus sub-toggle), "Affordable shopping" (market, fruit and vegetable shop, discount chain, supermarket with brand logo, op shop), "Landmarks", "Parks", "Taxi ranks". Strings in `src/i18n/en.ts`. The control collapses to the legend's current footprint on a phone and persists choices per device (`localStorage` key `urbanica.overlays.v1`).
2. **Bus sub-toggle.** Inside the public-transport row: on by default on desktop, off on phones. Every row and sub-toggle is a real labelled checkbox, keyboard-operable, 44 px target, `aria-checked` native, respects reduced motion for the fade.
3. **Credits.** "Public transport lines: Department of Transport and Planning (GTFS Schedule), CC BY 4.0. Stops, roads, parks, shops and landmarks: © OpenStreetMap contributors, Open Database Licence (ODbL)." Keep the existing Vicmap lines.
4. **Colour variables.** Add the contract colours to `src/design/tokens.css` with the project's naming; tell Agent B the names through a `REQUEST:`.
5. **Panels.** Check the preview panel, the suburb page panel, the bottom sheet, the search box and the header at zoom 12.5 and 15 over the CBD and Footscray on desktop and phone: contrast, 44 px targets, nothing important hidden behind a panel. Fix what is yours; file a `REQUEST:` for what is not.
6. **Methodology page.** One paragraph on where the street, public-transport, park and shop data comes from and how often it is rebuilt.

## Ownership boundary

Only the paths listed for Agent C in `orchestrator/OWNERSHIP-MANIFEST-DETAIL.md`.

## Definition of done

The overlay control works at both sizes, every group switches on and off and the choice persists; credits name both sources; the new colours exist as variables; panels pass the contrast and target-size checks over the detail map. End with `AGENT C — DONE` or `AGENT C — BLOCKED` and the full session report.
