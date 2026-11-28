---
plan_version: 1
batch: p3-socrates-einstein-3
title: "Socrates: the provider research, the rename, profiles and their comparison; then Einstein: the run, its schedule and its Ops row"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p3-socrates-einstein-3/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p3-socrates-einstein-3-unit-{unit}"
  branch: "feat/p3-socrates-einstein-3-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 3
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: einstein-add-orbit-einstein
    title: "Einstein: add orbit einstein run, a headless sandboxed run that finds problems and suggests solutions, on demand"
    scope:
      tasks: [NF-MV3GIZXE2PNQ]
    acceptance:
      - "Every acceptance criterion of NF-MV3GIZXE2PNQ holds and its check commands pass."
      - "NF-MV3GIZXE2PNQ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: einstein-schedule-runs-with
    title: "Einstein: schedule runs with launchd or cron, gated on headroom and unqualified-proposal backpressure"
    scope:
      tasks: [NF-MV3GJ06DWUC9]
    acceptance:
      - "Every acceptance criterion of NF-MV3GJ06DWUC9 holds and its check commands pass."
      - "NF-MV3GJ06DWUC9 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: einstein-add-the-einstein
    title: "Einstein: add the EINSTEIN Ops row, run now, and qualify a run's proposals into the backlog with an einstein origin"
    scope:
      tasks: [NF-MV3GJ01WXBJB]
    acceptance:
      - "Every acceptance criterion of NF-MV3GJ01WXBJB holds and its check commands pass."
      - "NF-MV3GJ01WXBJB is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

# p3-socrates-einstein-3

Stage `socrates-einstein-3` of program 2026-10-11-3 (batches/2026-10-11-3/PROGRAM.md), inserted by the 2026-10-13
tasks-left re-plan with `replaces: socrates-einstein-2`: the three Einstein tasks that stage left unfinished, in
dependency order (NF-MV3GIZXE2PNQ first; NF-MV3GJ06DWUC9 and NF-MV3GJ01WXBJB depend on it). 3 units, one task each,
on Codex `gpt-6.1-sol`.
