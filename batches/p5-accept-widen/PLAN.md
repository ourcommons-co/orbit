---
plan_version: 1
batch: p5-accept-widen
title: "Accept and widen: code-side acceptance from GitHub, program check on unlanded plans, the shared-surface class; then the optional intervention event, forecast overhead and worktree-guard successor fix"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p5-accept-widen/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p5-accept-widen-unit-{unit}"
  branch: "feat/p5-accept-widen-unit-{unit}"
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
  - id: code-side-acceptance
    title: "Code-side acceptance: program next logs unit-accepted and the surface check from GitHub without a boundary session, and an unreadable reading stays unknown"
    scope:
      tasks: [NF-MV7I001HTHP9]
    acceptance:
      - "Every acceptance criterion of NF-MV7I001HTHP9 holds and its check commands pass."
      - "NF-MV7I001HTHP9 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: check-unlanded-plans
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
  - id: shared-surface-class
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
  - id: intervention-event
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
  - id: forecast-overhead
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
  - id: worktree-guard-successor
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
---

# p5-accept-widen

Stage `accept-widen` of program 2026-10-15-1 (batches/2026-10-15-1/PROGRAM.md). 6 units, one task each, on Codex `gpt-6.1-sol` with `agent_minutes` 90. Code-side acceptance (NF-MV7I001HTHP9) comes first: it depends on NF-MV6MG0V3W85G, landed by the `pipeline` stage before this one. A note for its agent from the program's Socrates review: a reading that names a CLOSED, unmerged pull request is a known state, not an unreadable one; it leaves the unit pending, which `needsSession` already sends to a session, and `next`'s output says so in those words, tested as a case of its own beside the unknown readings. Then `program check` on unlanded plans (BF-MV5XYJI7UHQK) before the shared-surface class (EN-MV5XYOVRE0ZZ), which adds to the surfaces grammar in chain/program-check.mjs that the former fixes the reporting of. The last three are the planner note's optional units, ordered last so they are the first dropped by a re-plan: the intervention event (EN-MV6CIQAEFI1F, one event-contract change beside pipelining's), the forecast overhead and first-pass label (EN-MV6CIQEYYNCM), and the worktree-guard successor fix (BF-MV5XYPV4LOSM, a disjoint surface under plugin/). The plan's checks are the fast guards; each task's suite-green criterion is the one full `npm test`, which CI repeats. Handover stays at 60%, the standing grant's cap.
