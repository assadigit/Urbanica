# Brand logos — sources and preparation (map-detail round)

The chain logos of the affordable-shopping overlay (contract `orchestrator/CONTRACTS-DETAIL.md` §9). Each file is the chain's own official mark, used **unaltered, for identification only** (nominative trademark use; no endorsement implied, no recolouring). Sources retrieved 30 December 2026 (UTC) by the orchestrator; `scripts/data/build-shopping-sprite.mjs` packs them into `public/sprites/shopping{,@2x}.{json,png}`.

| File | Chain | Source | Type |
|---|---|---|---|
| `aldi.png` | ALDI | "ALDI Australia" app artwork, by ALDI International Services GmbH (Apple App Store, iTunes Search API) | official brand asset |
| `big-w.png` | BIG W | [File:BIG W wordmark.png](https://commons.wikimedia.org/wiki/File:BIG_W_wordmark.png) (Wikimedia Commons) | public domain |
| `chemist-warehouse.png` | Chemist Warehouse | "The Chemist Warehouse App" artwork, by CW Retail Services Pty Ltd (App Store id 1072026483) | official brand asset |
| `coles.png` | Coles | "Coles" app artwork, by Coles Supermarkets Australia Pty Ltd (App Store) | official brand asset |
| `costco.png` | Costco | "Costco Wholesale Australia" app artwork, by Costco Wholesale Corporation (App Store) | official brand asset |
| `daiso.png` | Daiso | [File:DAISO logo.png](https://commons.wikimedia.org/wiki/File:DAISO_logo.png) (Wikimedia Commons) | public domain |
| `foodworks.png` | FoodWorks | [File:FoodWorks Supermarket logo.jpg](https://commons.wikimedia.org/wiki/File:FoodWorks_Supermarket_logo.jpg) (Wikimedia Commons) | CC0 |
| `iga.png` | IGA | [File:IGA logo.svg](https://commons.wikimedia.org/wiki/File:IGA_logo.svg) (Wikimedia Commons; PNG render at 512 px) | public domain |
| `kmart.png` | Kmart | "Kmart Shop Low Prices For Life" app artwork, by Kmart Australia Limited (App Store) | official brand asset |
| `savers.png` | Savers | the Savers Australia site's own logo asset, `sav-au-logo-240x42.svg` from savers.com.au (rasterised at 4×) | official brand asset |
| `target.png` | Target | "Target Australia" app artwork, by Target Australia Pty. Limited (App Store) | official brand asset |
| `the-reject-shop.png` | The Reject Shop | the chain's official social card (`/images/ogImage.png`, rejectshop.com.au): the logo on its brand red, cropped to the mark | official brand asset |
| `woolworths.png` | Woolworths | "Woolworths" app artwork, by Woolworths Group Limited (App Store) | official brand asset |
| `best-less.png` | Best & Less | "Best&Less" app artwork, by BEST & LESS PTY LIMITED (Apple App Store, iTunes Search API); cropped to the wordmark | official brand asset |
| `discount-drug-stores.png` | Discount Drug Stores | "Discount Drug Stores" app artwork, by MedAdvisor International Pty Ltd (Apple App Store, iTunes Search API) | official brand asset |
| `dimmeys.png` | Dimmeys | the chain's official site logo asset `Dimmeys_Logo_1.png` from dimmeys.com.au (Shopify CDN); cropped to the mark on its brand red | official brand asset |
| `miniso.png` | Miniso | [File:Miniso 2023.svg](https://commons.wikimedia.org/wiki/File:Miniso_2023.svg) (Wikimedia Commons, PNG render) | public domain (simple geometry/text) |
| `pharmasave.png` | PharmaSave | the official site's own favicon mark from pharmasave.com.au (256 px, trimmed to the mark) | official brand asset |
| `panda-mart.png` | Panda Mart | the owner-supplied official mark (`logo-extractpics.svg`, uploaded to `main` 30 December 2026 and filed beside this README — Adobe Illustrator export, black lettering + brand red #CB1E2B; rasterised to a 40 px 8-bit RGBA PNG at preparation) | official brand asset (owner-supplied) |

## Preparation (no alteration of the marks)

- Every file is an 8-bit RGBA PNG, non-interlaced, **maximum edge exactly 40 px** — the sprite's 2× icon edge. The sprite builder resamples nearest-neighbour, so a 1:1 input at 2× and a clean 2:1 decimation at 1× render the sharpest possible icon; larger sources are downscaled once with Lanczos resampling at preparation time.
- Transparent marks (BIG W, Daiso, IGA, Savers) are trimmed to the mark's alpha bounding box.
- Square app icons and the FoodWorks logo keep their official plates as-is.
- `the-reject-shop.png` is a crop of the chain's own social card (the logo on brand red `#ed1c24`) — the only official form in which the yellow wordmark is legible on a light map.
- Nothing is recoloured, restyled or redrawn; each mark is exactly what its brand publishes.

## Verification (this set, 30 December 2026)

- The sprite build packs all 14 chain logos (the owner supplied Panda Mart official mark on 30 December 2026, closing the one documented gap): **36,681 bytes of the 153,600-byte budget** (contract §6).
- Every icon cell in `shopping@2x.png` was pixel-checked against the chain's known brand colour (Coles red, Woolworths green-on-white, ALDI navy/orange, BIG W blue, FoodWorks orange, The Reject Shop red plate with yellow mark, …).
- A full render probe at detail zoom over Ardeer (real data, not the fixture) drew the icons with zero page errors; the unit suite (918 tests), lint and build all pass.

## Update 31 December 2026

Five of the seven Round-4 placeholder chains now carry real logos (best-less, dimmeys, discount-drug-stores, miniso, pharmasave; sources above, retrieved 31 December 2026). **Cheap as Chips and Typo remain placeholder squares**: Cheap as Chips' official site serves only a 16 px favicon (illegible at sprite size; the chain was sold to Choice The Discount Store after administration) and no clean official Typo mark could be sourced from Cotton On's site. No fake or redrawn marks were used.
