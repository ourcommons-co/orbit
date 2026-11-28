---
id: BF-MWESTRQOJVVM
title: Make the shared backlog observer watch-update regression deterministic under concurrent load
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A controlled scheduling regression reproduces the intermittent failure of tests/backlog-state.test.mjs: observer concurrent startup and subscribers share a collector; direct writes arrive through watchers. It fails on the parent and passes after the cause is fixed, preserving the shared-owner, real watcher update and subscriber assertions. The test 'a task edit made at any step of a watch subscription reaches its subscriber' in tests/backlog-state.test.mjs is that regression: it holds the observer at the step the trace identifies, writes the edit, releases it and waits on events, not a timer."
    check:
      command: "grep -q \"^test('a task edit made at any step of a watch subscription reaches its subscriber'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: regression-test
    text: "An observer that exits or never publishes the requested task edit is diagnosed as an explicit failure naming the missing update or exited observer; the fixture does not accept the initial snapshot as success or leak its observer process. The test 'a watch subscription whose observer exits fails naming it' in tests/backlog-state.test.mjs proves it: the owner is killed after the first snapshot, the helper fails naming the exit (not a missing update), and neither the owner nor the watch child is left running."
    check:
      command: "grep -q \"^test('a watch subscription whose observer exits fails naming it'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: lib/backlog-state.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
    - { kind: fixture, ref: tests/helpers/slow-backlog-observer.mjs }
  outputs:
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC1, AC3] }
    - { kind: fixture, ref: tests/helpers/slow-backlog-observer.mjs, ac: [AC1, AC3] }
  effects:
    writes: [tests/backlog-state.test.mjs, tests/helpers/slow-backlog-observer.mjs, ops/backlog_observer.mjs, changelog.d/bf-mwestrqojvvm.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at 086665a8)

Still wanted. The flaky case (tests/backlog-state.test.mjs, about lines 187-213) is unchanged, with its 10 s timer
at about line 202. Both checks used to pass with nothing done: each ran the whole file and named no test. Each now
greps for a named test at the start of a line, so both fail today.

A hypothesis to test first, from reading the code: after a `rename` event the watcher is closed
(ops/backlog_observer.mjs line 185) and re-armed only after the next reconcile. A write landing in that gap is not
seen until the 30 s pass. Confirm or refute it with a trace before fixing; if it is refuted, find the cause the
trace shows and say so in the pull request.

Why the failure is silent today: a subscription that loses its observer resolves quietly
(lib/backlog-state.mjs, about lines 76-81), so the watch command exits 0, and the fixture, which never listens for
that exit, fails only at its timer with "watch update missing". AC3's test makes that an explicit failure.

Points: 3. Complex: cross-process scheduling. The changelog fragment is created only if ops/backlog_observer.mjs
changes. The criterion ids run AC1, AC3, AC2; that is how they were minted and they are not renumbered.

Several open tasks write the observer and its test file (ops/backlog_observer.mjs, lib/backlog-index.mjs,
tests/backlog-state.test.mjs): BF-MWAO0VWN2PXJ, BF-MWAOFV7Z8OAT, BF-MWESTRQOJVVM, BF-MWG7D4XQ1M07, BF-MWG7D566WWFH,
EN-MWX9MMLK1GIH and BF-MWYBSBJVBYLC. None is a prerequisite of another; whichever lands later merges `origin/main`
first. EN-MWX9MMLK1GIH's first criterion relies on this file's existing tests unedited, so this
task is better landed before it.

The existing observer concurrent-startup/watch test timed out in the affected selection for BF-MWAO0WEUXNE7, while both acceptance runs and an isolated rerun passed unchanged. Reproduce with controlled scheduling and identify whether watch delivery or fixture readiness is responsible; preserve real update assertions.

## Evidence and hypothesis to test

Found during BF-MWAO0WEUXNE7's 21-file affected selection, on 2026-11-13. The existing concurrent-startup/watch
case failed after 12021 ms. Both exact task acceptance checks passed unchanged, and the isolated command
`node --test --test-name-pattern='observer concurrent startup and subscribers share a collector' tests/backlog-state.test.mjs`
passed in 2565 ms. A later unchanged full-file run also passed that case, taking 10701 ms including setup.
The last AC2 confirmation also failed with `Error: watch update missing` at the 10-second fixture timer,
while the association regression cases passed. These are observations, not a proven load-related cause or proof that increasing a deadline is appropriate.

Trace watcher registration, subscription readiness, event delivery and snapshot publication under a controlled gate
before fixing. Distinguish a production lost-update race from fixture scheduling. Do not replace the task-edit
assertion with an initial-snapshot assertion, add a sleep, or widen a deadline without establishing what it bounds.
The association collector's task-file I/O change is outside this follow-up.

## Tests that prove it

- A named controlled-scheduling case next to the current watch case; run it on the parent to establish failure.
- An exited or deliberately stalled observer must fail explicitly and be cleaned up; no last-good snapshot as success.
