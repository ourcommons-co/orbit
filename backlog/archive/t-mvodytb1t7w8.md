---
id: T-MVODYTB1T7W8
title: Synchronize the LOAD post-salvage PTY test with action readiness
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled readiness-ordering test reproduces the LOAD post-salvage PTY fixture losing its first s action before fixing. The existing post-salvage test then reliably observes exactly one salvage event followed by completed and published reload generations, even when initial row visibility precedes action readiness. Keep the real fzf and LOAD producer.
    check:
      command: "node --test --test-name-pattern='remaining producer: LOAD publishes its delayed post-salvage refresh|LOAD salvage readiness:' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: A missing action-readiness signal fails with a bounded diagnostic rather than silently skipping the key; pending-refresh salvage remains suppressed and Escape returns with terminal restoration. Do not fix by retrying s, lengthening polling/deadlines, weakening the expected trace, or enabling salvage during a pending refresh.
    check:
      command: "node --test --test-name-pattern='LOAD salvage readiness:|remaining producer: LOAD suppresses salvage|remaining producer: LOAD enables salvage' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17548-18d3-71a2-9993-57b8aa08b6cc, usage: { input: 96156, cache_read: 2357248, output: 13688 } }
---

Found during T-MVOC83S8KFZ0's affected-file run on macOS/fzf 0.74.4. Of 342 checks, 341 passed;
`remaining producer: LOAD publishes its delayed post-salvage refresh and resumes timed refreshes`
failed in about 4.3 seconds with actual trace `initial-started, initial-completed, reload-started,
reload-completed, reload-started, reload-completed`, missing the expected `salvage` event. No LOAD
production code or post-salvage test was changed by that task.

`remainingRefreshPicker` sends `s` after seeing `LOAD_GENERATION_0`; `_ops_load_view` disables `s`
until fzf's load event and during refresh. The initial row can be visible before that event, or the
next timer may start before input reaches fzf. Trace that ordering with a controlled barrier before
choosing a readiness handshake. The fixture must distinguish a swallowed action from a successful
post-action reload; a green rerun alone is not a fix. Existing 10-second PTY and 15-second subprocess
bounds must stay bounded, with no retry or larger timer used to hide the race.

Relevant files: tests/ops-ui.test.mjs (`remainingRefreshPicker` and the named post-salvage test),
tests/helpers/sibling-producer-fixture.mjs, tests/helpers/sibling-producer-pty.py, and
ops/ops_menu.zsh (`_ops_load_view`). Keep production serialization introduced by T-MVOB5NZW6RXH.
Add named `LOAD salvage readiness:` cases beside these tests, with a failed/missing readiness
control and no real salvage of operator processes. Record a deterministic parent failure and one
root-cause hypothesis before fixing; consult the routed design map. No template changes.

The acceptance patterns already include existing tests, so they may pass in an idle single-file
run before this is fixed; that is the observed timing-dependent false confidence. The new controlled
readiness-ordering case, with its recorded parent failure, is required by AC1.

Agent decision (2026-10-26, yolo): capture the LOAD test readiness race separately. Why: the failing trace omitted the action entirely while all refresh producers completed, outside the worktree picker change. Alternatives: weaken the expected salvage trace (rejected: would stop testing post-salvage publication); expand this picker fix into LOAD (rejected: requires its own readiness trace and risks the existing salvage gate).

## Reproduction and hypothesis (before fixing)

Parent: `762670e9eace39d45e824f998897203a8746a272`, macOS, fzf 0.74.4.
Added only a controlled regression and instrumentation: hold the initial producer pipe open
after publishing its rows and exit marker; send the existing first `s`, then ctrl-g. The real
fzf consumes ctrl-g after `s` and releases EOF, so initial `load` cannot precede that action.

Command: `node --test --test-name-pattern='LOAD salvage readiness: row visibility' tests/ops-ui.test.mjs`.
Observed exit 1, 1 failed test (4840 ms): expected `salvage` after `initial-completed`, actual
`initial-started, initial-completed, reload-started, reload-completed, reload-started, reload-completed`.
All three generation rows were published; the action was lost, not its subsequent producer.

