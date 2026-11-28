---
plan_version: 1
batch: p3-socrates-einstein-2
title: "Socrates: the provider research, the rename, profiles and their comparison; then Einstein: the run, its schedule and its Ops row"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p3-socrates-einstein-2/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p3-socrates-einstein-2-unit-{unit}"
  branch: "feat/p3-socrates-einstein-2-unit-{unit}"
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
  - id: socrates-research-an-open
    title: "Socrates: research an open-weight model as its provider, trained on the operator's own data"
    scope:
      tasks: [RS-MV3HHV8ZFTH5]
    acceptance:
      - "Every acceptance criterion of RS-MV3HHV8ZFTH5 holds and its check commands pass."
      - "RS-MV3HHV8ZFTH5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: run-the-second-opinion
    title: "Run the second opinion on triggers: from inside a seedling, and on a program file before it lands"
    scope:
      tasks: [EN-MV3G8R5VERFG]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8R5VERFG holds and its check commands pass."
      - "EN-MV3G8R5VERFG is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: socrates-rename-the-second
    title: "Socrates: rename the second opinion and review_once to Socrates"
    scope:
      tasks: [EN-MV3GIZSVRK3O]
    acceptance:
      - "Every acceptance criterion of EN-MV3GIZSVRK3O holds and its check commands pass."
      - "EN-MV3GIZSVRK3O is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: socrates-profiles-the-operator
    title: "Socrates: profiles the operator shapes, with practices, worked examples, skills, corpus and model"
    scope:
      tasks: [NF-MV3HDH37V1T5]
    acceptance:
      - "Every acceptance criterion of NF-MV3HDH37V1T5 holds and its check commands pass."
      - "NF-MV3HDH37V1T5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: socrates-compare-profiles-on
    title: "Socrates: compare profiles on a fixture set of notes with planted flaws"
    scope:
      tasks: [NF-MV3HDH7EKTWV]
    acceptance:
      - "Every acceptance criterion of NF-MV3HDH7EKTWV holds and its check commands pass."
      - "NF-MV3HDH7EKTWV is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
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

# p3-socrates-einstein-2

Stage `socrates-einstein-2` of program 2026-10-11-3 (batches/2026-10-11-3/PROGRAM.md), inserted by the 2026-10-12 re-plan
with `replaces: socrates-einstein`: that stage's seven units plus EN-MV3G8R5VERFG as unit 2, before EN-MV3GIZSVRK3O,
which depends on it. 8 units, one task each, in dependency order, on Codex `gpt-6.1-sol`.
