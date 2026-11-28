---
plan_version: 1
batch: p4-seedling-research
title: "Seedling fixes and the research notes: the seedling worktree and absolute-path mints, an authenticated second opinion, the delivery baseline and test reliability notes, then the design map pilot on Orbit's own record"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p4-seedling-research/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p4-seedling-research-unit-{unit}"
  branch: "feat/p4-seedling-research-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 6
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: a-live-seedling-loses
    title: "A live seedling loses its untouched backlog worktree to another process's wt clean before it mints anything"
    scope:
      tasks: [BF-MV66MYOAB4XK]
    acceptance:
      - "Every acceptance criterion of BF-MV66MYOAB4XK holds and its check commands pass."
      - "BF-MV66MYOAB4XK is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: a-seedling-mint-on
    title: "A seedling mint on Orbit's own backlog writes the idea note's absolute home path into origin, which the scan refuses"
    scope:
      tasks: [BF-MV66QPSC224T]
    acceptance:
      - "Every acceptance criterion of BF-MV66QPSC224T holds and its check commands pass."
      - "BF-MV66QPSC224T is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: let-a-seedling-obtain
    title: "Let a seedling obtain an authenticated second opinion without exposing credentials"
    scope:
      tasks: [NF-MV64MQQ8N2H1]
    acceptance:
      - "Every acceptance criterion of NF-MV64MQQ8N2H1 holds and its check commands pass."
      - "NF-MV64MQQ8N2H1 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "No test or check sends a request to a real provider: the second opinion is exercised against a stub, in a temporary HOME."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: delivery-baseline-from-the
    title: "Delivery baseline from the programs that have run: cost per accepted unit, CI attempts per pull request, first-pass share, time between units and the flake share"
    scope:
      tasks: [RS-MV6CIPWHJBYB]
    acceptance:
      - "Every acceptance criterion of RS-MV6CIPWHJBYB holds and its check commands pass."
      - "RS-MV6CIPWHJBYB is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: test-reliability-and-hermeticity
    title: "Test reliability and hermeticity: the cost of a flake in CI minutes and agent tokens, why the suite slows under a live session, and the isolation rules that would end the class"
    scope:
      tasks: [RS-MV6CIQ15LUIL]
    acceptance:
      - "Every acceptance criterion of RS-MV6CIQ15LUIL holds and its check commands pass."
      - "RS-MV6CIQ15LUIL is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: pilot-the-design-map
    title: "Pilot the design map on Orbit's own record: twelve hand-authored entries from the bug and decision record, a retrospective eval with sound controls, and a direct Q&A probe measured against the delivery baseline"
    scope:
      tasks: [NF-MV66KDY2QYDS]
    acceptance:
      - "Every acceptance criterion of NF-MV66KDY2QYDS holds and its check commands pass."
      - "NF-MV66KDY2QYDS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pilot's entries are written under docs/ or the ideas folder the task names, never under a home folder path, and tests/scan.test.mjs stays green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p4-seedling-research

Stage `seedling-research` of program 2026-10-13-1 (batches/2026-10-13-1/PROGRAM.md). 6 units, one task each, in dependency order, on Codex `gpt-6.1-sol`, with `agent_minutes` 90: four units of program 2026-10-11-3 reached the 60-minute cap with their pull request already green. Handover stays at 60% because the standing grant caps it there. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is the task's suite-green criterion, which CI repeats, so a unit no longer runs the suite twice on a loaded box.
