#!/usr/bin/env python3
"""Build the Urbanica brand-logo requirement workbook (map-detail round).

Regenerates docs/map-detail-round/brand-logos-needed.xlsx — the owner-handoff
copy of the logo requirements and their delivery status. Run it whenever the
status changes (for example when the Panda Mart file finally lands):

    python3 -I docs/map-detail-round/spike/build-logo-workbook.py [output.xlsx]

Sheets: Required logos (the 14 configured chains), Optional extensions
(chains in the data but not configured), File spec, How to deliver,
Status & context. Data sources: config/city.json -> shopping.chains and the
published public/data/shopping.json branch counts.

NOTE: this is an orchestrator-sandbox tool. It imports the xlsx skill's style
helpers (base.py) when available; set XLSX_SKILL_DIR to point at a checkout of
that skill, or install matching helpers, to regenerate the styled workbook.
Without the skill the script exits with instructions — the committed workbook
stays authoritative.
"""

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]  # docs/map-detail-round/spike -> repo root
XLSX_SKILL_DIR = os.environ.get(
    "XLSX_SKILL_DIR", "/etc/zcode/.zcode/skills/xlsx"
)

try:
    for sub in [XLSX_SKILL_DIR, os.path.join(XLSX_SKILL_DIR, "templates")]:
        if sub not in sys.path:
            sys.path.insert(0, sub)
    import base  # noqa: E402  (the xlsx skill's design system)
    from openpyxl import Workbook  # noqa: E402
    from openpyxl.styles import Font  # noqa: E402
except ImportError as exc:
    sys.exit(
        f"cannot import the xlsx skill helpers from {XLSX_SKILL_DIR} ({exc}); "
        "set XLSX_SKILL_DIR or regenerate in the orchestrator sandbox"
    )

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "docs/map-detail-round/brand-logos-needed.xlsx"

with open(ROOT / "config/city.json") as f:
    CONFIG = json.load(f)
with open(ROOT / "public/data/shopping.json") as f:
    SHOPPING = json.load(f)

CHAINS = CONFIG["shopping"]["chains"]  # the authoritative list
BRANCHES = {}
for store in SHOPPING["stores"]:
    chain = store.get("chain")
    if chain:
        BRANCHES[chain] = BRANCHES.get(chain, 0) + 1

CATEGORY = {
    "Aldi": "Discount supermarket",
    "Big W": "Discount department store",
    "Chemist Warehouse": "Discount pharmacy",
    "Coles": "Major supermarket",
    "Costco": "Wholesale club",
    "Daiso": "Discount variety store",
    "Foodworks": "Supermarket chain",
    "IGA": "Supermarket chain",
    "Kmart": "Discount department store",
    "Panda Mart": "Discount department store",
    "Savers": "Op shop / second-hand",
    "Target": "Discount department store",
    "The Reject Shop": "Discount variety store",
    "Woolworths": "Major supermarket",
}
OWNER_NAMED = {"Costco", "Panda Mart"}

# Delivery status as of 30 December 2026 (the orchestrator sourced and shipped
# 13 of 14; see assets/shopping-logos/README.md for the full source record)
DELIVERED = {
    "Aldi": "Delivered — ALDI Australia app artwork (official)",
    "Big W": "Delivered — Wikimedia Commons, public domain",
    "Chemist Warehouse": "Delivered — Chemist Warehouse app artwork (official)",
    "Coles": "Delivered — Coles app artwork (official)",
    "Costco": "Delivered — Costco Wholesale Australia app artwork (official)",
    "Daiso": "Delivered — Wikimedia Commons, public domain",
    "Foodworks": "Delivered — Wikimedia Commons, CC0",
    "IGA": "Delivered — Wikimedia Commons, public domain",
    "Kmart": "Delivered — Kmart Australia app artwork (official)",
    "Panda Mart": "Placeholder — every official channel unreachable 30 Dec 2026 (site in maintenance, online store a bare Shopify page, no archive); drop the file in and rerun the sprite build",
    "Savers": "Delivered — savers.com.au official logo asset",
    "Target": "Delivered — Target Australia app artwork (official)",
    "The Reject Shop": "Delivered — rejectshop.com.au official social card (logo on brand red)",
    "Woolworths": "Delivered — Woolworths app artwork (official)",
}


def slug(chain: str) -> str:
    out = []
    for ch in chain.lower():
        out.append(ch if ch.isalnum() else "-")
    s = "".join(out).strip("-")
    while "--" in s:
        s = s.replace("--", "-")
    return s


def caption(ws, row, col, text, span=None):
    cell = ws.cell(row=row, column=col, value=text)
    cell.font = base.font_caption()
    if span:
        ws.merge_cells(start_row=row, start_column=col, end_row=row, end_column=span)
    return cell


