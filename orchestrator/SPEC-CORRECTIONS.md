# Spec corrections found during execution (orchestrator record)

The pack documents (`spec.md`, `docs/GEOGRAPHIC-BOUNDARIES.md`) are the owner's text and were not edited. Two references in them were found to be out of date during Phase 0/1; the implementation follows the live sources below.

| Where | Pack says | Live source shows | Evidence |
|---|---|---|---|
| `spec.md` §3 item 6, `docs/GEOGRAPHIC-BOUNDARIES.md` §3 item 6 | Hoddle Grid Plan / Local Area Boundary is Melbourne Planning Scheme **Clause 11.03-1S** | Clause 11.03-1S is the State activity-centres policy; the Hoddle Grid Plan local-area policy is **Clause 11.03-6L-09** (Amendment C409melb, 21/09/2022; scheme version GC327 gazetted 21/12/2026). The plan is a figure with no machine-readable geometry in the ordinance record. | `docs/CONTEXT-SOURCES.md` (Agent D), read from `api.app.planning.vic.gov.au/planning/v2` on 2026-12-28 UTC |
| `spec.md` §3 item 8, `docs/GEOGRAPHIC-BOUNDARIES.md` §3 item 8 | Plan for Victoria PDF at `…/250227-Final-Digital-Plan-for-Victoria-V.01.pdf` | That URL returns "Page not found"; the live asset is `https://www.planning.vic.gov.au/__data/assets/pdf_file/0033/739473/Final-Plan-for-Victoria-For-Web.pdf` | `docs/CONTEXT-SOURCES.md`, `scripts/context/SOURCES-rows.md` |

Related limitation (not a spec error): the Hoddle Grid Plan figure and the City of Melbourne pages return HTTP 403 to the build sandbox, so no central-city outline could be published this round; the overview anchors its central-city callout to the gazetted-locality interior point instead (see `docs/CONTEXT-SOURCES.md`). **Update 2026-12-29 (round 3):** the bounding streets were read from Plan Melbourne and the Hoddle Grid article, and an indicative derived extent is now published with a "CBD" callout (`docs/CONTEXT-SOURCES.md` §4); the official polygon itself stays blocked.
