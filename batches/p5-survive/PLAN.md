---
plan_version: 1
batch: p5-survive
title: "Survive: the headless supervisor and boundary sessions wait in the foreground, program stop drains a dead lease, the reason string the docs name, and the wake-on-live-run research"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p5-survive/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p5-survive-unit-{unit}"
  branch: "feat/p5-survive-unit-{unit}"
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
  - id: supervisor-exited-naming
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
  - id: headless-supervisor-foreground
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
  - id: headless-boundary-foreground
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
  - id: stop-drains-dead-lease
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
  - id: wake-on-live-run-research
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
---

# p5-survive

Stage `survive` of program 2026-10-15-1 (batches/2026-10-15-1/PROGRAM.md). 5 units, one task each, on Codex `gpt-6.1-sol` with `agent_minutes` 90. The order is the planner note's: the reason-string docs fix (DO-MV5Y9CQNO7TY) before the supervisor fix that shares its docs and tests (BF-MV5XYLMUIW82), then the boundary session's twin of that fix (BF-MV6M3S1L7B6R, one wording for both briefs), then `program stop` draining a dead lease (BF-MV5XYMOPTC68), and last the research on `wake` with a live run (RS-MV5XYQXD91FS), whose answer about `needsSession` is an input to the pipelining and code-side acceptance stages. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is each task's suite-green criterion, which CI repeats. Handover stays at 60%, the standing grant's cap.
