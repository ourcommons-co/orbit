---
id: BF-MV5XYMOPTC68
title: program stop leaves a program non-terminal when its last lease is dead and no waiter is installed
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "On a fixture program with one member run whose `run-started` names a dead `supervisor_pid` and no `run-ended`, whose `program.json.boundary` lease names a dead pid without `boundary-ended`, and whose `waiter` is null: after `orbit chain program stop <program>` the program is either terminal (`program-stop` logged, the dead run's `supervisor-stop` and `run-ended` reconciled) or has a live waiter recorded in `program.json.waiter` whose firing settles it; `program status` reports the lease as dead (`boundary_alive: false`) rather than as stored. Named test 'stop with a dead lease and no waiter drains in code' in tests/program.test.mjs, run once against the parent commit to show it fails there; the existing 'stop waits for missing run-ended even after both processes are gone' (tests/program.test.mjs:463) is revisited so it asserts the new drain rather than the stuck state."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/PROGRAM.md section 8.1 (the paragraph at :1128-1131 on `program stop`) says what triggers the next `boundary` after a stop when nothing is live: stop reconciles dead runs and leases and installs a waiter when the drain is not complete, so the operator never has to `wake` a stopped program. docs/OPS-MENU.md's Program status view says a dead lease shows as such."
    check:
      command: grep -q 'boundary_alive' docs/PROGRAM.md
      expected_exit: 0
actuals: { run: 2026-10-15-1-survive-0-1, unit: 4, model: gpt-6.1-sol, pr: 360, cycle_minutes: 70, ci_attempts: 1, first_pass: true }
---

Found in the adopting project's first large unattended program (71 units, 11 stages, run on 2026-10-12 and 13).
The operator ran `orbit chain program stop`; the program logged `held` (`stopping`) and stayed non-terminal.
Its last boundary lease was dead (its pid gone, no `boundary-ended`), its last member run's supervisor was gone
without a `run-ended`, and no waiter was installed, so nothing would ever settle it. `program wake` finished it:
wake runs `boundaryProgram`, which reconciles the dead run and ends the program.

The code as it is. `stopProgram` (chain/program.mjs:195-213), under the state lock: returns the state if already
terminal (:200); writes `STOP` (:201); sets `stopping` (:202); logs `held` once (:203); runs the pure
`evaluateProgram` (:204); logs `program-stop` and sets `terminal` only when the decision is `end` (:205-209);
saves (:210). It never reads `ctx.state.boundary` (the lease), never calls `reconcileRuns`, never calls
`installWaiter`, never launches a boundary, and discards the `next_wake` the evaluation computed. `draining`
(chain/program-model.mjs:324-328) counts every `run-started` without a `run-ended` as unfinished whatever its
pid, so with a dead supervisor the decision is `wait` with `stopping`, not `end`; tests/program.test.mjs:463-469
("stop waits for missing run-ended even after both processes are gone") pins that stuck state. Only
`boundaryProgram` (chain/program-runtime.mjs:259) calls `reconcileRuns`, which writes `supervisor-stop` and
`run-ended` for a dead supervisor (:91-109), and only `boundaryProgram` (:267, 270, 272, 289, 293, 316, 335) and
`settleProgram` (:364) call `installWaiter` (:174-187). A lease is judged live at :263 only when it has no
`boundary-ended` and `isAlive(previous.pid, previous.since)`; a dead one is replaced by the next `boundary`,
and docs/PROGRAM.md:1128 says so, but nothing in the docs or the code says what triggers that next `boundary`
after a stop. `programStatus` (chain/program.mjs:327-342) returns `boundary` as stored with no liveness flag,
next to `waiter` and `waiter_alive` (:341); ops/program_watch.mjs:52-70 prints the waiter only.

Expected: `stop`, or the health check it runs, drains in code. When the lease it finds is dead and the drain is
not complete, stop reconciles the dead runs (as `boundaryProgram` does) and either ends the program or installs
a waiter from the evaluation's `next_wake`, so a stopped program reaches `program-stop` without the operator's
`wake`. Status exposes the lease's liveness as it does the waiter's.

Root-cause hypothesis: `stopProgram` evaluates without reconciling and without installing a waiter, so a stop
issued when every process is already dead has no code path left to run. Confirmed if routing stop through the
same reconcile-then-settle sequence `boundaryProgram` uses makes the regression test pass with no other change.

Agent decision (2026-10-13, yolo): have stop reconcile and install a waiter, rather than launch a boundary session. Why: a stop should spend no boundary budget, the drain is mechanical, and the waiter machinery already exists for exactly this. Alternatives: have stop call `boundaryProgram` outright (rejected: it may launch a session under `needsSession`, spending `boundary_usd` on a program the operator is stopping); document `wake` as the operator's step after stop (rejected: that is the manual step this task removes).

Implementation evidence (2026-10-15): on parent e8a3888, the named CLI regression failed because stop returned
no terminal reason; the two surviving-process cases failed because no waiter was recorded, and status lacked
`boundary_alive`. This confirms the hypothesis at `chain/program.mjs`'s stop evaluation: unfinished
`run-started` entries persisted because `reconcileRuns` was never called, and `next_wake` was discarded.
Stop now calls the existing reconciliation and waiter helpers under the same state lock, retaining its
synchronous API and the live boundary lease. The named regression and survivor cases pass with this change.
Status uses the same current-lease settlement and pid/since checks as boundary admission; Ops displays it.
Sibling search: boundary already reconciles and re-arms; settlement already installs its waiter; pure status
and next evaluation remain observational by design. No additional defect found.

Read-only review extended the live-lease case through waiter firing: `wakeProgram` clears its registration
before `boundaryProgram` returns `leased`, so a subsequent process exit could strand the stop drain again.
The extended test failed at "a leased boundary cannot consume the drain wake" before the correction.
The leased path now re-arms stopping programs from `next_wake` while retaining their current lease; a
terminal drain clears the registration. This is part of keeping the stop-created waiter effective.
