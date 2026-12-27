# Tech stack at a glance

Static site, no application server, no database.

| Area | Choice |
|---|---|
| Language | TypeScript (Python only for the accuracy test) |
| Interface | React, Vite, Tailwind CSS, Base UI, Zustand |
| Map | MapLibre GL JS with react-map-gl; H3 hexagons |
| Public transport | minotor in a Web Worker, behind a replaceable interface |
| Driving | Precomputed suburb-to-suburb matrix (OSRM) |
| Address search | Photon, optional |
| Data jobs | GitHub Actions, weekly |
| Hosting | Cloudflare Workers static assets, free plan, no R2 |
| Quality | Zod, Biome, Vitest, Playwright, r5py comparison |

Exact versions: [SPEC.md](SPEC.md) section 3. Reasons: [STACK-AUDIT.md](STACK-AUDIT.md). D1 is not needed; ask the owner before adding it.
