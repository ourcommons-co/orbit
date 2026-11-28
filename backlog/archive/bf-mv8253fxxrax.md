---
id: BF-MV8253FXXRAX
title: Reproduce intermittent file-opener CLI test failure under suite load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled reproduction identifies and removes the suite-load failure in the file-opener CLI fixture while preserving literal quoted-path delivery, path and symlink refusals, missing-executable reporting, early exit failures, and detached persistent-viewer behavior. The regression fails before the fix and passes afterward; do not merely widen timeouts or remove assertions."
    check:
      command: node --test tests/ops-open-file.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes in its ordinary CI environment.
    check:
      command: env -u NO_COLOR -u CHAIN_PROVIDER npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-2, unit: 3, model: gpt-6.1-sol, cycle_minutes: 13, first_pass: false }
---

During NF-MV7VMKTF037Z verification, tests/ops-open-file.test.mjs test "CLI opens only allowed regular files as one literal argument and reports errors" failed in the full suite after 18.8 seconds, then passed unchanged in isolation after 15.9 seconds. The full run was stopped after independently confirmed inherited NO_COLOR failures, before its final assertion details printed. Investigate and reproduce the opener failure before changing behavior or timing thresholds.

Root-cause hypothesis (not yet confirmed): scheduler delay affects either the five-second detached-viewer
publication wait in `tests/ops-open-file.test.mjs` or the 500 ms early-exit observation window in
`ops/open_file.mjs`. Capture the exact failing assertion and child lifecycle before choosing a fix. The RFC
change does not modify either file. The known inherited-color defects have separate tasks and are not in scope.

## Tests that prove it

- Add the smallest controlled delayed-child or scheduling reproduction next to the affected opener test,
  after identifying the failing assertion; record a failing run against the parent implementation.
- Preserve failure-path checks for invalid paths, missing executables and early child failures, plus literal
  argument delivery and persistent-viewer survival. Use scratch paths, a temporary HOME and `withoutOrbitEnv`.
- Inspect sibling scheduling assumptions, record the confirmed cause and explain why the fix addresses it.

The subsequent full-suite run also passed the opener case unchanged (8.4 seconds). The local run's only
remaining failure was the separate cached-preview age assertion tracked by T-MV7ZKADK45GL.

## Unit 3 investigation (2026-10-20)

Hypothesis before the fix: the early-failure fixture races the real 500 ms launch observation timer,
not the five-second publication wait. The recorded full-suite assertion in
`docs/plans/validation-delivery/fixture-reliability/T-MV72Z1BV9W7Q.md` reports `Opened` instead of
`exit 7`. A real child deliberately exiting 7 after 750 ms should reproduce that assertion on the
parent; freezing only the CLI observation clock should let its real exit event report the failure.
If the controlled child still reports `Opened` before the observation clock advances, this hypothesis
is refuted.

Confirmed: at parent `309fc8040d7add8ed76723014625f2ccc20d9b7d`, the controlled 750 ms
child reproduced `Opened` and status `0 !== 1`. The real CLI timer returned success before the
child's real exit event; no publication timeout failed. Preloading Node's test clock only in
exit-result CLI fixtures preserves the real spawn, exit/error listeners, argument delivery and
CLI output while leaving the observation timer unadvanced. The delayed-child regression then
passed, as did all eight opener tests. BACKLOG and persistent-viewer cases keep real timers.
The CLI subprocess has a separate 10-second test watchdog, so a broken exit listener cannot hang
the test indefinitely. Fixture children use a temporary HOME and `withoutOrbitEnv`.

Sibling inspection: `tests/helpers/open-view-fixture.mjs` and the BACKLOG/ops-ui viewer callers
only check successful opens and argument delivery; they have no second assertion that an
uncontrolled child failure must beat the launch observation timer. Production opener behavior
and its 500 ms window are unchanged.

Agent decision (2026-10-20, yolo): control the observation clock only for exit-result fixtures. Why: the confirmed failure is an ordering race in the test, while the product deliberately bounds launch observation for persistent viewers. Alternatives: widen the production timer (rejected: changes responsiveness and still races host scheduling); require every viewer to exit before returning (rejected: blocks persistent viewers).
