---
id: BF-MVC2RIVBAL7X
title: Control heavy-slot wait-notice holder ages across the 130-second boundary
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
    text: "A named controlled-clock regression reproduces the old 120-to-129-second holder-age assertion at exactly 130 seconds, then asserts exact holder age and notice text. Preserve immediate reporting, silence before the one-minute boundary, reporting at that boundary and the absent-holder case without changing production display or widening timing bounds."
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='load run wait notices' tests/ops-load.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-2, unit: 5, model: gpt-6.1-sol, cycle_minutes: 12 }
---

Found during BF-MV87FDAK0OMI's nearby age-assertion review; implementation is outside that task.
`tests/ops-load.test.mjs:511-516` sets started=Date.now()-120000 and requires
`12\ds`, even though loadWaitNotice's injected `at` controls only notice cadence;
`holderText` in ops/load.mjs still reads the real Date.now(). A pause across 130s
therefore fails a correct holder display.

Hypothesis: the test controls the cadence clock but leaves the age clock live.
Reproduce with started=1000000 and reader time=1130000 while retaining the old
assertion, record command/output, then assert literal age and holder text with a
controlled reader clock. Keep production cadence and display unchanged.

Tests that prove it: a named 130s regression beside the wait-notice test, red before
fixture correction and green afterward; assert null before the reporting deadline,
correct notice exactly at the deadline, and the missing-holder message. Any child
uses a scratch HOME and cwd. Run the full suite once through the installed
side-priority slot at the end.

Agent decision (2026-10-17, yolo): record this sibling as separate found work. Why: the assigned WORKTREES fixture does not own this assertion. Alternatives: fix it in BF-MV87FDAK0OMI (rejected: expands scope); ignore the clock dependency (rejected: retains a known scheduling-sensitive assertion).

2026-10-20 unit-5 investigation: the hypothesis is confirmed. With the parent
assertion retained, started=1000000 and a test-scoped Date.now()=1130000,
`env -u NO_COLOR node --test --test-name-pattern='load run wait notices' tests/ops-load.test.mjs`
exited 1: `/pid 42, program, 12\ds, npm test/` rejected the correct
`Waiting for heavy slot: held by pid 42, program, 130s, npm test` output.
`ops/load.mjs:84-89` reads Date.now() for holder age independently of the injected
cadence clock. The fixture will control that reader clock, with literal age and
cadence expectations; production display and scheduling remain unchanged.
