---
id: DO-MVI04PGQ559M
title: The planning brief plans every stage the appetite covers in one program and re-plans only on trigger
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/PROGRAM.md's 'Planning stages' says to cut the ready backlog into stages by dependency community and configuration, up to the standing grant's unit cap each, and plan every stage the appetite covers in one program, the stage order following the critical path; 'For a small job use one stage and one lane' stays; 'extra stages need dependencies/tooling boundaries' is replaced by 'cut stages at dependency, configuration or tooling boundaries, and plan all of them'. tests/program-brief.test.mjs pins the new sentence."
    check:
      command: "grep -q 'and plan all of them' chain/briefs/PROGRAM.md && ! grep -q 'extra stages need dependencies/tooling boundaries' chain/briefs/PROGRAM.md && node --test tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/PROGRAM.md section 8's planning text says the same, and says re-planning stays as section 5 gates it (when `next` returns `replan`, on a trigger, inside the cap and cooldown); the gates' values are unchanged in .orbit/config.json and the plan."
    check:
      command: "grep -q 'every stage the appetite covers' docs/PROGRAM.md && grep -q '\"limits.replan_cycles_per_stage\": 2' .orbit/config.json && grep -q '\"limits.replan_cooldown_units\": 1' .orbit/config.json"
      expected_exit: 0
  - id: AC3
    done: true
    text: "A three-stage fixture program, the later stages depending on the first's tasks, passes `checkProgram` in tests/program-check.test.mjs, so the multi-stage shape the brief now asks for is the one the checker accepts."
    check:
      command: "grep -q 'three-stage' tests/program-check.test.mjs && node --test tests/program-check.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Review item: whether the next program planned under the brief holds every coherent cluster the appetite covers is judged by that program's Socrates critique and the operator's reading of its PROGRAM.md, which records each stage's appetite share; no check proves it."
  - id: AC5
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-throughput-0-1, unit: 2, model: "claude-fable-5-1[1m]", pr: 545, cost_usd: 9.78, cycle_minutes: 32, ci_attempts: 1, first_pass: true }
---

Change 2 of docs/plans/program-throughput/PLAN.md, its step 3. A brief change: the next planning session reads it
live from `origin/main`, so no `orbit update` is needed.

**Why.** chain/briefs/PROGRAM.md line 38 reads "For a small job use one stage and one lane; extra stages need
dependencies/tooling boundaries." With the standing grant capping a plan at ten units, a planner reading that as the
default plans one stage of up to ten and leaves the rest of the ready backlog for another planning session. Program
2026-10-21-2 is one stage of seven; its two unchosen candidates (seven and four units) would have been stages two
and three of one program. The operator's goal is more work per program without re-planning more often.

**What the corpus says.** Always hold an explicit plan for the remaining work (team-practices note rulebook,
OctoNest, moderate); plan versions are immutable and change only through `rebase`; re-plan only when a trigger, a
cooldown and a commit window agree (BRACE, strong), with repair before regeneration
(ADP-06-PLANS_ARE_REVISABLE; BAAA-02A-ORCHESTRATION_REPLANS_INCREMENTALLY); decide at the cadence of feedback, a
stage end, not a unit end (RI-S011-AVOID_THRASHING); longer action sequences need richer planning
(BAAA-05B-MATCH_PLANNING_TO_ACTION_COUNT_AND_ADAPT).

**Not changed.** `limits.replan_cycles_per_stage` 2 and `limits.replan_cooldown_units` 1. BRACE gives the gate's
shape, not its lengths ("window lengths unknown" in the rulebook), and four programs in a row re-planned zero
times. Section 11 already counts plan churn; move a number only on that evidence.

## Tests that prove it

- tests/program-brief.test.mjs pins the new 'Planning stages' sentence in its section map (AC1).
- tests/program-check.test.mjs: a three-stage fixture program with cross-stage dependencies passes (AC3).
- Greps for the docs/PROGRAM.md claim paired with the config values it states (AC2).
