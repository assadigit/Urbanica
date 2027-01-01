import { execSync } from "node:child_process";

/**
 * Lane check: every agent branch may only change the paths it owns.
 *
 * Four ownership maps, newest round first:
 *  - `refactor/a<N>-*`  — the Urbanica Refactor Sprint (refactor/SPRINT-KIT.md
 *    §3), A0–A8 by lane number. A9 reviews and owns nothing, so it has no
 *    lane; neither do `refactor/integration` and `refactor/o-board`. Beyond
 *    its paths every sprint lane may write its own refactor/status/a<N>.md,
 *    refactor/requests/a<N>-*.md and refactor/recon/a<N>/ (§8 and the
 *    orchestrator's ruling R2(c), which names exactly these three); the frozen roots of §1, READY (§4)
 *    and the kit itself are closed to every sprint lane, A0 included. A0's
 *    brief also covers cross-folder work (Wave 2), which no list can spell
 *    out, so only those closed paths bind it; the orchestrator reviews the
 *    rest of an A0 diff.
 *  - `detailPack`      — the map-detail round lanes, keyed by exact branch name
 *    (docs/map-detail-round/map-detail-pack/orchestrator/OWNERSHIP-MANIFEST-DETAIL.md).
 *    A lane may also carry a `deny` list (Agent E never touches the
 *    orchestrator-owned fixture).
 *  - `agent/<letter>-*` — the geographic-integrity pack lanes
 *    (orchestrator/OWNERSHIP-MANIFEST.md), matched by letter when no
 *    map-detail branch name matches.
 *  - `lane/<letter>-*`  — the original five lanes of docs/SPEC.md.
 *
 * Orchestrator-owned files (package.json, src/core, .github, docs/SPEC.md, …)
 * belong to no legacy-round agent: an agent that needs one files a REQUEST in
 * its progress file.
 *
 * The diff is taken against the pull request's base branch (GITHUB_BASE_REF,
 * set by GitHub Actions; defaults to main for local runs), so branches that
 * target the integration branch are only judged by their own changes.
 *
 * A rename is judged by both its paths (`git diff --no-renames`): moving a
 * file out of a lane's ownership, or out of a frozen root, changes the old
 * path even though the content survives at the new one.
 *
 * `node scripts/ci/lane-check.mjs --self-test` pins every map with the table
 * below, without git; CI runs it before the real check.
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

/** Urbanica Refactor Sprint (SPRINT-KIT.md §3) — branch refactor/a<N>-<topic>, N 0–8. */
const sprint = {
	a0: {
		// §3 gives A0 the shared files (package*.json, tsconfig, vite/biome
		// configs, AGENTS.md), src/core, this script and refactor/**, and the
		// brief adds cross-area requests and Wave 2 — paths no list can spell
		// out. So A0 is open apart from what is closed to every lane (the
		// freeze, READY, the kit, other agents' status and request files); the
		// orchestrator reviews the rest of an A0 diff for ownership.
		crossFolder: true,
	},
	a1: { allow: ["src/map/", "src/app/", "index.html"] },
	a2: { allow: ["src/layers/"] },
	a3: { allow: ["src/features/", "src/design/", "src/i18n/"] },
	a4: { allow: ["src/measure/", "src/toolkit/", "src/media/"] },
	a5: {
		allow: ["scripts/data/", "scripts/context/", "scripts/media/", "config/"],
	},
	a6: { allow: ["tests/", "scripts/e2e/", "playwright.config.ts"] },
	a7: {
		allow: [".github/", "scripts/ci/", "wrangler.jsonc", "public/_headers"],
		deny: ["scripts/ci/lane-check.mjs"], // carved out of scripts/ci/ for A0
	},
	a8: {
		allow: [
			"docs/",
			"archive/",
			"visual/",
			"README.md",
			"BRAND-NAMING-STRATEGY.md",
			"spec.md",
			"Top20 Melbourne Attractions.zip",
			"urbanica-multi-agent-pack.zip",
			"urbanica-content-gaps.xlsx",
		],
		// D4: agents/, orchestrator/ and docs/prompts/ stay frozen for the
		// sprint, so none of them is A8's to change. The first two are simply
		// off the allow-list; docs/prompts/ also needs the deny below, because
		// the docs/ prefix above would otherwise still admit it (kit §9).
		deny: ["docs/prompts/"],
	},
};
/** Closed to every sprint lane: the §1 freeze. */
const frozen = ["public/data/", "public/photos/", "content/"];
/** The orchestrator's own files; READY follows a release, never an agent PR (§4). */
const orchestratorOnly = [
	"refactor/READY",
	"refactor/SPRINT-KIT.md",
	"refactor/status/orchestrator.md",
];