Root-cause hypothesis: `remainingRefreshPicker` equates visible `LOAD_GENERATION_0` with action
readiness, while `ops/ops_menu.zsh:787-789` unbinds `s` until `load` and during reload. The
initial pipe can still be open when its first row is visible. Even a load marker alone could
become stale if a timer starts before input arrives. Confirm by observing the load binding
after the controlled early key has been consumed, then synchronizing one action with that
binding while reserving its timer window. Refute if the controlled first key runs salvage
before EOF, or a readiness-reserved action still disappears.

Plan: retain the EOF ordering control; add a fixture-only readiness reservation at the real
load binding and a bounded PTY wait; retain a deliberately unsynchronized negative control;
test a missing signal and the existing pending-refresh/Escape cases; run affected tests and
both local criteria, then publish conditional closure with suite evidence from CI.

## Resolution

The controlled negative still loses `s` before EOF, while the same row-before-EOF ordering
passes with one readiness-gated `s`. This confirms the hypothesis. The LOAD fixture appends
a transform to the existing fzf `load` binding after production `rebind(s)`. For only the
generation with a requested action, it unbinds the timer and publishes a unique readiness
header. The PTY driver waits for that header before sending the key once. This reservation
prevents a fresh timer from making the signal stale. At s dispatch the fixture rebinds the
timer immediately before the untouched production action chain, so production must still
pause its own timer. Subsequent loads use the original timer.
The production LOAD code is unchanged, and salvage remains stubbed before any process inspection.

AC1: exit 0, 4/4 tests. AC2: exit 0, 5/5 tests. The missing-signal control reports
`PTY deadline awaiting action readiness 'LOAD_ACTION_READY_0' after 'LOAD_GENERATION_0'`
at the unchanged ten-second bound, with no input or salvage. The unsynchronized control
continues to prove that completed reloads alone are insufficient. Pending-refresh suppression
and Escape terminal restoration pass. AC3 remains conditional on the final PR head's CI.

Review mutation check: removing only production `s:unbind(every(...))` initially survived the
fixture reservation. Ending the reservation at s dispatch restores coverage: the same runtime
mutation fails the post-salvage test (~3060 ms), missing LOAD_GENERATION_1, with trace
`initial-started, initial-completed, salvage, reload-started, reload-started, reload-completed`.
No production file was edited for this check.
The two new exact-trace controls also reserve generation 2 for Escape after polling has
already resumed and published. A review scheduling control delaying only Escape by 700 ms
exposed a legitimate trailing reload otherwise; this reservation preserves their exact traces
without changing a timer or weakening the expected events.

Agent decision (2026-10-26, yolo): reserve the requested action window in the fixture's real load binding and wait for a generation-specific readiness header. Why: row visibility precedes readiness, and an unreserved marker can go stale before the next timer. Alternatives: add sleeps or retry s (rejected: masks ordering and can run salvage twice); change production gating (rejected: serialization is correct and must remain intact).

## Design map

Routing: bugfix/BF, no explicit tags or overrides; testing-and-verification,
code-design-and-refactoring, reliability-and-operations.

- Project query: `LOAD salvage fzf refresh serialization and PTY action readiness tests`.
  Result: no project map configured.
- testing-and-verification: `Use controlled barriers and observable readiness to reproduce race conditions deterministically in integration tests`.
- code-design-and-refactoring: `Fix synchronization at the test fixture boundary without changing correct production behavior`.
- reliability-and-operations: `Bound readiness waits and report missing signals explicitly instead of retrying actions`.

All three domain searches failed validation before returning rows: RFC procedure entries
(including RFC6749-11.2.1-PARAMETER_REGISTRATION_TEMPLATE) report
`RFC directive for PROCEDURE must not have a label`. No fitting directives found; no gets or
rephrased queries, and no map contents changed.

## Sibling search and found work

Reviewed sibling PTY inputs and nearby unbind/rebind bindings. TOKENS and merge-queue fixtures
only send Escape, which remains bound. LOAD's post-pending-refresh `s` used the same visible-row
assumption and now uses the handshake. The worktree picker manual ctrl-r tests also wait on
visible rows while `_wt_pick` gates ctrl-r on load; captured as T-MVOFNH7BFCRS,
`Verify worktree picker PTY manual-refresh readiness before sending ctrl-r`, for its own controlled
trace without expanding this task.

Lesson: none (the violated readiness invariant is covered by regression tests).
