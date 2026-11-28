---
plan_version: 1
batch: backlog-features
title: "Land the seven ready feature tasks on Orbit's backlog"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/backlog-features/CURSOR.md
workspace:
  worktree: ".claude/worktrees/backlog-features-unit-{unit}"
  branch: "feat/backlog-features-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 7
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: handoff
    title: "Add /handoff: carry a session's handoff across /clear"
    scope:
      tasks: [T-MUV5FVRFPVAZ]
    acceptance:
      - "Every acceptance criterion of T-MUV5FVRFPVAZ holds and its check commands pass."
      - "T-MUV5FVRFPVAZ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: tokens-row
    title: "Add a TOKENS row to the Ops menu"
    scope:
      tasks: [T-MUV5GNL196VU]
    acceptance:
      - "Every acceptance criterion of T-MUV5GNL196VU holds and its check commands pass."
      - "T-MUV5GNL196VU is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: brainstorm-mints
    title: "Let a brainstorm mint and edit backlog tasks"
    scope:
      tasks: [T-MUV5TS985YMO]
    acceptance:
      - "Every acceptance criterion of T-MUV5TS985YMO holds and its check commands pass."
      - "T-MUV5TS985YMO is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: unblock
    title: "Add /unblock: a ranked Q&A for what holds the backlog back"
    scope:
      tasks: [T-MUV5RY7D8T3N]
    acceptance:
      - "Every acceptance criterion of T-MUV5RY7D8T3N holds and its check commands pass."
      - "T-MUV5RY7D8T3N is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: blocker-map
    title: "Map blockers by impact and unblock effort"
    scope:
      tasks: [T-MUV5KYG5H3L3]
    acceptance:
      - "Every acceptance criterion of T-MUV5KYG5H3L3 holds and its check commands pass."
      - "T-MUV5KYG5H3L3 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: type-prefix
    title: "Prefix task ids with their work type"
    scope:
      tasks: [T-MUV5SC56O328]
    acceptance:
      - "Every acceptance criterion of T-MUV5SC56O328 holds and its check commands pass."
      - "T-MUV5SC56O328 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: kind-templates
    title: "Add enforced task-kind templates for minting and dispatch"
    scope:
      tasks: [T-MUV5TF88XFS5]
    acceptance:
      - "Every acceptance criterion of T-MUV5TF88XFS5 holds and its check commands pass."
      - "T-MUV5TF88XFS5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

# Backlog features

The seven READY feature tasks on Orbit's own backlog, one task per unit. The two review tasks are left out:
T-MUV69RE5XV3X is meant for Codex, and T-MUV6AP7JOOFN (the security review) waits for a later batch so it can
review this code once it has landed.

## Order and traps

- Units 1 to 4 add new surfaces and leave the run's own tooling alone. They run first.
- Units 1 and 4 both edit `plugin/.claude-plugin/plugin.json`'s description and README.md. Unit 4 adds to what
  unit 1 wrote; it does not replace it.
- Units 2 and 3 both edit docs/OPS-MENU.md. Unit 2 renumbers the menu rows (TOKENS becomes row 11 and NOT LANDED
  row 12), so later units go by the numbering on `main`.
- Unit 4 changes `.github/workflows/test.yml` so that a PR touching only `backlog/` skips the heavy matrix. Each
  unit's own PR changes code, so it still runs the full matrix. Do not loosen that path filter to make a PR pass.
- Units 5, 6 and 7 all change `ops/backlog_cli.mjs` (rowOf, lint, the mint brief) and `ops/backlog_view.mjs`,
  which the run itself uses. Each one rebases on the last. Keep each one backward compatible (BACKLOG-UNIT.md,
  Traps):
  - Unit 6 widens the task-id pattern in `chain/plan-check.mjs` and `chain/run.mjs`. Existing `T-` ids, this
    plan's ids included, must still parse.
  - Unit 7 makes lint require `kind` and `covers` on every open task. Its AC5 tags the tasks still open at that
    point (the two reviews and itself) in the same PR, so lint stays clean for the next run. Say in the cursor
    what changed.
- Unit 7 keeps the field names that units 5 and 6 add (`unblock` and `type`) separate from its own (`kind`).