const laneKind = (head) => ({
	sprintLane: /^refactor\/a([0-8])-/.exec(head)?.[1],
	legacyLane: /^lane\/([A-E])/.exec(head)?.[1],
	packLane: /^agent\/([a-e])-/.exec(head)?.[1],
	detailLane: Object.hasOwn(detailPack, head) ? head : null,
});
const isLane = ({ sprintLane, legacyLane, packLane, detailLane }) =>
	sprintLane !== undefined || Boolean(legacyLane || packLane || detailLane);

/** The legacy rounds: the files a lane may not change, by its map's rules. */
const legacyViolations = ({ legacyLane, packLane, detailLane }, changed) => {
	const allowed = detailLane
		? detailPack[detailLane].allow
		: legacyLane
			? legacy[legacyLane]
			: pack[packLane];
	const denied = detailLane ? (detailPack[detailLane].deny ?? []) : [];
	const progressFile = legacyLane ? `docs/progress/${legacyLane}.md` : null;
	return changed.filter(
		(file) =>
			file !== progressFile &&
			(denied.some((prefix) => file.startsWith(prefix)) ||
				!allowed.some((prefix) => file.startsWith(prefix))),
	);
};

/** The sprint: the files a lane may not change, each tagged with the rule it breaks. `lane` is the bare number. */
const sprintViolations = (lane, changed) => {
	const { allow, deny = [], crossFolder = false } = sprint[`a${lane}`];
	// §8 + ruling R2(c): every agent keeps its own status, request and recon files, whatever else it owns
	const own = [
		`refactor/status/a${lane}.md`,
		`refactor/requests/a${lane}-`,
		`refactor/recon/a${lane}/`,
	];
	return changed.flatMap((file) => {
		if (frozen.some((prefix) => file.startsWith(prefix)))
			return [`${file} (frozen: SPRINT-KIT.md §1)`];
		if (orchestratorOnly.includes(file))
			return [`${file} (the orchestrator's, never an agent's)`];
		if (own.some((prefix) => file.startsWith(prefix))) return [];
		if (
			["refactor/status/", "refactor/requests/", "refactor/recon/"].some(
				(dir) => file.startsWith(dir),
			)
		)
			return [
				`${file} (another agent's file; A${lane} writes ${own.join(", ")})`,
			];
		if (deny.some((prefix) => file.startsWith(prefix)))
			return [`${file} (outside A${lane}'s ownership: denied)`];
		return crossFolder || allow.some((prefix) => file.startsWith(prefix))
			? []
			: [`${file} (outside A${lane}'s ownership)`];
	});
};

