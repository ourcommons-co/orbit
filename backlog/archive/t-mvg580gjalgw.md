---
id: T-MVG580GJALGW
title: Control the persistent-viewer fixture lifetime across parent scheduling pauses
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-2, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled regression delays the test parent after the opener CLI returns and still proves that a persistent viewer survives that return and exits naturally after release. It fails before the fix at the existing survival assertion and passes afterward. Preserve the real CLI launch deadline and detached child lifecycle; do not widen sleeps, remove assertions or use a permanent live viewer. Clean up fixture processes on failure."
    check:
      command: node --test tests/ops-open-file.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes at ordinary concurrency.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-1-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 630, cycle_minutes: 18, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found in program mint slot 7 during unit 3's sibling review. The existing
`a persistent viewer outlives the opener CLI without blocking the view` case
in `tests/ops-open-file.test.mjs` uses a viewer that ends after 2000 ms and
asserts the finished file is absent after the parent resumes from spawnSync.
The parent can be descheduled until the viewer has already ended.

Controlled reproduction at 337d21c: a test-only Node preload wraps spawnSync
and pauses only its parent for 2500 ms after the open_file.mjs CLI returns.
The viewer, CLI and both clocks remain real. The selected existing test fails
at its survival assertion with `true !== false` and message
`the CLI returns while the viewer is still running` (3360.139 ms).
Command: `node --import ./node_modules/.cache/unit3/delay-persistent-parent.mjs --test --test-name-pattern='a persistent viewer outlives' tests/ops-open-file.test.mjs`.
The preload's relevant body is recorded in the finding unit's evidence document.

Root-cause hypothesis, confirmed by that controlled scheduling pause: the test
compares a child's fixed lifetime with the parent's next scheduling opportunity,
rather than controlling when the viewer is allowed to finish. This is separate
from BF-MV8253FXXRAX's exit-result observation-clock race. Keep the real persistent
viewer test; investigate a ready/release handshake and failure-path cleanup.

Tests that prove it: the controlled parent-pause regression; real CLI return
while a viewer remains alive; release followed by natural child exit; cleanup
when an assertion fails. Inspect sibling lifetime assumptions without expanding
this task into unrelated fixtures. No production behavior change is requested.

## Unit 4 investigation

Hypothesis before the fix: the viewer's fixed 2000-ms lifetime can expire
while the test parent is descheduled after the real CLI returns. A named
2500-ms parent-only pause should fail at the existing survival assertion;
holding the viewer until explicit release should make the same case pass
without changing the CLI clock, launch deadline or detached lifecycle.

Confirmed on base 0394018 with only the named pause case added:
`env -u ORBIT_MAIN node --test --test-name-pattern='2500-ms parent scheduling pause' tests/ops-open-file.test.mjs`
exited 1 at the original survival assertion, `true !== false`, with message
`the CLI returns while the viewer is still running` (3436.023 ms).

Agent decision (2026-10-24, yolo): use an atomic PID-ready file and explicit release file for the real detached viewer, with finally cleanup and a separate injected-assertion case. Why: the parent controls viewer exit independently of scheduling, and the tests prove natural exit and failure cleanup. Alternatives: extend the fixed viewer timer (rejected: another scheduling pause can still outlast it); mock the persistent CLI clock (rejected: loses the real bounded-detach coverage).

The same named pause case passes after the handshake fix. The unchanged
500-ms production observation timer and 10000-ms CLI fixture timeout stay
real. The viewer publishes readiness atomically, waits for release, and
publishes `finished` on natural exit; the test also waits for its PID to
disappear. A finally block releases/terminates survivors and waits for a
known viewer to exit, including an injected assertion before release. A
late-starting viewer exits if its fixture directory has already been removed.

Local verification: all 10 opener cases pass, including the 2500-ms pause
and failure cleanup; the combined affected opener/backlog-lint and scan run
passes 13/13. Backlog lint passes. Sibling review of the opener cases and
open-view fixture found no other fixed-lifetime survival assertion; the
delayed exit-7 case already controls its separate observation clock.
AC2 remains locally unmarked; suite-green comes from final-head CI in the PR.
