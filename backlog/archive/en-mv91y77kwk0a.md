---
id: EN-MV91Y77KWK0A
title: PROGRAMS list shows each program's state, so a stopped, complete or dead program is told apart from a live one
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A pure function in ops/program_watch.mjs (e.g. `programState(status, { isAlive })`) names one state per program from what `queryProgram` and the committed records already hold: `complete` (terminal, reason program-complete), `stopped` (terminal, reason operator), `ended: <reason>` (any other terminal reason), `stopping` (state.stopping set, not terminal), `waiting` (not terminal, an admission hold or worktree wait recorded), `live` (not terminal, the waiter's pid alive or a member run's supervisor alive), `dead` (not terminal and not stopping, with no live waiter and no live member run) and `recorded` (committed record only, no local program.json). `browserRows` puts the state beside each id, coloured by role (live green, waiting and stopping amber, dead red, stopped, complete and recorded dim), with the id still the first tab field so fzf's --id-nth and the detail key are unchanged. tests/ops-program-watch.test.mjs covers each state over fixture program dirs, a stale waiter pid (dead) and a committed-only program; it fails on the code before the change."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "The detail pane (`statusDetail`) opens with a `State:` line naming the same state and when it began (`stopped by operator at …`, `complete at …`, `dead: waiter <pid> gone since <last event ts>`), above `Next:`. A terminal program no longer shows `Next: end · <reason>` as if a step were pending. A test in tests/ops-program-watch.test.mjs asserts both."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's PROGRAMS section lists the states, what each means and what the operator does about a dead one, and its \"Behaviour the tests pin\" list names the new tests."
    check:
      command: "grep -q 'dead' docs/OPS-MENU.md && grep -q 'program-watch' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check:
      command: npm test
      expected_exit: 0
---

Reported by the operator on 2026-10-15, looking at Ops → PROGRAMS → Program status: "this run is dead right? the
programs dont seem to have any way to see whether one is still active, finished, deliberately stopped, successfully
completed, etc".

The program in question, 2026-10-13-1, was not dead: the operator had stopped it (a `held` stopping event at
2026-10-13T22:34Z, `program-stop` reason operator at 23:54Z, 3 of 49 units done, PR #288 left open). The list gave no
sign of that. `browserRows` (ops/program_watch.mjs:30) prints only the id, and the detail pane's state is on its
fifth line (`Ended: operator at …`) under `Next: end · operator`, which reads as a pending step.

The state is already recorded. Each local program.json has `terminal` ({reason, at}), `stopping` and `waiter`
({pid}), and `queryProgram` returns `waiter_alive`. On this machine on 2026-10-15: 2026-10-11-2 terminal operator,
2026-10-11-3 terminal program-complete, 2026-10-13-1 terminal operator, 2026-10-15-1 live with its waiter running;
2026-10-08-1, 2026-10-08-2 and 2026-10-11-1 exist only as committed records.

The one state nothing names today is dead: not terminal, no live waiter, no live member run. Another project's program
sat in that state for about 150 hours while `program status` called it live. BF-MV5XYMOPTC68 (a stop that leaves a
program non-terminal when its last run is dead and no waiter is installed) removes one way of reaching it; this
task makes the state visible whichever way it was reached. The view only reads: it never repairs or ends a dead
program.

Agent decision (2026-10-15, yolo): mint this as one ops-view enhancement covering the list label and the detail pane's State line. Why: both read the same derived state from one pure function, so one unit and one test file prove them. Alternatives: fold it into BF-MV5XYMOPTC68 (rejected: that task is in the live speed program's stage 1 and fixes the runtime, not the view; widening it would change a planned unit); a separate task for the detail pane (rejected: a 1-point split that duplicates the state function's tests).

Agent decision (2026-10-16, yolo): a recorded hold makes a program `waiting` only when something will act on it (a live waiter or boundary, a parked worktree wait, or a logged hold the operator releases); a hold whose waiter is gone with no live member run is `dead`. Why: docs/PROGRAM.md 8.2 says a waiter lost to a reboot is the one case the operator restarts by hand, and the operator's complaint is a view that calls such a program active. Alternatives: AC1's literal reading, any recorded hold is waiting (rejected: calls a program nothing will recheck "waiting", the very confusion this task removes); a separate `held` state for holds without a driver (rejected: a ninth state for what the dead text already says, `dead: waiter <pid> gone since …`, with the Waiting on line naming the hold).

Agent decision (2026-10-16, yolo): `statusDetail` replaces the `Ended:` and `Stopping:` lines with the `State:` line and omits `Next:` once terminal; a status the query cannot read is listed as `unreadable` (red). Why: one line names the state, and a terminal program has no pending step to show; a corrupt program.json must still appear in the list under its id. Alternatives: keep `Ended:` under `State:` (rejected: the same fact twice); reword `Next: end` to `Next: none` (rejected: a line that says nothing is pending is noise); drop unreadable programs from the rows (rejected: the operator would see a hole where readPrograms lists a program).
