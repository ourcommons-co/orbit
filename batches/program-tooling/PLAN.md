---
plan_version: 1
batch: program-tooling
title: "Make program runs reliable: test isolation, Codex exit, supervisor ends, admission, counts"
engine:
  provider: codex
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/program-tooling/CURSOR.md
workspace:
  worktree: ".claude/worktrees/program-tooling-unit-{unit}"
  branch: "feat/program-tooling-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 6
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
  agent_minutes: 90
handover:
  pct: 60
units:
  - id: test-env-isolation
    title: "Isolate tests/program.test.mjs from the session's CHAIN_* environment"
    scope:
      tasks: [BF-MUZFXCGZSR2F]
    acceptance:
      - "Every acceptance criterion of BF-MUZFXCGZSR2F holds and its check commands pass."
      - "BF-MUZFXCGZSR2F is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: codex-exit-flake
    title: "Find and fix the intermittent Codex monitor process-exit failure on Linux CI"
    scope:
      tasks: [BF-MUZGL5UNO17J]
    acceptance:
      - "Every acceptance criterion of BF-MUZGL5UNO17J holds and its check commands pass."
      - "BF-MUZGL5UNO17J is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: supervisor-stop
    title: "Write supervisor-stop when a member supervisor exits and settle its real cost"
    scope:
      tasks: [BF-MUZFXCV0UCXG]
    acceptance:
      - "Every acceptance criterion of BF-MUZFXCV0UCXG holds and its check commands pass."
      - "BF-MUZFXCV0UCXG is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: ci-reading-age
    title: "Bound the age of the cached CI reading admission uses"
    scope:
      tasks: [BF-MUZFXD8FC0IW]
    acceptance:
      - "Every acceptance criterion of BF-MUZFXD8FC0IW holds and its check commands pass."
      - "BF-MUZFXD8FC0IW is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: question-counts
    title: "Count questions and answers by via and outcome in program status"
    scope:
      tasks: [EN-MUZFXDNNBUHD]
    acceptance:
      - "Every acceptance criterion of EN-MUZFXDNNBUHD holds and its check commands pass."
      - "EN-MUZFXDNNBUHD is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: docs-review-criteria
    title: "Label heading-only criteria in the docs task template as review items"
    scope:
      tasks: [EN-MUZFXE4Y5PMF]
    acceptance:
      - "Every acceptance criterion of EN-MUZFXE4Y5PMF holds and its check commands pass."
      - "EN-MUZFXE4Y5PMF is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

# program-tooling

The one stage of program 2026-10-08-2: the chain engine, its tests, the supervisor's exit and the mint template,
one unit at a time. Unit 1 first, because every later unit runs `npm test` inside a member session. Unit 2 next,
because these units run on Codex and the flake is in the Codex monitor's exit. Unit 3 makes the run log end
correctly, and unit 4 bounds the admission readings. Units 5 and 6 are small additions.
