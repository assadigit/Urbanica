import { execSync } from "node:child_process";

/**
 * Lane check: every agent branch may only change the paths it owns.
 *
 * Three ownership maps, newest round first:
 *  - `detailPack`      — the map-detail round lanes, keyed by exact branch name
 *    (orchestrator/OWNERSHIP-MANIFEST-DETAIL.md). A lane may also carry a
 *    `deny` list (Agent E never touches the orchestrator-owned fixture).
 *  - `agent/<letter>-*` — the geographic-integrity pack lanes
 *    (orchestrator/OWNERSHIP-MANIFEST.md), matched by letter when no
 *    map-detail branch name matches.
 *  - `lane/<letter>-*`  — the original five lanes of docs/SPEC.md.
 *
 * Orchestrator-owned files (package.json, src/core, .github, docs/SPEC.md, …)
 * belong to no agent: an agent that needs one files a REQUEST in its progress
 * file.
 *
 * The diff is taken against the pull request's base branch (GITHUB_BASE_REF,
 * set by GitHub Actions; defaults to main for local runs), so branches that
 * target the integration branch are only judged by their own changes.
 */
const legacy = {
  A: [""],
  B: ["scripts/data/", "config/", "public/data/"],
  C: ["src/map/", "src/layers/"],
  D: ["src/design/", "src/features/", "src/i18n/"],
  E: ["content/"],
};

const pack = {
  a: [
    "scripts/data/",
    "config/",
    "public/data/suburbs.geojson",
    "public/data/lgas.geojson",
    "public/data/metro-boundary.geojson",
    "public/data/regional-context-lgas.geojson",
    "public/data/metadata.json",
    "public/data/qa-report.json",
    "docs/GEOGRAPHIC-SCOPE.md",
    "docs/13-data-sources.md",
    "docs/progress/A-GEOGRAPHY.md",
    "docs/progress/evidence/A-GEOGRAPHY/",
  ],
  b: [
    "src/map/",
    "src/layers/",
    "index.html",
    "docs/progress/B-MAP-LAYERS.md",
    "docs/progress/evidence/B-MAP-LAYERS/",
  ],
  c: [
    "src/design/",
    "src/features/",
    "src/i18n/",
    "src/app/",
    "docs/progress/C-UI-SHELL.md",
    "docs/progress/evidence/C-UI-SHELL/",
  ],
  d: [
    "scripts/context/",
    "public/data/central-city-context.geojson",
    "public/data/strategic-centres.geojson",
    "public/data/central-precincts.geojson",
    "docs/CONTEXT-SOURCES.md",
    "docs/progress/D-CONTEXT-DATA.md",
    "docs/progress/evidence/D-CONTEXT-DATA/",
  ],
  e: [
    "tests/",
    "playwright.config.ts",
    "scripts/e2e/",
    "docs/QA-REPORT.md",
    "docs/SPEC-COMPLIANCE.md",
    "docs/qa/",
    "docs/progress/E-QA.md",
    "docs/progress/evidence/E-QA/",
  ],
};

/** Map-detail round (OWNERSHIP-MANIFEST-DETAIL.md) — exact branch names. */
const detailPack = {
  "agent/a-tiles": {
    allow: [
      "scripts/data/",
      "config/city.json",
      "config/city.schema.json",
      "public/data/",
      "assets/shopping-logos/",
      "public/sprites/",
      "docs/progress/A-TILES.md",
      "docs/progress/evidence/A-TILES/",
    ],
  },
  "agent/b-map-layers": {
    allow: [
      "src/map/",
      "src/layers/",
      "docs/progress/B-MAP-LAYERS.md",
      "docs/progress/evidence/B-MAP-LAYERS/",
    ],
  },
  "agent/c-ui-shell": {
    allow: [
      "src/design/",
      "src/features/",
      "src/i18n/",
      "src/app/",
      "docs/progress/C-UI-SHELL.md",
      "docs/progress/evidence/C-UI-SHELL/",
    ],
  },
  "agent/e-qa": {
    allow: [
      "tests/",
      "playwright.config.ts",
      "scripts/e2e/",
      "docs/QA-REPORT.md",
      "docs/SPEC-COMPLIANCE.md",
      "docs/qa/",
      "docs/progress/E-QA.md",
      "docs/progress/evidence/E-QA/",
      // the icon-registry size cap is a test (E's craft) over C's icon system;
      // assigned to E by the orchestrator's ruling of 2026-12-30 (E's PR #76)
      "src/design/icons/registry.test.tsx",
    ],
    deny: ["tests/fixtures/"],
  },
};

const head = process.env.GITHUB_HEAD_REF ?? "";
const legacyLane = /^lane\/([A-E])/.exec(head)?.[1];
const packLane = /^agent\/([a-e])-/.exec(head)?.[1];
const detailLane = Object.hasOwn(detailPack, head) ? head : null;
if (!legacyLane && !packLane && !detailLane) process.exit(0);

const base = `origin/${process.env.GITHUB_BASE_REF || "main"}`;
const allowed = detailLane
  ? detailPack[detailLane].allow
  : legacyLane
    ? legacy[legacyLane]
    : pack[packLane];
const denied = detailLane ? (detailPack[detailLane].deny ?? []) : [];
const progressFile = legacyLane ? `docs/progress/${legacyLane}.md` : null;
const changed = execSync(`git diff --name-only ${base}...HEAD`)
  .toString()
  .split("\n")
  .filter(Boolean);
const bad = changed.filter(
  (file) =>
    file !== progressFile &&
    (denied.some((prefix) => file.startsWith(prefix)) ||
      !allowed.some((prefix) => file.startsWith(prefix))),
);
if (bad.length) {
  const manifest = detailLane
    ? "orchestrator/OWNERSHIP-MANIFEST-DETAIL.md"
    : "orchestrator/OWNERSHIP-MANIFEST.md";
  const lane = legacyLane ?? (detailLane ?? packLane.toUpperCase());
  console.error(
    `Agent ${lane} (${head}) may not change (ownership: ${manifest}, base ${base}):\n${bad.join("\n")}`,
  );
  process.exit(1);
}
