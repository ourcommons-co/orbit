---
plan_version: 1
batch: p4-program-runtime
title: "The program gaps the 2026-10-11-3 boundaries hit: the retry blocked by the unit's own open PR, a unit at its time cap with a finished PR, the headless supervisor losing its waiter, a headless boundary that must wait in the foreground, program stop with a dead lease, program ready ignoring the yolo grant, the worktree-owner guard on a continued session, Codex capacity as a transient block, duplicated surfaces errors, and the launch-failed naming"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p4-program-runtime/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p4-program-runtime-unit-{unit}"
  branch: "feat/p4-program-runtime-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: let-a-test-failure
    title: "Let a test-failure retry start while the unit's own pull request is open"
    scope:
      tasks: [BF-MV5ILF35PXD3]
    acceptance:
      - "Every acceptance criterion of BF-MV5ILF35PXD3 holds and its check commands pass."
      - "BF-MV5ILF35PXD3 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: recover-a-codex-unit
    title: "Recover a Codex unit that reaches its time cap while its pull request waits for CI"
    scope:
      tasks: [BF-MV552KQA5NE6]
    acceptance:
      - "Every acceptance criterion of BF-MV552KQA5NE6 holds and its check commands pass."
      - "BF-MV552KQA5NE6 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: a-headless-program-supervisor
    title: "A headless program supervisor exits when its turn ends, losing the waiter it backgrounded"
    scope:
      tasks: [BF-MV5XYLMUIW82]
    acceptance:
      - "Every acceptance criterion of BF-MV5XYLMUIW82 holds and its check commands pass."
      - "BF-MV5XYLMUIW82 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: tell-a-headless-boundary
    title: "Tell a headless boundary session to wait in the foreground and never end its turn before settle"
    scope:
      tasks: [BF-MV6M3S1L7B6R]
    acceptance:
      - "Every acceptance criterion of BF-MV6M3S1L7B6R holds and its check commands pass."
      - "BF-MV6M3S1L7B6R is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: program-stop-leaves-a
    title: "program stop leaves a program non-terminal when its last lease is dead and no waiter is installed"
    scope:
      tasks: [BF-MV5XYMOPTC68]
    acceptance:
      - "Every acceptance criterion of BF-MV5XYMOPTC68 holds and its check commands pass."
      - "BF-MV5XYMOPTC68 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: program-ready-ignores-the
    title: "program ready ignores the yolo grant and blocks every plan outside the standing grant with authorisation-missing"
    scope:
      tasks: [BF-MV5XYH2A7U8P]
    acceptance:
      - "Every acceptance criterion of BF-MV5XYH2A7U8P holds and its check commands pass."
      - "BF-MV5XYH2A7U8P is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: the-worktree-owner-guard
    title: "The worktree-owner guard locks a session continued in a new process out of its own worktree"
    scope:
      tasks: [BF-MV5XYPV4LOSM]
    acceptance:
      - "Every acceptance criterion of BF-MV5XYPV4LOSM holds and its check commands pass."
      - "BF-MV5XYPV4LOSM is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: treat-a-codex-model
    title: "Treat a Codex model-at-capacity failure as a transient vendor block, not a crash"
    scope:
      tasks: [BF-MV6EFCUNNS40]
    acceptance:
      - "Every acceptance criterion of BF-MV6EFCUNNS40 holds and its check commands pass."
      - "BF-MV6EFCUNNS40 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: program-check-reports-a
    title: "program check reports a stage plan's surfaces grammar errors only once the plan is on the base branch"
    scope:
      tasks: [BF-MV5XYJI7UHQK]
    acceptance:
      - "Every acceptance criterion of BF-MV5XYJI7UHQK holds and its check commands pass."
      - "BF-MV5XYJI7UHQK is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: docs-and-tests-name
    title: "docs and tests name the run-ended reason launch-failed: supervisor gone, the code writes supervisor-exited"
    scope:
      tasks: [DO-MV5Y9CQNO7TY]
    acceptance:
      - "Every acceptance criterion of DO-MV5Y9CQNO7TY holds and its check commands pass."
      - "DO-MV5Y9CQNO7TY is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p4-program-runtime

Stage `program-runtime` of program 2026-10-13-1 (batches/2026-10-13-1/PROGRAM.md). 10 units, one task each, in dependency order, on Codex `gpt-6.1-sol`, with `agent_minutes` 90: four units of program 2026-10-11-3 reached the 60-minute cap with their pull request already green. Handover stays at 60% because the standing grant caps it there. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is the task's suite-green criterion, which CI repeats, so a unit no longer runs the suite twice on a loaded box.
