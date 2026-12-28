import { execSync } from "node:child_process";
const own = {
  A: [""],
  B: ["scripts/data/","config/","public/data/"],
  C: ["src/map/","src/layers/"],
  D: ["src/design/","src/features/","src/i18n/"],
  E: ["content/"],
};
const lane = /^lane\/([A-E])/.exec(process.env.GITHUB_HEAD_REF ?? "")?.[1];
if (!lane) process.exit(0);
const bad = execSync("git diff --name-only origin/main...HEAD").toString().split("\n")
  .filter((f) => f && f !== `docs/progress/${lane}.md` && !own[lane].some((p) => f.startsWith(p)));
if (bad.length) { console.error(`Agent ${lane} may not change:\n${bad.join("\n")}`); process.exit(1); }
