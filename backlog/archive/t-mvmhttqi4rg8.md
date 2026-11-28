---
id: T-MVMHTTQI4RG8
title: A unit whose every task drops at refresh ends with no PR and blocks its lane until a boundary skips it
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-ops-features-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When every task of a plan unit is dropped (closed, BLOCKED, operator-owned or not ready) before the unit starts, the run records that unit as dropped rather than executed: no `unit-start` with `tasks: []` and no `unit-end` with `pr: null`, but a terminal record the program reads as resolved (skipped with a drop reason, or never opened). `program next` then neither waits on it as pending nor needs a boundary session, and the lane moves to its next unit. A named test in tests/run.test.mjs or tests/program.test.mjs, 'a unit whose every task drops is resolved without a boundary', reproduces ops-features unit 2's sequence and fails on the code before the fix."
    check:
      command: "grep -rq 'a unit whose every task drops is resolved without a boundary' tests/run.test.mjs tests/program.test.mjs && node --test tests/run.test.mjs tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "chain/briefs/AGENT.md's refresh step says what to do when the drops leave the unit with no task (record the drop, write the cursor, hand over or continue without a pull request, as the runtime then expects), and tests/batch-briefs.test.mjs pins that sentence; a unit with some tasks left still runs as today."
    check:
      command: node --test tests/batch-briefs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 3, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 811, cost_usd: 13.81, cycle_minutes: 59, ci_attempts: 3, first_pass: false, outcome: accepted, refusals: 0 }
---

chain/briefs/AGENT.md's refresh (lines 78-82 at 6c1624e) tells the agent to drop a task that is closed, BLOCKED,
operator-owned or not ready. It has no path for a unit whose every task drops. In program 2026-10-23-1, ops-features
unit 2's only task, NF-MV3IAFK5FX90, was DONE before the program began. `chain start` listed the drop, but the agent
still logged `unit-start` with `tasks: []` and, at the same second, `unit-end` with `pr: null` (run
2026-10-23-1-ops-features-0-1, 2026-10-24T11:38:49Z). The program read unit 2 as executed and unaccepted, so `next`
returned `wait` with it pending, and a boundary session (lease 23) was launched only to log `unit-skipped`. The drop
was recorded only in unit 3's cursor. ops-features unit 3 (EN-MV3IAFOHJG2B, #680) reported the brief gap as found
work. project-map's unit 1 (NF-MV8S9J43MM98, closed outside the program) will repeat it.

Root cause: the brief and the run's unit lifecycle have no state for a unit emptied by drops, and the program's
disposition rules have no rule for it either.

Related: T-MVMA2B445FR0 (`ready` passes DONE tasks), which is how closed tasks reach plans. This task handles the
unit once one does.

Tests that prove it: AC1's named case, built from the run log sequence above with `decide`/`boundary` in tests/run.test.mjs
or the program's `next` in tests/program.test.mjs; AC2's pin beside the brief's other refresh pins in
tests/batch-briefs.test.mjs. Run AC1 on the parent commit first: it reports the unit pending.

Agent decision (2026-10-25, yolo): mint from unit 3's deferred found item at the ops-features stage end. Why: it cost a boundary session and a manual skip, and the next stage repeats it. Alternatives: rely on boundaries skipping by hand (rejected: each costs a session); remove closed tasks from future plans only (rejected: a task can close between planning and refresh).

Cause, confirmed (2026-10-28, run 2026-10-27-1-chain-fixes-0-1 unit 3): chain/program-model.mjs `laneState` reads any
`unit-end` without a `merge_sha` or a later `unit-accepted` as `executed`, and every executed unit is `pending`; so
the emptied unit's `unit-end` with `pr: null` held the lane and `needsSession` launched a boundary to review it. The
run had no record for a unit with nothing to do. The fix gives it one: the agent logs `unit-dropped` (chain/run.mjs
EVENTS) instead of `unit-start`/`unit-end`, and the run refuses `unit-start` with no tasks. `boundary` steps over a
dropped unit, `decide` recovers the unit after it, and a drop counts toward no unit cap. `reconcileRuns`
(chain/program-runtime.mjs) mirrors it once as the program's `unit-skipped`, which `laneState` already reads as
resolved, so `next` neither waits on it nor launches a session. The new tests fail on the parent commit: the CLI
accepted `unit-start` with `tasks: []`, a crash after the drop recovered the dropped unit, and the program recorded
no skip.

Agent decision (2026-10-28, yolo): a run-log `unit-dropped` mirrored by reconciliation into the program's existing `unit-skipped`. Why: every program reader (laneState, tasksLeft, intake, claims, actuals, the watch) already treats `unit-skipped` as resolved, and reconciliation already derives program events from run logs under the program lock. Alternatives: teach `laneState` to read `unit-dropped` directly (rejected: tasksLeft, intake, claims and actuals would each need the same rule); keep `unit-end` with `pr: null` and a `dropped` field (rejected: AC1 rules out a `unit-end` with `pr: null`, and the smoke dry agent writes that shape legitimately).
Agent decision (2026-10-28, yolo): the mirrored `unit-skipped` carries `tasks: []`. Why: a dropped task that is BLOCKED or not ready stays the plan's for the tasks-left re-plan (project-map convention PHEAD9C90F609C3BE811D0), and a DONE one leaves tasks-left anyway. Alternatives: the dropped task ids (rejected: they would be disposed and never re-planned); the unit's scope tasks (rejected: the same, and a pool unit has none).
Agent decision (2026-10-28, yolo): a dropped unit counts toward no `unit_cap` and not in `units_done`. Why: it did no work, and the cap bounds the work one run does. Alternatives: count it as before (rejected: an emptied unit would spend a run's cap on nothing); count it toward the cap only (rejected: two notions of a unit done for one record).
Agent decision (2026-10-28, yolo): the brief tells an old engine from a new one by whether the empty `unit-start` is refused, and on an older engine ends the unit the old way. Why: agents read the brief from the pulled base while `orbit` runs the installed engine, and an old engine cannot read `unit-dropped`: it would leave the unit open, and the program would restart the lane there after the run. Alternatives: log `unit-dropped` unconditionally (rejected: that restart loop until the operator's update); have the brief inspect the installed engine's source for the event (rejected: brittle, and it puts engine internals in a brief).
Batch claims (ops/batch_claims.mjs) release a dropped unit's tasks as they do an ended unit's, so Ops can dispatch a dropped task once it is ready; review found that the old record's `unit-end` had released them.
