---
id: BF-MVC2RIQE4V7R
title: Control the phase-progress fixture clock across elapsed-second boundaries
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named controlled-clock regression reproduces the old phase-progress elapsed-second assertion failure, then pins exact elapsed ages and spinner bytes under Bash and zsh without widening timeouts. Keep command failure, output routing and cancellation coverage; child HOME and process fixtures are scratch-only."
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='phase progress' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-3, unit: 8, model: gpt-6.1-sol, pr: 462, cycle_minutes: 11 }
---

Found during BF-MV87FDAK0OMI's nearby loader review; implementation is outside that task.
`tests/ops-ui.test.mjs:1314-1325` runs a real 0.8-second child, then expects [012]s
for success, [01]s for failures and a single digit for spinner frames. Host scheduling
can invalidate these bounds while production output is correct. Existing cancellation
tasks cover process lifecycle, not these elapsed-age assertions.

Hypothesis: uncontrolled date readings couple rendering assertions to scheduler latency.
Reproduce before correction with controlled start/reader times crossing 3s and 10s,
record the exact command and failing assertion, then control only rendering clocks.
Do not change ops/progress.sh display behavior or relax the process cleanup contract.

Tests that prove it: named boundary cases beside the phase-progress test, red before
fixture correction and green afterward; retain a nonzero child exit and its exact
reported code/output, stdout versus terminal routing, and scratch teardown. Run the
full suite once through the installed side-priority slot at the end.

Agent decision (2026-10-17, yolo): record this sibling as separate found work. Why: the assigned WORKTREES fixture does not own this assertion. Alternatives: fix it in BF-MV87FDAK0OMI (rejected: expands scope); ignore the clock dependency (rejected: retains a known scheduling-sensitive assertion).

Confirmed cause (2026-10-20): with rendering reads fixed at 1000 then 1003 or
1010, both Bash and zsh print the correct 3s/10s verdict and fail the original
`[012]s` assertion. After correcting verdict expectations, both shells also fail
the original single-digit spinner assertion at 10s. The fixture now asserts the
exact controlled ages and ANSI frame sequence. Its real command waits for two
complete animator frames, with a five-second watchdog, instead of racing a
0.8-second sleep. HOME, TMPDIR, output and clock markers are scratch-only;
production progress.sh and the cancellation tests are unchanged.

Agent decision (2026-10-20, yolo): control date +%s only in the rendering fixture and gate its successful command on two real animator frames. Why: exact elapsed output survives scheduler pauses while real command execution, animator cadence and cleanup remain exercised. Alternatives: widen duration regexes (rejected: retains wall-clock coupling and weakens exact output checks); change production progress timing (rejected: production subtraction is correct and outside this fixture task).
