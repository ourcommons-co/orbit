---
plan_version: 1
batch: p5-pipeline
title: "Pipeline: the member boundary gate race, the open-PR claim on a unit's own pull request, handing over once the pull request is queued, then the time-cap recovery that the queued handover may supersede"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p5-pipeline/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p5-pipeline-unit-{unit}"
  branch: "feat/p5-pipeline-unit-{unit}"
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
  - id: member-boundary-gate-race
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
  - id: own-open-pr-claim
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
  - id: handover-at-queue
    title: "Hand over once the unit's pull request is queued, so the lane runs the next unit through the landing wait"
    scope:
      tasks: [NF-MV6MG0V3W85G]
    acceptance:
      - "Every acceptance criterion of NF-MV6MG0V3W85G holds and its check commands pass."
      - "NF-MV6MG0V3W85G is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: time-cap-recovery
    title: "Recover a Codex unit that reaches its time cap while its pull request waits for CI"
    scope:
      tasks: [BF-MV552KQA5NE6]
    acceptance:
      - "Every acceptance criterion of BF-MV552KQA5NE6 holds and its check commands pass; or the task is closed as superseded, only with evidence recorded in its body as an agent decision that the time-cap-during-CI case is unreachable on every path the landed handover-at-queue (NF-MV6MG0V3W85G, the unit before) keeps: a base without required checks, where the MERGED wait stays, and an overlapping or dependent successor."
      - "BF-MV552KQA5NE6 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p5-pipeline

Stage `pipeline` of program 2026-10-15-1 (batches/2026-10-15-1/PROGRAM.md). 4 units, one task each, on Codex `gpt-6.1-sol` with `agent_minutes` 90. The order is the planner note's: the member-boundary gate race in chain/run.mjs (BF-MV6A8E55ZZS4) and the open-PR claim rule in chain/program-claims.mjs (BF-MV5ILF35PXD3) first, so pipelining builds on a coherent gate read and a settled claim rule; then pipelining itself (NF-MV6MG0V3W85G), which reworks that gate and makes an open, queued own pull request routine; then BF-MV552KQA5NE6, which edits the same AGENT.md handover paragraph and the `agent-time-limit` branch of chain/run.mjs, and whose first step is to re-check its premise against the landed pipelining: only if handover-at-queue makes the time-cap-during-CI case unreachable on every path it keeps (a base without required checks keeps the MERGED wait, as Orbit's `main` does today; an overlapping or dependent successor waits) does it close as superseded with that evidence; otherwise its criteria are met in full. The plan's checks are the fast guards; each task's suite-green criterion is the one full `npm test`, which CI repeats. Handover stays at 60%, the standing grant's cap.