def build_table(ws, title, headers, rows, total_label=None, total_values=None, note_lines=()):
    last_col = 1 + len(headers)
    base.setup_sheet(ws, title=title, last_col=last_col)
    header_row = 4
    for i, h in enumerate(headers):
        ws.cell(row=header_row, column=2 + i, value=h)
    base.style_header_row(ws, header_row, 2, last_col)
    r = header_row + 1
    for idx, row_data in enumerate(rows):
        for i, value in enumerate(row_data):
            cell = ws.cell(row=r, column=2 + i, value=value)
            if isinstance(value, (int, float)) and not isinstance(value, bool):
                cell.alignment = base.align_number()
        base.style_data_row(ws, r, 2, last_col, idx)
        r += 1
    if total_label is not None:
        ws.cell(row=r, column=2, value=total_label)
        if total_values:
            for i, value in enumerate(total_values):
                cell = ws.cell(row=r, column=3 + i, value=value)
                if isinstance(value, (int, float)):
                    cell.alignment = base.align_number()
        base.style_total_row(ws, r, 2, last_col)
        r += 1
    r += 1
    for line in note_lines:
        caption(ws, r, 2, line, span=last_col)
        r += 1
    base.auto_fit_columns(ws, header_row=header_row, data_start_row=header_row + 1)
    ws.freeze_panes = "C5"
    return r


wb = Workbook()
wb.properties.creator = "Z.ai"

# ---------------- Sheet 1: Required logos ----------------
ws1 = wb.active
ws1.title = "Required logos"
rows1 = []
for i, chain in enumerate(CHAINS, 1):
    rows1.append(
        [
            i,
            chain,
            f"assets/shopping-logos/{slug(chain)}.png",
            BRANCHES.get(chain, 0),
            CATEGORY.get(chain, ""),
            "Yes — owner-named and pinned" if chain in OWNER_NAMED else "No",
            DELIVERED.get(chain, ""),
        ]
    )
total_branches = sum(r[3] for r in rows1)
build_table(
    ws1,
    "Urbanica — brand logos needed: the 14 configured chains",
    ["#", "Chain", "File to deliver", "Branches on the map", "Category", "Pinned?", "Status (30 Dec 2026)"],
    rows1,
    total_label="Total",
    total_values=[total_branches, "branches would draw a real logo"],
    note_lines=(
        "Source of the list: config/city.json -> shopping.chains (adding or removing a chain there is a data change, not a code change).",
        "Branch counts measured from the published public/data/shopping.json (OpenStreetMap via the Protomaps build of 28 Dec 2026; GTFS feed of 26 Dec 2026).",
        "Until a logo file exists, that chain draws a neutral placeholder square; every other part of the shopping overlay works.",
    ),
)

# ---------------- Sheet 2: Optional extensions ----------------
ws2 = wb.create_sheet("Optional extensions")
optional = [
    ("Salvos (Salvation Army)", 55, "Op shop / second-hand"),
    ("Vinnies (St Vincent de Paul)", 38, "Op shop / second-hand"),
    ("Red Cross", 12, "Op shop / second-hand"),
    ("Brotherhood of St Laurence", 11, "Op shop / second-hand"),
    ("Uniting", 7, "Op shop / second-hand"),
    ("Lifeline", 1, "Op shop / second-hand"),
]
rows2 = [[i, name, count, cat, "Add to config/city.json -> shopping.chains, then supply the logo"] for i, (name, count, cat) in enumerate(optional, 1)]
build_table(
    ws2,
    "Optional: chains in the data that have no logo slot yet",
    ["#", "Chain", "Branches on the map", "Category", "What it takes to add"],
    rows2,
    total_label="Total",
    total_values=[sum(r[2] for r in rows2), "branches currently drawn as class dots"],
    note_lines=(
        "These recognizable charity chains are in the shopping index but are NOT in the configured logo list — they draw the op-shop class dot (green) today.",
        "The owner can promote any of them to a logo chain by adding the name to config/city.json -> shopping.chains and delivering the logo file; no code change is needed.",
        "Independent shops (772 branches) and the pinned markets (Footscray Market, Prahran Market) intentionally never get logos — they draw class symbols by design (contract section 7).",
    ),
)

