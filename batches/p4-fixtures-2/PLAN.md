---
plan_version: 1
batch: p4-fixtures-2
title: "The remaining fixture and guard fixes: style output piped to a file, the two long-path brief tests, the launcher guard pgrep error and the member boundary directive race"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p4-fixtures-2/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p4-fixtures-2-unit-{unit}"
  branch: "feat/p4-fixtures-2-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 5
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: ops-style-mjs-colours
    title: "ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set"
    scope:
      tasks: [BF-MV60OAWALZ9T]
    acceptance:
      - "Every acceptance criterion of BF-MV60OAWALZ9T holds and its check commands pass."
      - "BF-MV60OAWALZ9T is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: program-brief-length-test
    title: "Program brief length test fails in a checkout with a long path"
    scope:
      tasks: [BF-MV4TRZX0YARL]
    acceptance:
      - "Every acceptance criterion of BF-MV4TRZX0YARL holds and its check commands pass."
      - "BF-MV4TRZX0YARL is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: program-brief-length-cap
    title: "program-brief length cap counts the checkout path, so the test fails in a worktree with a long branch name"
    scope:
      tasks: [BF-MV61L4CHCQKC]
    acceptance:
      - "Every acceptance criterion of BF-MV61L4CHCQKC holds and its check commands pass."
      - "BF-MV61L4CHCQKC is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: investigate-the-intermittent-pgrep
    title: "Investigate the intermittent pgrep internal error in the launcher guard fixture"
    scope:
      tasks: [T-MV46V1SL0M3S]
    acceptance:
      - "Every acceptance criterion of T-MV46V1SL0M3S holds and its check commands pass."
      - "T-MV46V1SL0M3S is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The guard's pgrep call is pinned by a test that runs it under LC_ALL=C and under a UTF-8 locale with a non-ASCII argument list."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: keep-member-boundary-directives
    title: "Keep member boundary directives consistent with boundary consideration"
    scope:
      tasks: [BF-MV6A8E55ZZS4]
    acceptance:
      - "Every acceptance criterion of BF-MV6A8E55ZZS4 holds and its check commands pass."
      - "BF-MV6A8E55ZZS4 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p4-fixtures-2

Stage `fixtures-2` of program 2026-10-13-1 (batches/2026-10-13-1/PROGRAM.md). 5 units, one task each, in dependency order, on Codex `gpt-6.1-sol`, with `agent_minutes` 90: four units of program 2026-10-11-3 reached the 60-minute cap with their pull request already green. Handover stays at 60% because the standing grant caps it there. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is the task's suite-green criterion, which CI repeats, so a unit no longer runs the suite twice on a loaded box.
