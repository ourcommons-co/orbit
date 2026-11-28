---
program_version: 1
program: 2026-10-08-1
title: "Research reports on delivery evidence, caching, routing and intake"
limits:
  lanes: 1
  budget_usd: 150
  supervisor_usd: 5
  boundary_usd: 5
  wall_clock_hours: 48
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 3
  ask_usd_per_question: 0.5
stages:
  - id: research
    title: "Nine research reports, dependencies first"
    lanes:
      - plan: batches/research-reports/PLAN.md
        surfaces: ["docs/research/**", "backlog/**", "batches/research-reports/**"]
---

# Program 2026-10-08-1

One stage, one lane: the nine open docs-kind research tasks on Orbit's backlog, run as plan
`batches/research-reports/PLAN.md`. No task touches the tooling the run uses (backlog CLI, chain engine,
briefs), so no tooling stage is needed.

## Appetite

- Stage `research`: 9 of 9 program units, so its share is the whole budget: 150 × 9 / 9 = USD 150.
- Forecast: the last completed run (program-plumbing) settled USD 25.96 for 8 units, about USD 3.25 per unit;
  research units read more, so the plan forecasts about USD 5 per unit (USD 45) plus supervisors and boundary
  sessions, well inside USD 150.

## Surfaces

Cut from the backlog's dependency map (`backlog_cli.mjs map --json`: edges RS-MUY1I3NC2TOF → RS-MUY1I3R9SNTP,
RS-MUY1I3VASYM1, RS-MUY1I3Z7S8JQ, RS-MUY1I472NRM5; RS-MUY1I3VASYM1 → RS-MUY1I3Z7S8JQ; no cycles) and each task's
check commands, which name only new files under docs/research/. A unit also edits its own task under backlog/
and the run's cursor under batches/research-reports/. All nine form one dependency community, so one lane.

## Out of scope

- RS-MUY1K0YUEZVZ, RS-MUY1K15A6WRR, RS-MUY1K1B03Y5Y, RS-MUY1K1GV4H14 (Jev retrieval): the evaluation and
  citation probe send repository text to an external paid provider, outside what yolo grants. They stay TODO.

## Decisions

Agent decision (2026-10-08, yolo): run the nine docs research tasks as one stage and one lane, budget USD 150,
wall clock 48 hours. Why: they share one dependency community and only new docs/research files; it keeps the
existing BATCH pattern and is the easiest to undo. Alternatives: add the two offline Jev tasks as a second stage
(more code surface, a 13-task program over the 10-unit plan cap); run the Jev chain alone (its live evaluation
needs external paid calls).
