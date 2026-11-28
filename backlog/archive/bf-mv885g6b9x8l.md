---
id: BF-MV885G6B9X8L
title: Make the resident-death fixture wait for child startup before asserting restart counts
type: BF
status: WONTFIX
owner: operator
stream: needs_operator
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A controlled delayed-start case reproduces the resident-death fixture failure before the fix and passes afterward. Distinguish child startup from resident request deadlines so death and restart assertions are deterministic, preserving bounded fallback, warning counts and child cleanup without widening timeouts.
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='resident .*bounded and falls back' tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency with CI's color environment.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

Found during T-MV7ZKADK45GL's required full suite on 2026-10-15, Node 26.3.0.
`env -u NO_COLOR npm test` returned 1 (1979 passes, two unrelated failures).
`resident death is bounded and falls back once` failed at `tests/design-map.test.mjs:1239`
with ENOENT opening the fixture's `starts` log. The named case took 2336ms.
`env -u NO_COLOR node --test --test-name-pattern='resident death is bounded' tests/design-map.test.mjs`
then passed unchanged in isolation (582ms case duration).

Hypothesis: the 300ms request deadline can expire before the Node child executes its
startup log write, so the assertion assumes a process-start acknowledgement that never
occurred. Confirm or refute using a controlled delayed-child startup before changing the
fixture. Preserve the distinct death/restart, malformed-response and timeout behavior;
do not merely tolerate a missing log or raise a wall-clock timeout.

Tests that prove it: a named delayed-start regression beside the resident failure cases,
red before the fix and green afterward, over scratch HOME and map inputs. Exercise child
death, malformed output and timeout fallback, warning counts, bounded completion and
cleanup. Run the whole suite once after the fix. Inspect sibling startup assumptions
and record further discoveries through found work.

Agent decision (2026-10-15, yolo): mint the resident startup failure separately and leave design-map code unchanged in the preview task. Why: the full suite exposed a distinct reproducible-under-load fixture assumption and the assigned task excludes design-map implementation. Alternatives: weaken the restart assertion here (rejected: hides unacknowledged startup and expands scope); ignore the isolated pass (rejected: loses observed full-suite failure evidence).

## Investigation on current main

Base `5a499b0` already contains BF-MV87RQJCY3XP's test-local request clock.
Before changing the fixture, the hypothesis is that this earlier fix also removes
the reported startup-log race: the 300 ms request timer cannot fire while child
startup and exit are observed. A controlled delay before the first log write
(unlike the existing delay after that write) should pass unchanged on this base.
A missing log, wrong restart count or timeout warning would refute that hypothesis
and justify a new fix. A passing reproduction must be recorded as already covered,
not claimed as a newly fixed failure.

The hypothesis was confirmed: with a controlled 350 ms delay before any startup
log write, all three current failure modes passed (death 1.541 s, malformed
0.909 s, timeout 0.991 s; command 3.642 s). The same injected delay in the fixture
from historical parent `9347d27` reproduced ENOENT at the starts-log read, exit 1
in 1.019 s. PR #329 (`b22f752`, merged as `fc550ec`) already separated the
request clock from real child startup/exit, and is an ancestor of `5a499b0`.
There is no new fixture fix justified by this reproduction on the dispatch base.

Suppressing only the startup acknowledgement in a temporary copy of the current
fixture failed all three modes: death required two starts but observed zero;
malformed required one but observed zero; timeout hit its unchanged 10-second
request-receipt watchdog. All four audited child PIDs were absent afterward.
The timeout negative also emitted an unhandled `embedding session closed`
rejection from the pending search, recorded separately as BF-MVCBI89SXSQ7.

Agent decision (2026-10-17, yolo): route the already-fixed premise for duplicate or coverage-only disposition and leave AC1 unmarked. Why: the runbook requires a failing reproduction on the dispatch base and forbids presenting a passing rerun as a fix. Alternatives: remove the earlier clock fix to manufacture a new red run (rejected: would misrepresent the parent); close AC1 using only the historical failure (rejected: would silently change the criterion's required new regression evidence).

Sibling inspection found no other 300 ms startup/death selector. Healthy resident
reuse reads its PID log after successful replies; the Python adapter has a 3-second
request deadline but no competing death assertion. Caller/MCP termination
observation remains owned by BF-MV8969RUQ0T0 (#11), untouched here. The found
pending-promise cleanup issue is not implemented in this task.

Full commands, timings, contention, reproduction instructions and platform
evidence are recorded in
`docs/plans/validation-delivery/fixture-reliability/BF-MV885G6B9X8L.md`
and its adjacent JSONL. Lesson: none.

## Operator disposition (2026-10-18)

Closed as **WONTFIX — already addressed by PR #329**, the backlog's supported
disposition for duplicate work. BF-MV87RQJCY3XP delivered the fixture-clock fix
in `b22f752`, merged as `fc550ec`. This dispatch produced **no new fix**;
PR #408 (`71a15e4`) published investigation and validation evidence only.

The historical ENOENT reproduction, passing current-base probes, negative-case
observations and measurement records above remain preserved. AC1 stays unmarked:
this dispatch did not deliver a new regression fix. AC2's existing mark records
the prior 2,381-test passing suite, not a new suite for this disposition. The
operator explicitly requested no further implementation or full-suite run.

BF-MVCBI89SXSQ7 remains a separate found-work task **outside the validation-delivery
sequence**. It is not part of this closure, a successor dispatch, or additional
scope for #10. BF-MV8969RUQ0T0 (#11) also remains separate.

Agent decision (2026-10-18, yolo): use WONTFIX to record the operator's already-addressed disposition and clear the pending route. Why: it closes duplicate work without claiming a new fix or marking AC1. Alternatives: mark DONE and AC1 complete (rejected: misstates what this dispatch delivered); leave BLOCKED (rejected: the operator has resolved the disposition).
