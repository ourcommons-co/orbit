---
plan_version: 1
batch: p4-program-chain
title: "The waiter research note, then chaining programs durably so the next program starts when this one ends"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p4-program-chain/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p4-program-chain-unit-{unit}"
  branch: "feat/p4-program-chain-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 2
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: should-program-wake-reinstall
    title: "Should program wake reinstall the waiter instead of launching a boundary session while the run is live"
    scope:
      tasks: [RS-MV5XYQXD91FS]
    acceptance:
      - "Every acceptance criterion of RS-MV5XYQXD91FS holds and its check commands pass."
      - "RS-MV5XYQXD91FS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: chain-programs-durably-start
    title: "Chain programs durably: start the next program when this one ends, under the same grant and caps"
    scope:
      tasks: [NF-MV5XYNR84HIN]
    acceptance:
      - "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass."
      - "NF-MV5XYNR84HIN is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "Chaining is proved only on fixture programs in a temporary HOME: no test starts, stops or wakes a real program under .orbit/programs."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p4-program-chain

Stage `program-chain` of program 2026-10-13-1 (batches/2026-10-13-1/PROGRAM.md). 2 units, one task each, in dependency order, on Codex `gpt-6.1-sol`, with `agent_minutes` 90: four units of program 2026-10-11-3 reached the 60-minute cap with their pull request already green. Handover stays at 60% because the standing grant caps it there. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is the task's suite-green criterion, which CI repeats, so a unit no longer runs the suite twice on a loaded box.
