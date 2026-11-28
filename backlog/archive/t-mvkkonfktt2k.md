---
id: T-MVKKONFKTT2K
title: A run whose plan has exactly unit_cap units ends unit-cap instead of plan-complete
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-bf-ops-0-1, unit: 10 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a plan of N units and limits.unit_cap equal to N, once every unit has ended, chain/run.mjs's `boundary` (the agent's gate after the last unit, with a pct) and `decide` (the supervisor's next launch) both stop with reason plan-complete, not unit-cap; with N+1 units and the same cap they still stop unit-cap, and smoke runs still stop smoke-complete. A named test in tests/run.test.mjs, 'a plan exactly as long as its unit cap ends plan-complete', asserts all three for both functions and fails on the code before the fix."
    check:
      command: "grep -q 'a plan exactly as long as its unit cap ends plan-complete' tests/run.test.mjs && node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A program stage whose only lane's run ends after its full plan of unit_cap units, with no throttle, admission hold or out-of-surface diff, reads stageClean(ctx, stage) === true from the run-ended the fixed runtime logs; a named case in tests/program.test.mjs pins it."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 809, cost_usd: 6.81, cycle_minutes: 57, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

A member run whose plan has exactly `limits.unit_cap` units ends `unit-cap` rather than `plan-complete` after its
last unit, so chain/program-model.mjs's `stageClean` (which needs every lane's last `run-ended` to be
`plan-complete`) can never mark that stage clean, and the lane-limit controller never earns a second lane from it.

Evidence: program 2026-10-23-1's bf-ops run 2026-10-23-1-bf-ops-0-1 ran all ten units of batches/p12-bf-ops/PLAN.md
under `unit_cap: 10`; its `run-ended` (2026-10-23T06:10:04Z) carries `reason: unit-cap` with `units_done` 1-10.
Across every program log on this machine it is the only ten-unit run, and every shorter full plan ended
`plan-complete`. The stage also had a real out-of-surface file (lib/operator-help.mjs in #610), so this run
lost nothing yet. A clean ten-unit stage still would have.

Root cause (read, not yet proved by a test): both stop paths check the cap before the plan end.
- `boundary` with a pct (chain/run.mjs:690-693): `if (ended.length >= cap) return stop(capReason(ctx))` runs before
  `if (!unitEntryFor(ctx.plan, next)) return stop("plan-complete")`.
- `decide`'s `launch` (chain/run.mjs:746-754): `limitStop` (the cap) runs before the `!unitEntryFor(plan, unit)`
  plan-complete branch.
Fix by testing for plan end first in both, keeping the cap stop for plans with units left. Keep wall-clock,
budget, the program stop and queued-PR waits ahead of plan-complete as they are now. Recovery of an ended unit
must still not be capped out (the existing 'a recovery of an ended unit is not capped out' assertion).

Tests that prove it: extend tests/run.test.mjs's "boundary: the agent's go, continue, handover and stop decisions"
neighbourhood with the AC1 named test, using the two-unit PLAN fixture with `unit_cap: 2` and both units ended
(`boundary(..., { unit: 2, pct: 10 })` and `decide(...)`), plus `unit_cap: 1` with one of two ended for the cap
stop. Run it against the parent commit first: it reads `unit-cap` there. AC2's case goes beside the stageClean
cases in tests/program.test.mjs.

Agent decision (2026-10-23, yolo): mint this at the bf-ops stage-end boundary as an agent-owned BF task, with the origin of the run and unit whose end exposed it. Why: the cause is located in two lines and it changes how the lane-limit controller reads every full ten-unit plan. Alternatives: record it only in the stage report (rejected: nothing would schedule the fix); rule the stage clean by hand (rejected: the event writer derives clean from the events and the stage also had a real out-of-surface file).

Cause, confirmed (2026-10-27, run 2026-10-27-1-chain-fixes-0-1 unit 1): both stop paths tested the cap before the
plan end, as read above. The named test in tests/run.test.mjs read `["unit-cap", "unit-cap"]` for boundary and decide
on the parent commit (f72eea49), and the dry program in tests/program.test.mjs logged `run-ended` `unit-cap` for a
two-unit lane under `unit_cap: 2`. The fix finds the next unit first in `boundary` and lets the cap stop only a
plan with that unit left; `decide`'s `launch` skips the cap (as a recovery does) when the unit to launch is past
the plan. Stop-file, wall-clock, the program stop and the queued-PR wait keep their places ahead of plan-complete,
and a repeating last unit never ends its plan, so the cap is still its only end.

Agent decision (2026-10-27, yolo): a smoke run keeps ending `smoke-complete` at its cap, even when its plan has no next unit. Why: AC1 says smoke runs still stop smoke-complete, a smoke run's default cap (2) equals the two-unit fixture's length, and the agent brief and handover header tell a smoke agent it stops at its cap with smoke-complete. Alternatives: let plan-complete win for smoke runs too (rejected: it changes what a smoke run reports and contradicts the smoke handover text); special-case only member runs (rejected: the cap order is a run property, not a program one, and standalone full plans hit the same bug).
Agent decision (2026-10-27, yolo): prove AC2 with a dry program over the real runtime, a one-stage fixture whose lane plan has `unit_cap` equal to its two units, and read stageClean from the run-ended it logs. Why: AC2 asks for the run-ended the fixed runtime logs, and the dry agent calls the real boundary, so the test fails on the old code. Alternatives: a synthetic `run-ended` with reason plan-complete beside the stageClean cases (rejected: it passes on the old code and proves nothing); call decide and copy its reason into the program fixture (rejected: it skips the agent's boundary, where the bf-ops run's unit-cap came from).
