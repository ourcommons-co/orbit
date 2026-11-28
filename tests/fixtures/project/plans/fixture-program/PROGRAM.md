---
program_version: 1
program: fixture-program
title: "Two stages over the fixture plans"
limits:
  lanes: 1
  budget_usd: 10
  supervisor_usd: 1
  boundary_usd: 1
  wall_clock_hours: 2
  replan_cycles_per_stage: 1
  replan_cooldown_units: 1
  unattended_mints: 3
  ask_usd_per_question: 0.5
stages:
  - id: engine
    title: "The engine first"
    lanes:
      - plan: plans/two-unit/PLAN.md
        surfaces: ["bin/**"]
  - id: briefs
    title: "Then the briefs that use it"
    lanes:
      - plan: plans/two-unit-b/PLAN.md
        surfaces: ["briefs/**"]
---

# Fixture program

Stage `engine` lands the engine change; stage `briefs` changes the briefs that read it, so it waits.
A second lane in a stage would look like the first, with a plan of its own and surfaces that overlap
none of its sibling's (for instance `["plans/**"]` beside `["briefs/**"]`). A stage inserted by a
re-plan to finish `engine`'s remaining work would carry `replaces: engine`.
