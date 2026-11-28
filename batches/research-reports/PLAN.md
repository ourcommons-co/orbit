---
plan_version: 1
batch: research-reports
title: "Write the open research reports on delivery evidence, caching, routing and intake"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/research-reports/CURSOR.md
workspace:
  worktree: ".claude/worktrees/research-reports-unit-{unit}"
  branch: "docs/research-reports-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 9
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: delivery-baseline
    title: "Establish the delivery evidence baseline and evaluation protocol"
    scope:
      tasks: [RS-MUY1I3NC2TOF]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I3NC2TOF holds and its check commands pass."
      - "RS-MUY1I3NC2TOF is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: prefix-caching
    title: "Design and assess a baseline-first prompt caching experiment"
    scope:
      tasks: [RS-MUY1I3VASYM1]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I3VASYM1 holds and its check commands pass."
      - "RS-MUY1I3VASYM1 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: model-routing
    title: "Evaluate bounded model routing for factual work"
    scope:
      tasks: [RS-MUY1I3Z7S8JQ]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I3Z7S8JQ holds and its check commands pass."
      - "RS-MUY1I3Z7S8JQ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: acceptance-evidence
    title: "Explore revision-bound acceptance evidence and selective verification"
    scope:
      tasks: [RS-MUY1I3R9SNTP]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I3R9SNTP holds and its check commands pass."
      - "RS-MUY1I3R9SNTP is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: program-calibration
    title: "Assess PM forecast and resource-limit calibration"
    scope:
      tasks: [RS-MUY1I472NRM5]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I472NRM5 holds and its check commands pass."
      - "RS-MUY1I472NRM5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: program-intake
    title: "Clarify newly READY task admission and finite program completion"
    scope:
      tasks: [RS-MUY1I433APG6]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I433APG6 holds and its check commands pass."
      - "RS-MUY1I433APG6 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: template-guidance
    title: "Evaluate canonical template guidance across mint and dispatch paths"
    scope:
      tasks: [RS-MUY1I3BGQE9V]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I3BGQE9V holds and its check commands pass."
      - "RS-MUY1I3BGQE9V is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: dispatch-readiness
    title: "Specify task readiness checks distinct from draft lint"
    scope:
      tasks: [RS-MUY1I3FG2H1Y]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I3FG2H1Y holds and its check commands pass."
      - "RS-MUY1I3FG2H1Y is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: template-refinements
    title: "Refine specification and plan template reuse and verification"
    scope:
      tasks: [RS-MUY1I3JE6IH1]
    acceptance:
      - "Every acceptance criterion of RS-MUY1I3JE6IH1 holds and its check commands pass."
      - "RS-MUY1I3JE6IH1 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

Nine research and decision-support reports, one task per unit, each a new file under docs/research/ plus its own
task. Program 2026-10-08-1 runs this plan as its only lane. The Jev retrieval tasks (RS-MUY1K*) are out of scope:
their evaluation needs paid calls to an external provider, so they wait for a program of their own.

## Why this order

- Unit 1 (RS-MUY1I3NC2TOF) defines the delivery evidence baseline that units 2 to 5 consume; it goes first.
- Unit 2 (prefix caching, RS-MUY1I3VASYM1) precedes unit 3 (model routing, RS-MUY1I3Z7S8JQ), which depends on it.
- Units 6 to 9 have no open dependency; they follow, smallest first among the program-facing ones.

## Traps

- Research only: no runtime, template, schema, grant or model-policy change. A unit writes its report and closes
  its own task; nothing else. No paid model experiment, no live delivery launch, no follow-up mint.
- Each report cites repository paths at a revision; machine-specific paths and private transcripts stay out
  (tests/scan.test.mjs fails on them).
- Heading checks are necessary, not sufficient: the substantive criteria and the "Repository claim checks"
  section must hold for review.
- Do not take a task BACKLOG has dispatched elsewhere. Check at every refresh, and drop it if it has an open pull
  request or a worktree not of this run.