/** [branch, changed files, offending files] across every map; the offending set must match exactly. */
const selfTestCases = [
	// lane/<A-E> — the original five lanes of docs/SPEC.md
	["lane/A-anything", ["package.json", "src/map/x.ts", "docs/SPEC.md"], []],
	[
		"lane/B-data-fix",
		["scripts/data/build-all.mjs", "config/city.json", "docs/progress/B.md"],
		[],
	],
	["lane/B-data-fix", ["public/data/suburbs.geojson"], []],
	[
		"lane/B-data-fix",
		["src/map/MapView.tsx", "docs/progress/B.md", "package.json"],
		["src/map/MapView.tsx", "package.json"],
	],
	["lane/C-map", ["src/map/x.ts", "src/layers/y.ts", "docs/progress/C.md"], []],
	["lane/C-map", ["src/app/App.tsx"], ["src/app/App.tsx"]],
	[
		"lane/D-ui",
		["src/design/x.tsx", "src/features/y.tsx", "src/i18n/en.ts"],
		[],
	],
	["lane/D-ui", ["index.html"], ["index.html"]],
	["lane/E-content", ["content/carlton.json", "docs/progress/E.md"], []],
	["lane/E-content", ["tests/x.test.ts"], ["tests/x.test.ts"]],
	// agent/<a-e>-* — the geographic-integrity pack
	[
		"agent/a-geography",
		[
			"public/data/suburbs.geojson",
			"config/city.json",
			"docs/GEOGRAPHIC-SCOPE.md",
		],
		[],
	],
	[
		"agent/a-geography",
		["public/data/shopping.json", "src/map/x.ts"],
		["public/data/shopping.json", "src/map/x.ts"],
	],
	["agent/b-layers", ["src/map/x.ts", "src/layers/y.ts", "index.html"], []],
	["agent/b-layers", ["src/app/App.tsx"], ["src/app/App.tsx"]],
	[
		"agent/c-shell",
		[
			"src/app/App.tsx",
			"src/design/x.tsx",
			"src/features/y.tsx",
			"src/i18n/en.ts",
		],
		[],
	],
	["agent/c-shell", ["index.html"], ["index.html"]],
	[
		"agent/d-context",
		[
			"scripts/context/build-context.mjs",
			"public/data/central-city-context.geojson",
		],
		[],
	],
	["agent/d-context", ["src/map/x.ts"], ["src/map/x.ts"]],
	[
		"agent/e-checks",
		[
			"tests/x.test.ts",
			"scripts/e2e/serve.mjs",
			"playwright.config.ts",
			"docs/qa/x.png",
			"tests/fixtures/detail-tiles/detail.json",
		],
		[],
	],
	["agent/e-checks", ["src/app/App.tsx"], ["src/app/App.tsx"]],
	// the map-detail pack — exact branch names, with E's deny list
	[
		"agent/a-tiles",
		[
			"scripts/data/build-detail-tiles.mjs",
			"config/city.json",
			"public/data/detail/14/x.pbf",
			"assets/shopping-logos/x.svg",
			"docs/progress/A-TILES.md",
		],
		[],
	],
	[
		"agent/a-tiles",
		["src/map/x.ts", "config/city.schema.json"],
		["src/map/x.ts"],
	],
	[
		"agent/b-map-layers",
		["src/layers/detail/index.ts", "docs/progress/B-MAP-LAYERS.md"],
		[],
	],
	[
		"agent/b-map-layers",
		["index.html", "src/app/App.tsx"],
		["index.html", "src/app/App.tsx"],
	],
	["agent/c-ui-shell", ["src/app/App.tsx", "src/i18n/en.ts"], []],
	["agent/c-ui-shell", ["tests/x.test.ts"], ["tests/x.test.ts"]],
	["agent/e-qa", ["src/design/icons/registry.test.tsx", "docs/qa/x.png"], []],
	[
		"agent/e-qa",
		["tests/fixtures/detail-tiles/detail.json"],
		["tests/fixtures/detail-tiles/detail.json"],
	],
	// refactor/a<N>-* — the sprint
	[
		"refactor/a0-wave0-foundation",
		[
			"package.json",
			"tsconfig.json",
			"vite.config.ts",
			"biome.jsonc",
			"src/core/store.ts",
			"scripts/ci/lane-check.mjs",
			"refactor/status/a0.md",
			"refactor/requests/a0-x.md",
			"refactor/recon/a0/notes.md",
			"refactor/wave0/notes.md",
		],
		[],
	],
	// A0's cross-folder brief (Wave 2) binds at review, not here
	[
		"refactor/a0-wave0-foundation",
		["src/map/MapView.tsx", ".github/workflows/ci.yml", "src/layers/x.ts"],
		[],
	],
	[
		"refactor/a0-wave0-foundation",
		[
			"public/data/suburbs.geojson",
			"public/photos/x.jpg",
			"content/carlton.json",
			"refactor/READY",
			"refactor/SPRINT-KIT.md",
			"refactor/status/orchestrator.md",
			"refactor/status/a1.md",
			"refactor/requests/a1-x.md",
			"refactor/recon/a1/notes.md",
		],
		[
			"public/data/suburbs.geojson",
			"public/photos/x.jpg",
			"content/carlton.json",
			"refactor/READY",
			"refactor/SPRINT-KIT.md",
			"refactor/status/orchestrator.md",
			"refactor/status/a1.md",
			"refactor/requests/a1-x.md",
			"refactor/recon/a1/notes.md",
		],
	],
	[
		"refactor/a1-map-split",
		[
			"src/map/MapView.tsx",
			"src/app/App.tsx",
			"index.html",
			"refactor/status/a1.md",
			"refactor/requests/a1-zod.md",
		],
		[],
	],
	[
		"refactor/a1-map-split",
		[
			"src/layers/x.ts",
			"src/core/contracts.ts",
			"refactor/status/a2.md",
			"public/data/metadata.json",
			"refactor/READY",
		],
		[
			"src/layers/x.ts",
			"src/core/contracts.ts",
			"refactor/status/a2.md",
			"public/data/metadata.json",
			"refactor/READY",
		],
	],
	[
		"refactor/a2-layers",
		[
			"src/layers/detail/index.ts",
			"refactor/status/a2.md",
			"refactor/recon/a2/notes.md",
		],
		[],
	],
	[
		"refactor/a2-layers",
		[
			"src/map/MapView.tsx",
			"refactor/SPRINT-KIT.md",
			"refactor/recon/a3/notes.md",
		],
		[
			"src/map/MapView.tsx",
			"refactor/SPRINT-KIT.md",
			"refactor/recon/a3/notes.md",
		],
	],
	[
		"refactor/a3-ui",
		["src/features/Home.tsx", "src/design/ui.css", "src/i18n/en.ts"],
		[],
	],
	[
		"refactor/a3-ui",
		["src/app/App.tsx", "index.html"],
		["src/app/App.tsx", "index.html"],
	],
	[
		"refactor/a4-toolkit",
		[
			"src/measure/geodesy.ts",
			"src/toolkit/ToolkitBar.tsx",
			"src/media/schema.ts",
		],
		[],
	],
	["refactor/a4-toolkit", ["src/features/Home.tsx"], ["src/features/Home.tsx"]],
	[
		"refactor/a5-pipelines",
		[
			"scripts/data/build-all.mjs",
			"scripts/context/build-cbd.mjs",
			"scripts/media/check.mjs",
			"config/city.json",
		],
		[],
	],
	[
		"refactor/a5-pipelines",
		[
			"public/data/suburbs.geojson",
			"content/carlton.json",
			"tests/data.test.ts",
		],
		[
			"public/data/suburbs.geojson",
			"content/carlton.json",
			"tests/data.test.ts",
		],
	],
	[
		"refactor/a6-tests",
		[
			"tests/geography.test.ts",
			"scripts/e2e/serve.mjs",
			"playwright.config.ts",
			"tests/fixtures/detail-tiles/shopping.json",
		],
		[],
	],
	[
		"refactor/a6-tests",
		["src/map/bounds.test.ts", "package.json"],
		["src/map/bounds.test.ts", "package.json"],
	],
	[
		"refactor/a7-ci",
		[
			".github/workflows/ci.yml",
			"scripts/ci/other.mjs",
			"wrangler.jsonc",
			"public/_headers",
		],
		[],
	],
	[
		"refactor/a7-ci",
		["scripts/ci/lane-check.mjs", "package.json", "refactor/READY"],
		["scripts/ci/lane-check.mjs", "package.json", "refactor/READY"],
	],
	// D4 (kit §9): agents/, orchestrator/ and docs/prompts/ are frozen for
	// the sprint — rejected for A8 like every other lane, not accepted.
	[
		"refactor/a8-docs",
		[
			"docs/SPEC.md",
			"docs/prompts/x.md",
			"archive/x.md",
			"agents/a.md",
			"orchestrator/x.md",
			"visual/x.png",
			"README.md",
			"spec.md",
			"urbanica-multi-agent-pack.zip",
		],
		["docs/prompts/x.md", "agents/a.md", "orchestrator/x.md"],
	],
	[
		"refactor/a8-docs",
		[
			"AGENTS.md",
			".agent-workflow/README.md",
			"coordination/README.md",
			"public/data/SOURCES.md",
		],
		[
			"AGENTS.md",
			".agent-workflow/README.md",
			"coordination/README.md",
			"public/data/SOURCES.md",
		],
	],
	// not a lane: the check stays out of the way
	["main", ["anything.ts"], []],
	["agent/x-unknown", ["anything.ts"], []],
	["refactor/integration", ["anything.ts"], []],
	["refactor/o-board", ["refactor/status/orchestrator.md"], []],
	["refactor/a9-notes", ["anything.ts"], []],
];

