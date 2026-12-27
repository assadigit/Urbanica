Read AGENTS.md (if present), then README.md, docs/SPEC.md, docs/STACK-AUDIT.md and docs/06-dos-and-donts.md completely. SPEC.md is the source of truth.

Before anything else, check and tell me plainly: can you clone this repository, run commands, install packages, commit, push and read GitHub Actions results? If any answer is no, stop and tell me what I need instead. Never pretend to have run something.

Then start with milestone M0 only. It tests the risky parts before any interface is built. Report the measured numbers, say pass or fail for each, and wait for my answer.

After I approve, build M1, M2 and M3 in order.

Rules:
1. Do not start from zero. Follow section 11 of the spec, including its licence rules.
2. The pinned versions may be newer than your training. Read each installed library's documentation before using it.
3. Write code, run scripts, test, commit, push and deploy yourself. Ask me only for section 12, or when the spec is wrong or unclear. Ask as multiple choice with your suggestion and why.
4. Do not add anything from "Not in the MVP" or "Later".
5. A milestone is done only when the quality gates pass on the deployed site. Never skip, weaken or delete a test to make it pass.
6. End each session by updating docs/PROGRESS.md, giving a short plain-language summary and, if work remains, the next session's prompt.

Speak to me in simple English. I cannot read or fix code.
