import { execSync } from "node:child_process";

/**
 * Lane check: every agent branch may only change the paths it owns.
 *
 * Two ownership maps:
 *  - `lane/<letter>-*`  — the original five lanes of docs/SPEC.md.
 *  - `agent/<letter>-*` — the geographic-integrity pack lanes
 *    (orchestrator/OWNERSHIP-MANIFEST.md) and, with the same ownership plus
 *    the paths of orchestrator/CONTRACTS-DETAIL.md §1, the map-detail round
 *    lanes (agent/a-detail, b-detail, c-detail, e-detail). Orchestrator-owned files
 *    (package.json, src/core, .github, docs/SPEC.md, …) belong to no agent:
 *    an agent that needs one files a REQUEST in its progress file.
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
    "public/data/detail/",
    "public/data/detail.json",
    "public/data/transit/",
    "public/data/shopping.json",
    "public/data/streets/",
    "docs/progress/A-DETAIL.md",
    "docs/progress/evidence/A-DETAIL/",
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
    "docs/progress/B-DETAIL.md",
    "docs/progress/evidence/B-DETAIL/",
  ],
  c: [
    "src/design/",
    "src/features/",
    "src/i18n/",
    "src/app/",
    "docs/progress/C-UI-SHELL.md",
    "docs/progress/evidence/C-UI-SHELL/",
    "docs/progress/C-DETAIL.md",
    "docs/progress/evidence/C-DETAIL/",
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
    "docs/progress/E-DETAIL.md",
    "docs/progress/evidence/E-DETAIL/",
  ],
};

const head = process.env.GITHUB_HEAD_REF ?? "";
const legacyLane = /^lane\/([A-E])/.exec(head)?.[1];
const packLane = /^agent\/([a-e])-/.exec(head)?.[1];
if (!legacyLane && !packLane) process.exit(0);

const base = `origin/${process.env.GITHUB_BASE_REF || "main"}`;
const allowed = legacyLane ? legacy[legacyLane] : pack[packLane];
const progressFile = legacyLane ? `docs/progress/${legacyLane}.md` : null;
const changed = execSync(`git diff --name-only ${base}...HEAD`)
  .toString()
  .split("\n")
  .filter(Boolean);
const bad = changed.filter(
  (file) =>
    file !== progressFile && !allowed.some((prefix) => file.startsWith(prefix)),
);
if (bad.length) {
  const lane = legacyLane ?? packLane.toUpperCase();
  console.error(
    `Agent ${lane} (${head}) may not change (ownership: orchestrator/OWNERSHIP-MANIFEST.md, base ${base}):\n${bad.join("\n")}`,
  );
  process.exit(1);
}
