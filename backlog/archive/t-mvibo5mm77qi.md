---
id: T-MVIBO5MM77QI
title: stageClean counts a conflict health event, so a stage whose lanes conflicted ends unclean
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-throughput-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A stage whose program log carries a `health` event for that stage with a `code` containing `conflict` ends with `stageClean(ctx, stage) === false`, even when every lane's last `run-ended` is `plan-complete` and no surface check, throttle or admission hold marks it; the same stage without the conflict event stays clean. stageClean in chain/program-model.mjs matches conflicts the same way laneLimit's signal and the metrics' `conflicts` count do (`code` includes `conflict`). A named case beside the existing stageClean test in tests/program.test.mjs (or tests/program-state.test.mjs) fails on the code before the fix."
    check:
      command: node --test tests/program.test.mjs tests/program-state.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The lane limit does not grow back at that stage's end: with a two-stage fixture where stage 1 records a conflict health event and ends, `laneLimit` after stage 1 keeps the halved value instead of earning the clean-stage growth. A named case in tests/program-state.test.mjs."
    check:
      command: node --test tests/program-state.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 641, cycle_minutes: 25, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

`stageClean` (chain/program-model.mjs:60) is true when every lane's last `run-ended` is `plan-complete` and no
`run-ended` was throttled, no `admission` held and no `surface-check` found files outside the shared surfaces. It
never reads `health` events, so a stage whose lanes' pull requests conflicted (a `health` event whose `code`
contains `conflict`, the signal EN-MVI04POXB495 added to `laneLimit` at program-model.mjs:77) can still end
`clean: true` and earn back at stage-end the lane the conflict just halved. docs/PROGRAM.md section 3 (the two-lane
cut's review owners) says "a stage that ends unclean on a conflict halves the lane limit", so the model and the doc
disagree. This matters as soon as the grant allows a second lane (EN-MVI04POXB495 AC3, routed to the operator).

Found by unit 5 of run 2026-10-21-3-throughput-0-1 (EN-MVI04POXB495, PR #550), recorded in its unit-end `found`
list (not minted there: authorisation.mint none); minted at the program 2026-10-21-3 throughput stage-end boundary
under mint slot 4. The change is chain runtime: it acts only on programs initialised after the operator's next
`orbit update`.

Implementation evidence (unit 3, run 2026-10-23-1-program-runtime-0-1):

- Root-cause hypothesis: `stageClean` filters to the requested stage but its dirty-event predicate omits
  conflict health events (`chain/program-model.mjs:61`), while `laneLimit` already halves on string codes
  containing `conflict` (`chain/program-model.mjs:78`). The stage-end callers use `stageClean`, so a successful
  conflicted stage can immediately earn back that decrease. A conflict-only regression and a two-stage
  lane-limit regression should fail before the fix and pass when the predicate matches the existing signal.
- Confirmed on parent runtime: `node --test --test-name-pattern='health event leaves successful lanes unclean|another stage.*conflict|a conflicted stage end' tests/program.test.mjs tests/program-state.test.mjs`
  failed all four regression cases: three conflict codes returned clean `true` instead of `false`, and stage 1
  ended with lane limit 2 instead of 1. The unrelated-health/other-stage control passed. Adding the existing
  string-code conflict predicate to `stageClean` prevents a conflicted stage from earning clean-stage growth.
- Verified after the fix: the required program/state pair passed 242 tests, the separate state check passed
  145 tests, the other affected checks passed 212 tests, scan passed, and backlog lint passed. The regression
  and clean controls all pass. Both stage-end callers already use `stageClean`; the sibling search found no
  additional discrepancy. Suite-green remains conditional on final-head `ci-ok` evidence in the pull request.
