---
id: BF-MX9ZWRZ4EOAB
title: Propagate active project yolo state into Antigravity headless XDG_STATE_HOME and land CH-MX9ZG4WZ95JX
type: BF
status: DONE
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
    done: true
    covers: regression-test
    text: "When yolo is enabled for the main checkout in the caller environment, launchPlan in lib/antigravity-adapter.mjs seeds the worker home's yolo switch (<workerHome>/.config/orbit/yolo.json, where the worker's autonomy() reads it) with that main checkout's entry only so autonomy(worktree, { env: plan.env, home: plan.env.HOME }) returns yolo: true (and leaves yolo: false when disabled), verified by a named test in tests/antigravity-adapter.test.mjs; and CH-MX9ZG4WZ95JX AC1 passes with status: DONE."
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.853251, session: ceb797f4-395a-461e-9e7c-2576c10d7969, usage: { input: 74, cache_creation: 97498, cache_read: 3197755, output: 21671 }, context_pct: 11.1 }
---

Live dispatch of CH-MX9ZG4WZ95JX to gemini-4-hydrogen-low (google-sub) completed all 15 edits and committed 869507e, then stopped without pushing or opening a PR because `orbit yolo rules` printed nothing inside the worker.

Root cause: `launchPlan` in `lib/antigravity-adapter.mjs:265` sets `childEnv.XDG_STATE_HOME = path.join(runDir, "state")` while `HOME` is `workerHome`. `autonomy()` in `plugin/lib/autonomy.mjs` reads `$XDG_STATE_HOME/orbit/yolo.json`, which does not exist in `<runDir>/state/orbit/`, so both the Antigravity SessionStart hook and `orbit yolo rules` inside every headless Gemini worker observe `yolo: false` even though unattended Antigravity dispatch requires yolo.

1. In `lib/antigravity-adapter.mjs` (`launchPlan`, when `runDir` is provided), read the operator environment's yolo switch for `mainCheckout(cwd)` (`readSwitch(env, env.HOME)[main]`); when present, write `{ [main]: entry }` to `path.join(runDir, "state", "orbit", "yolo.json")` (preserving isolation of all other operator state files). Add a named regression test in `tests/antigravity-adapter.test.mjs` proving that with yolo enabled for the checkout in `env.HOME`, `autonomy(worktree, { env: plan.env, home: plan.env.HOME })` returns `yolo: true`.
2. Cherry-pick commit `869507e` (`git cherry-pick 869507e`, the already-verified 15-file Wave 9 serialization commit from `CH-MX9ZG4WZ95JX` — do NOT cd into its worktree) onto this branch so `CH-MX9ZG4WZ95JX` lands and closes `DONE` in this same PR, and add a `changelog.d/` fragment.

## Root cause (verified 2026-12-05)

Hypothesis as minted: the worker reads `$XDG_STATE_HOME/orbit/yolo.json`, which `launchPlan` points at `<runDir>/state`.
Evidence that would confirm it: `switchFile()` resolves under `XDG_STATE_HOME`. It does not, so the hypothesis was
refuted on the path and re-investigated: `switchFile()` (plugin/lib/autonomy.mjs:31) is `dirname(registryFile())`, and
`registryFile()` (plugin/lib/config.mjs:894) is `$XDG_CONFIG_HOME/orbit/projects`, else `$HOME/.config/orbit/projects`.
`workerEnv()` (lib/antigravity-adapter.mjs) strips every `XDG_*` variable and sets `HOME` to the worker home, so the
worker's hooks and `orbit yolo rules` read `<workerHome>/.config/orbit/yolo.json`, which nothing ever wrote. The symptom
in the minted text holds (every headless Gemini worker sees yolo off); `XDG_STATE_HOME` plays no part, and seeding
`<runDir>/state/orbit/yolo.json` would have changed nothing.

Reproduction: `node --test --test-name-pattern='R1:' tests/antigravity-adapter.test.mjs` on a98bb15 plus the new tests
only failed both R1 tests with `AssertionError: the worker sees the operator's yolo for this checkout` /
`a malformed worker switch is replaced` (`actual: false, expected: true`). After the fix both pass, with all 30 tests
in the file.

Fix: `carryYoloSwitch()` in lib/antigravity-adapter.mjs, called from `launchPlan` when `runDir` is given (beside
`ensureAntigravityPlugin`, the existing launch-time write into the worker home), copies the operator's switch entry
for `mainCheckout(cwd)` into the worker home's switch under its lock, or removes that entry when the operator's
switch lacks it. No other operator entry or state file is copied. An unreadable switch on either side counts as none.

Siblings: Codex workers keep the operator's HOME (only `CODEX_HOME` moves), and Claude and Mirror launches read the
operator's switch directly, so no other launcher has this gap.

Agent decision (2026-12-05, yolo): seed the worker home's switch (`<workerHome>/.config/orbit/yolo.json`) instead of `<runDir>/state/orbit/yolo.json`, and correct AC1's text to match. Why: autonomy() reads the switch under `XDG_CONFIG_HOME`/`HOME/.config`, never `XDG_STATE_HOME`, so the minted path could not make the worker see yolo; the check command is unchanged. Alternatives: seed `<runDir>/state/orbit/yolo.json` as minted (rejected: the worker never reads it, so the bug stays); point the worker's `XDG_CONFIG_HOME` at a per-run folder and seed it there (rejected: also moves every XDG-config read of agy and its children, untested against agy's own sign-in and config).
Agent decision (2026-12-05, yolo): merge only this checkout's entry into the worker home's switch (add or remove it) rather than overwrite the file with `{ [main]: entry }`. Why: the worker home is shared by every project's Gemini dispatch, so an overwrite would switch yolo off under a concurrent worker of another project. Alternatives: overwrite with this checkout's entry alone (rejected: breaks concurrent multi-project runs); copy the operator's whole switch (rejected: carries other projects' state the task keeps isolated).
