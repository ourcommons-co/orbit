---
id: BF-MVCBI89SXSQ7
title: Drain pending resident fixture searches when startup acknowledgement fails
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
    text: A missing resident startup acknowledgement is reported by the bounded fixture watchdog without any unhandled rejection or surviving child. A named negative regression fails before the fixture fix and passes after it while retaining normal death, malformed-response and timeout assertions.
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='resident .*bounded and falls back|resident missing startup acknowledgement' tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency with CI's color environment.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-2, unit: 6, model: gpt-6.1-sol, cycle_minutes: 15 }
---

Found during BF-MV885G6B9X8L's controlled negative probe on `5a499b0`.
In `residentFailureFixture` (`tests/design-map.test.mjs:1328`), the initial
search promise is only awaited after the startup watchdog. If the timeout
fixture never acknowledges request receipt, the watchdog throws first. The
registered `search.close()` teardown rejects the still-unobserved promise.

Observed with the startup-log write suppressed in a temporary fixture copy:
the timeout case failed correctly after 10.499 s with
`timed out waiting for resident request receipt`, but node:test also reported
asynchronous activity after the test ended and an unhandled rejection:
`Error: embedding session closed`. All four PIDs from the three negative modes
were absent afterward; this is pending-promise cleanup, not the child-termination
observation issue already owned by BF-MV8969RUQ0T0.

Hypothesis: the fixture must observe/drain the pending search on every exit path,
including startup-watchdog failure. Confirm with a subprocess-isolated negative
case before changing the fixture. Preserve the original watchdog failure rather
than swallowing it; a merely missing log must still fail. Keep real children,
scratch HOME/map inputs, exact starts/warnings and bounded process cleanup.

Tests that prove it:
- A named `resident missing startup acknowledgement ...` regression that expects
  the watchdog diagnostic but rejects unhandledRejection or post-test activity;
  demonstrate red before the fix and green afterward.
- A scratch child with no acknowledgement must be cleaned up even on the failure
  path. Retain death/restart, malformed response, exact timeout boundary and
  repeated-query fallback cases. Run the full suite once at the end.

Agent decision (2026-10-17, yolo): mint pending-promise cleanup separately. Why: the original startup race is already fixed and this distinct negative-path failure needs its own controlled regression. Alternatives: implement it while investigating the duplicate (rejected: changes the assigned symptom); ignore the secondary rejection (rejected: obscures the intended watchdog failure).

Unit 6 investigation (2026-10-20): the subprocess-isolated missing-acknowledgement
regression on base `b9416db` reproduced the watchdog assertion followed by
`embedding session closed`, asynchronous activity after test completion and
`unhandledRejection` (exit 1). Command:
`env -u NO_COLOR -u CHAIN_REPO_ROOT node --test --test-name-pattern='resident missing startup acknowledgement' tests/design-map.test.mjs`.
Hypothesis before the fix: the close-only hook in `residentFailureFixture`
rejects `first` after the watchdog has bypassed its normal await. Closing and
awaiting that promise inside the same async teardown should remove the secondary
rejection while preserving the watchdog assertion. The regression requires a
real child PID, its bounded absence and only the intended watchdog failure;
that output will confirm or refute the hypothesis.

Confirmed: the async close-and-drain hook removes the secondary rejection;
AC1 passed 4/4 while retaining the watchdog failure in the isolated child.
Independent review also identified the regression's PID-file teardown ordering;
caching PIDs before assertions fixed it. A controlled failing-assertion probe
showed the old cleanup leaves a real child alive and the cached cleanup removes
it. Cause, red/green output and validation are recorded in
`docs/plans/validation-delivery/fixture-reliability/BF-MVCBI89SXSQ7.md`.