/** Runs the table above against the real judgment code; 0 when every case holds. */
function selfTest() {
	const failures = [];
	for (const [branch, files, expected] of selfTestCases) {
		const kind = laneKind(branch);
		const bad = !isLane(kind)
			? []
			: kind.sprintLane !== undefined
				? sprintViolations(kind.sprintLane, files).map(
						(line) => line.split(" (")[0],
					)
				: legacyViolations(kind, files);
		if (JSON.stringify(bad) !== JSON.stringify(expected)) {
			failures.push(
				`${branch}: expected ${JSON.stringify(expected)} but got ${JSON.stringify(bad)}`,
			);
		}
	}
	console.log(
		failures.length
			? `lane-check self-test FAILED (${failures.length}/${selfTestCases.length})\n${failures.join("\n")}`
			: `lane-check self-test: ${selfTestCases.length} cases passed`,
	);
	return failures.length ? 1 : 0;
}

const head = process.env.GITHUB_HEAD_REF ?? "";
if (process.argv.includes("--self-test")) {
	process.exit(selfTest());
}
const lane = laneKind(head);
if (!isLane(lane)) process.exit(0);

const base = `origin/${process.env.GITHUB_BASE_REF || "main"}`;
// --no-renames: a rename is a change to both its paths. With rename detection
// on, --name-only lists only the destination, so a `git mv` out of a frozen
// root or another lane's ownership would go unseen (A9's finding on #132).
const changed = execSync(`git diff --name-only --no-renames ${base}...HEAD`)
	.toString()
	.split("\n")
	.filter(Boolean);
const bad =
	lane.sprintLane !== undefined
		? sprintViolations(lane.sprintLane, changed)
		: legacyViolations(lane, changed);
if (bad.length) {
	const agent =
		lane.sprintLane !== undefined
			? `A${lane.sprintLane}`
			: (lane.legacyLane ?? lane.detailLane ?? lane.packLane.toUpperCase());
	const manifest =
		lane.sprintLane !== undefined
			? "refactor/SPRINT-KIT.md §3"
			: lane.detailLane
				? "docs/map-detail-round/map-detail-pack/orchestrator/OWNERSHIP-MANIFEST-DETAIL.md"
				: "orchestrator/OWNERSHIP-MANIFEST.md";
	console.error(
		`Agent ${agent} (${head}) may not change (ownership: ${manifest}, base ${base}):\n${bad.join("\n")}`,
	);
	process.exit(1);
}
