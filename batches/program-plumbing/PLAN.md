---
plan_version: 1
batch: program-plumbing
title: "Land the plumbing wave and prerequisites for the program layer"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/program-plumbing/CURSOR.md
workspace:
  worktree: ".claude/worktrees/program-plumbing-unit-{unit}"
  branch: "feat/program-plumbing-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 8
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: ci-concurrency
    title: "Add CI concurrency groups, merge-group runs and job-level gating"
    scope:
      tasks: [CH-MUWD1FBW2C4T]
    acceptance:
      - "Every acceptance criterion of CH-MUWD1FBW2C4T holds and its check commands pass."
      - "CH-MUWD1FBW2C4T is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: in-plan-deps
    title: "Count an in-plan dependency as satisfiable in the pre-flight"
    scope:
      tasks: [BF-MUW7DNER6ZD4]
    acceptance:
      - "Every acceptance criterion of BF-MUW7DNER6ZD4 holds and its check commands pass."
      - "BF-MUW7DNER6ZD4 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: unit-usage
    title: "Record each unit's tokens and cost in the run log"
    scope:
      tasks: [EN-MUW7DO14XE9G]
    acceptance:
      - "Every acceptance criterion of EN-MUW7DO14XE9G holds and its check commands pass."
      - "EN-MUW7DO14XE9G is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: usage-limit-hold
    title: "Stop a run on a usage-limit error and hold until the reset"
    scope:
      tasks: [EN-MUWD1DGMSJ59]
    acceptance:
      - "Every acceptance criterion of EN-MUWD1DGMSJ59 holds and its check commands pass."
      - "EN-MUWD1DGMSJ59 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: agent-caps
    title: "Cap a chain agent's helpers at launch and clean up through wt clean"
    scope:
      tasks: [EN-MUWD1E2YILKY]
    acceptance:
      - "Every acceptance criterion of EN-MUWD1E2YILKY holds and its check commands pass."
      - "EN-MUWD1E2YILKY is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: headroom
    title: "Add orbit chain headroom and gate the pre-flight on it"
    scope:
      tasks: [NF-MUWD1EPKOHSO]
    acceptance:
      - "Every acceptance criterion of NF-MUWD1EPKOHSO holds and its check commands pass."
      - "NF-MUWD1EPKOHSO is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: route-classes
    title: "Classify a routed task as product, ops or irreversible"
    scope:
      tasks: [EN-MUW7DON3DVAS]
    acceptance:
      - "Every acceptance criterion of EN-MUW7DON3DVAS holds and its check commands pass."
      - "EN-MUW7DON3DVAS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: check-polling
    title: "Poll pull-request checks slowly and cap re-entries at two"
    scope:
      tasks: [EN-MUWD1CUEOUW5]
    acceptance:
      - "Every acceptance criterion of EN-MUWD1CUEOUW5 holds and its check commands pass."
      - "EN-MUWD1CUEOUW5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

# Program plumbing

The wave of small engine, CI and brief changes the program layer (AR-MUW7E24G3OEG) waits on, through
DO-MUW8WRA5FLE3: one task per unit, in this order. The RS- research tasks are out of scope; BACKLOG dispatches them
separately.

## Why this order

- Unit 1 (CI concurrency) goes first, so each later unit's push cancels its own superseded CI run.
- The engine changes (units 2 to 6) come before the brief changes (units 7 and 8). A live run uses the installed
  copy's engine, but each agent reads the briefs from the freshly pulled base.
- Units that share a file are ordered so each later one rebases over the earlier: `chain/ready.mjs` (2, then 6),
  `chain/run.mjs` (3, then 4), `plugin/lib/config.mjs` (5, then 6), `chain/briefs/AGENT.md` (2, 3, 7, 8),
  `chain/briefs/SUPERVISOR.md` (4, then 5), `plugin/lib/autonomy.mjs` (7, then 8).

## Traps

- Every brief carries a yolo pointer line that tests/yolo-briefs.test.mjs pins. A unit that edits a brief keeps it.
- Units 2, 3, 7 and 8 change briefs that the run's later agents read. Keep every change additive, and say in the
  cursor what changed.
- Unit 7 also changes the backlog CLI and its task format (an optional `route` field and a `route` command), which
  the run itself uses. Keep it backward compatible: a row without `route` lints and renders as it does today.
- Unit 5 reuses `wt clean` (`_wt_clean` in ops/agents.zsh) and the lock rules in plugin/lib/worktree-owner.mjs. It
  must not write a second clean-up.
- Unit 6 reuses the readers in ops/tokens.mjs (`githubLimits`, `claudePlan`) rather than adding a second cache.
- Unit 8 edits `yoloRules` in plugin/lib/autonomy.mjs as well as the briefs, so the two texts agree on
  sixty-second polling and two rounds.
- A new runtime file (units 3, 4 and 6 add some) needs rows in tests/fixtures/review-coverage.json and
  docs/REVIEW.md, or CI fails.
- Do not take a task BACKLOG has dispatched elsewhere. Check at every refresh, and drop it if it has an open pull
  request or a worktree not of this run.
