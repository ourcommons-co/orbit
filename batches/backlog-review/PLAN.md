---
plan_version: 1
batch: backlog-review
title: "Land the four feature tasks the backlog-features run left undone"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/backlog-review/CURSOR.md
workspace:
  worktree: ".claude/worktrees/backlog-review-unit-{unit}"
  branch: "feat/backlog-review-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 4
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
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

# Backlog review

The four open feature tasks on Orbit's backlog, one per unit: what the backlog-features run left undone (it stopped
on a red `main` after unit 3). The whole-codebase review (T-MUV6AP7JOOFN) landed separately in #20, so the later
units build on its fixes (locked state writes, the static-safety test, R-numbered hardening).

## Order and traps

- Unit 1 (/unblock) adds new surfaces and leaves the run's own tooling alone. It changes
  `.github/workflows/test.yml` so a PR touching only `backlog/` skips the heavy matrix. Every unit's PR changes
  code, so it still runs the full matrix. Do not loosen that path filter to make a PR pass. The workflow now also
  has an isolated token-pane performance step (ORBIT_PERF_CHECK); keep it.
- `tests/static-safety.test.mjs` (from #20) fails on `execSync`, `exec(` or `shell: true` in any .mjs outside
  tests/ without a same-line allow comment, and shellchecks every discovered shell file. New code in every unit
  must pass it.
- Units 2, 3 and 4 all change `ops/backlog_cli.mjs` (rowOf, lint, the mint brief) and `ops/backlog_view.mjs`,
  which the run itself uses. Each rebases on the last and stays backward compatible (BACKLOG-UNIT.md, Traps):
  - Unit 2 adds the `unblock` field, unit 3 `type`, unit 4 `kind` and `covers`. Keep the names distinct.
  - Unit 3 widens the task-id pattern in `chain/plan-check.mjs`, `chain/run.mjs` and the ops scripts. Existing
    `T-` ids, this plan's included, must still parse.
  - Unit 4 makes lint require `kind` and `covers` on every open task. Its AC5 tags the tasks still open then
    (itself at least) in the same PR, so lint stays clean afterwards. Say in the cursor what changed.
