---
plan_version: 1
batch: dry-run-fixture-b
title: "Two-unit dry-run fixture for run.test.mjs"
cursor:
  path: plans/two-unit-b/CURSOR.md
workspace:
  worktree: ".worktrees/dry-unit-{unit}"
  branch: "chore/dry-unit-{unit}"
authorisation:
  merge: none
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 5
  wall_clock_hours: 1
  budget_usd_per_agent: 1
handover:
  pct: 60
units:
  - id: first
    title: "First fixture unit"
    scope:
      pool: "nothing: the dry agent does no unit work"
    acceptance:
      - "the dry agent logs unit-start and unit-end"
  - id: second
    title: "Second fixture unit"
    scope:
      pool: "nothing: the dry agent does no unit work"
    acceptance:
      - "the dry agent stops with plan-complete and logs a summary"
---

# Two-unit dry-run fixture

This plan exists for `tests/run.test.mjs`. Its body is the unit brief, as a
new batch's plan body would be.

## A unit of this batch

There is no unit work. `launch-agent.sh --dry-run` starts `dry-agent.mjs`, which performs
the agent brief's chain duties through `run.mjs` and nothing else. The cursor file above is
never written.
