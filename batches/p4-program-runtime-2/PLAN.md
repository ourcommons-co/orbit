---
plan_version: 1
batch: p4-program-runtime-2
title: "Program runtime features: the surfaces grammar's dynamic route segment and shared-surface class, the CLI version on agent-launched, the operator intervention event, supervisor and boundary overhead in the forecast, Codex token usage in the session log, the report path redaction, and handing over once the pull request is queued"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p4-program-runtime-2/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p4-program-runtime-2-unit-{unit}"
  branch: "feat/p4-program-runtime-2-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 8
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: let-the-surfaces-grammar
    title: "Let the surfaces grammar name a route module with a dynamic segment"
    scope:
      tasks: [EN-MV5XYKLJ9AE8]
    acceptance:
      - "Every acceptance criterion of EN-MV5XYKLJ9AE8 holds and its check commands pass."
      - "EN-MV5XYKLJ9AE8 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: a-shared-surface-class
    title: "A shared-surface class exempt from lane disjointness, so a clean stage can widen past one lane"
    scope:
      tasks: [EN-MV5XYOVRE0ZZ]
    acceptance:
      - "Every acceptance criterion of EN-MV5XYOVRE0ZZ holds and its check commands pass."
      - "EN-MV5XYOVRE0ZZ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: record-the-cli-version
    title: "Record the CLI version on agent-launched"
    scope:
      tasks: [EN-MV6CIQ5VHRPR]
    acceptance:
      - "Every acceptance criterion of EN-MV6CIQ5VHRPR holds and its check commands pass."
      - "EN-MV6CIQ5VHRPR is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: an-intervention-event-the
    title: "An intervention event the operator logs in one command, counted in program status"
    scope:
      tasks: [EN-MV6CIQAEFI1F]
    acceptance:
      - "Every acceptance criterion of EN-MV6CIQAEFI1F holds and its check commands pass."
      - "EN-MV6CIQAEFI1F is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: add-the-observed-supervisor
    title: "Add the observed supervisor and boundary overhead to the forecast, show its interval and sample count, and label first-pass share as of accepted units"
    scope:
      tasks: [EN-MV6CIQEYYNCM]
    acceptance:
      - "Every acceptance criterion of EN-MV6CIQEYYNCM holds and its check commands pass."
      - "EN-MV6CIQEYYNCM is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: record-codex-token-usage
    title: "Record Codex token usage in the session log from the rollout, as tokens never dollars, so the roll-up stops reading every Codex session as no-usage"
    scope:
      tasks: [EN-MV6CIQJHURDS]
    acceptance:
      - "Every acceptance criterion of EN-MV6CIQJHURDS holds and its check commands pass."
      - "EN-MV6CIQJHURDS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: keep-absolute-local-paths
    title: "Keep absolute local paths out of the committed program REPORT.md"
    scope:
      tasks: [BF-MV6XK85RAA29]
    acceptance:
      - "Every acceptance criterion of BF-MV6XK85RAA29 holds and its check commands pass."
      - "BF-MV6XK85RAA29 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: hand-over-once-the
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
---

# p4-program-runtime-2

Stage `program-runtime-2` of program 2026-10-13-1 (batches/2026-10-13-1/PROGRAM.md). 8 units, one task each, in dependency order, on Codex `gpt-6.1-sol`, with `agent_minutes` 90: four units of program 2026-10-11-3 reached the 60-minute cap with their pull request already green. Handover stays at 60% because the standing grant caps it there. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is the task's suite-green criterion, which CI repeats, so a unit no longer runs the suite twice on a loaded box.
