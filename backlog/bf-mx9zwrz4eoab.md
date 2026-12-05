---
id: BF-MX9ZWRZ4EOAB
title: Propagate active project yolo state into Antigravity headless XDG_STATE_HOME and land CH-MX9ZG4WZ95JX
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "When yolo is enabled for the main checkout in the caller environment, launchPlan in lib/antigravity-adapter.mjs seeds <runDir>/state/orbit/yolo.json for that main checkout only so autonomy(worktree, { env: plan.env, home: plan.env.HOME }) returns yolo: true (and leaves yolo: false when disabled), verified by a named test in tests/antigravity-adapter.test.mjs; and CH-MX9ZG4WZ95JX AC1 passes with status: DONE."
    check:
      command: 'node --test tests/antigravity-adapter.test.mjs && grep -q "^status: DONE$" backlog/ch-mx9zg4wz95jx.md && grep -q "BF-MWUB8O0GFVBJ" backlog/en-mx9zg5f7a8du.md && node ops/backlog_cli.mjs lint'
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: path
      ref: plugin/lib/autonomy.mjs
    - kind: path
      ref: tests/antigravity-adapter.test.mjs
    - kind: path
      ref: backlog/ch-mx9zg4wz95jx.md
  outputs:
    - kind: path
      ref: lib/antigravity-adapter.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/antigravity-adapter.test.mjs
      ac:
        - AC1
    - kind: path
      ref: backlog/ch-mx9zg4wz95jx.md
      ac:
        - AC1
  effects:
    writes:
      - lib/antigravity-adapter.mjs
      - tests/antigravity-adapter.test.mjs
      - docs/PROVIDERS.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: small
---

Live dispatch of CH-MX9ZG4WZ95JX to gemini-4-hydrogen-low (google-sub) completed all 15 edits and committed 869507e, then stopped without pushing or opening a PR because `orbit yolo rules` printed nothing inside the worker.

Root cause: `launchPlan` in `lib/antigravity-adapter.mjs:265` sets `childEnv.XDG_STATE_HOME = path.join(runDir, "state")` while `HOME` is `workerHome`. `autonomy()` in `plugin/lib/autonomy.mjs` reads `$XDG_STATE_HOME/orbit/yolo.json`, which does not exist in `<runDir>/state/orbit/`, so both the Antigravity SessionStart hook and `orbit yolo rules` inside every headless Gemini worker observe `yolo: false` even though unattended Antigravity dispatch requires yolo.

1. In `lib/antigravity-adapter.mjs` (`launchPlan`, when `runDir` is provided), read the operator environment's yolo switch for `mainCheckout(cwd)` (`readSwitch(env, env.HOME)[main]`); when present, write `{ [main]: entry }` to `path.join(runDir, "state", "orbit", "yolo.json")` (preserving isolation of all other operator state files). Add a named regression test in `tests/antigravity-adapter.test.mjs` proving that with yolo enabled for the checkout in `env.HOME`, `autonomy(worktree, { env: plan.env, home: plan.env.HOME })` returns `yolo: true`.
2. Cherry-pick commit `869507e` (`git cherry-pick 869507e`, the already-verified 15-file Wave 9 serialization commit from `CH-MX9ZG4WZ95JX` — do NOT cd into its worktree) onto this branch so `CH-MX9ZG4WZ95JX` lands and closes `DONE` in this same PR, and add a `changelog.d/` fragment.