# ---------------- Sheet 3: File spec ----------------
ws3 = wb.create_sheet("File spec")
rows3 = [
    ["File name", "Exactly the chain slug: lowercase chain name, every non-alphanumeric run becomes one hyphen (see the File to deliver column on the Required logos sheet)"],
    ["File format", "PNG only. SVG files are skipped with a warning — the build has no approved rasteriser dependency"],
    ["PNG encoding", "8-bit, colour type RGB (2) or RGBA (6), non-interlaced (no Adam7). Anything else is rejected by the build with the reason"],
    ["Transparency", "RGBA with a transparent background is strongly preferred — the logo is letterboxed onto the map, and the map shows through the empty margins"],
    ["Shape and size", "Any aspect ratio (the builder scales and letterboxes into a square). 20 x 20 px is the minimum useful size; 80 x 80 px or larger is recommended because the 2x sprite renders icons at 40 x 40"],
    ["Colour treatment", "Used unaltered: no recolouring, no restyling, no added backgrounds. Identification only (nominative trademark use; no endorsement implied)"],
    ["Quantity", "14 files (one per configured chain). A missing file falls back to a neutral placeholder square — the layer never breaks"],
    ["Size budget", "All logos together must stay under 150 KB once packed into the sprite (the current placeholders total 3.8 KB, so real logos have ample room)"],
    ["Where they end up", "public/sprites/shopping.json + shopping.png + shopping@2x.json + shopping@2x.png, self-hosted like every other Urbanica asset"],
]
build_table(
    ws3,
    "What each logo file must satisfy",
    ["Requirement", "Specification"],
    rows3,
    note_lines=("The build script that consumes the files: scripts/data/build-shopping-sprite.mjs (contract orchestrator/CONTRACTS-DETAIL.md section 9).",),
)

# ---------------- Sheet 4: How to deliver ----------------
ws4 = wb.create_sheet("How to deliver")
rows4 = [
    ["1", "Collect the 14 PNGs", "Name each file exactly as listed on the Required logos sheet (for example: coles.png, chemist-warehouse.png, the-reject-shop.png)"],
    ["2", "Hand them over — any one of three ways", "(a) attach the files in this chat and the orchestrator commits them; (b) push them to the repository as assets/shopping-logos/*.png; (c) upload via the GitHub web interface to the integration/map-detail branch"],
    ["3", "Sprite rebuild", "The orchestrator or Agent A runs: node scripts/data/build-shopping-sprite.mjs — it packs public/sprites/shopping{,@2x}.{json,png} and reports the packed size against the 150 KB budget"],
    ["4", "Verification", "The asset-budget gate (tests/assets-budget.test.ts) checks the sprite budget in CI; the shopping-overlay gates confirm the icons draw at the branches' real locations"],
    ["5", "Release", "The logos go live with the round's release (Session 5): they appear only while the Affordable shopping overlay is ticked, and no branch is ever labelled 'affordable'"],
]
build_table(
    ws4,
    "How the logos get from you onto the map",
    ["Step", "What", "Detail"],
    rows4,
    note_lines=(
        "No deployment or manual placement is involved: the logos are packed into a sprite at build time and drawn at the coordinates the data build already publishes.",
        "Trademark note (recorded in docs/DECISIONS.md and the contract): logos are used unaltered, solely to identify each chain at its real locations.",
    ),
)

# ---------------- Sheet 5: Status & context ----------------
ws5 = wb.create_sheet("Status & context")
rows5 = [
    ["Delivered (30 Dec 2026)", "13 of the 14 logo files are sourced, committed and packed into the sprite (35 KB of the 150 KB budget); only Panda Mart remains on the documented placeholder — its official channels were unreachable (site in maintenance, online store a bare Shopify page, nothing archived). Full source record: assets/shopping-logos/README.md"],
    ["Decision", "Owner decision, 29 December 2026 (docs/DECISIONS.md, 'Map detail everywhere', item 2): supermarkets and chains draw with their own brand logos, never labelled 'affordable', and only while the shopping overlay is on"],
    ["Contract", "orchestrator/CONTRACTS-DETAIL.md section 9 (brand logos) and section 2 (the shopping classes); the sprite budget is section 6"],
    ["Built and shipped", "Yes — the sprite build (scripts/data/build-shopping-sprite.mjs), the logo files (assets/shopping-logos/), the packed sprite with real logos (public/sprites/), and the map layer that draws them are all on integration/map-detail"],
    ["Missing", "Only Panda Mart's logo file. Drop assets/shopping-logos/panda-mart.png in and rerun node scripts/data/build-shopping-sprite.mjs — no other step is needed"],
    ["Interim state", "13 chains draw their real logos (verified pixel-by-pixel in the sprite and in a live render); Panda Mart draws the neutral placeholder square until its file arrives"],
    ["Where they draw", "The detail-shopping-dot layer, at every branch location the shopping index publishes, from zoom 15.6 (owner-named Costco and Panda Mart from 14.6), only while the shopping overlay is ticked"],
    ["Round status (30 December 2026)", "Session 0 done; the four lanes' Sessions 1-2 merged (tiles, transit, overlay control, gates); Agent B's rendering fix, Agent C's icon fixes and Agent E's gate hardening are in flight as Session 2 pull requests; release and deploy follow in Sessions 4-5"],
]
build_table(
    ws5,
    "Status & context",
    ["Item", "Detail"],
    rows5,
    note_lines=(
        "Prepared 30 December 2026 by the round's orchestrator. The authoritative chain list lives in the repository (config/city.json); this workbook is the handoff copy.",
    ),
)

OUT.parent.mkdir(parents=True, exist_ok=True)
wb.save(OUT)
print(f"saved: {OUT}")
