---
id: T-MVEQ1M3RUVO2
title: Resident cleanup fixture's teardown must not end the reaper's stdin twice
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named regression drives `delayedResidentCleanup`'s path (the timed release, then the `heldResidentChild` teardown) and fails on the current helper with node:test's 'generated asynchronous activity after the test ended' / ERR_STREAM_WRITE_AFTER_END, deterministically rather than by timing; after the fix it passes, and release stays idempotent while the teardown still kills, reaps and asserts PID and group absence."
    check:
      command: "node --test tests/design-map.test.mjs tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found in CH-MVEMUCE0J54R's first hosted run (PR #418, run 39196077979, job 117879085059, Ubuntu shard 1):
`tests/design-map.test.mjs` failed with every subtest passing, on

    Error: Test hook "after" at tests/helpers/resident-cleanup.mjs:55:5 generated asynchronous activity after the
    test ended. This activity created the error "Error [ERR_STREAM_WRITE_AFTER_END]: write after end" ...

That pull request changes only tests/program-check.test.mjs and tests/program.test.mjs, which design-map.test does
not load. The open BF-MVCBI89SXSQ7 is a different design-map cleanup failure (a pending search promise rejected
after a startup watchdog), not this one.

Likely mechanism, from the source, not yet reproduced: `heldResidentChild`'s `release` is
`reaper.stdin.end('\n')`. `delayedResidentCleanup` (tests/helpers/resident-cleanup.mjs:73, used by
tests/design-map.test.mjs:1368 and tests/design-map-mcp.test.mjs:340) schedules `release` after 1200 ms, then the
after hook registered by `heldResidentChild` (line 55) calls `release()` again. A second `end(chunk)` on an ended
stream emits `ERR_STREAM_WRITE_AFTER_END` on a later tick, and the stream has no `'error'` listener, so it becomes
an uncaughtException after the test. Whether it shows probably depends on whether the pipe is already destroyed
when the hook runs. Confirm with a deterministic regression before changing the helper; a guard that makes
`release` end the stream once (or a `writableEnded` check) is the expected shape. Keep the hook's kill, reap and
ESRCH assertions.

## Tests that prove it

- A named regression that makes both releases happen in a fixed order (no sleep-based race) and rejects post-test
  activity; red on the current helper, green after the fix.
- The existing resident cleanup cases in tests/design-map.test.mjs and tests/design-map-mcp.test.mjs, unchanged.
- The full suite once at the end.

## Investigation

Root-cause hypothesis (before the fix): `release` at `tests/helpers/resident-cleanup.mjs:54` calls
`reaper.stdin.end('\n')` unconditionally. The timer ends stdin first, then the after hook at line 55
ends it with another chunk. An ended but not yet destroyed pipe emits `ERR_STREAM_WRITE_AFTER_END`
on a later tick, after the hook completes. A regression that fires the timer explicitly and defers
successful pipe destruction should reproduce the reported node:test diagnostic; if it does not,
this hypothesis is not yet confirmed. Keep actual child termination, reaping and ESRCH checks real.

Execution plan:
- [x] Add and run the named regression on parent helper code; record the red result.
- [x] Make release idempotent, rerun the regression and both design-map files, and search for siblings.
- [x] Run the full suite once through the load gate, mark the criteria, and prepare the reviewed PR.

Confirmed before changing the helper, on parent `284cc28`: `node --test
--test-name-pattern='T-MVEQ1M3RUVO2' tests/design-map.test.mjs` exited 1. The named test body passed;
node:test then failed the file with `Test hook "after" at tests/helpers/resident-cleanup.mjs:55:5
generated asynchronous activity after the test ended` and `ERR_STREAM_WRITE_AFTER_END`.
The test invokes the actual scheduled callback before teardown and defers only successful pipe
destruction; writes, errors, Python reaping, process signals and absence assertions remain real.

Agent decision (2026-10-19, yolo): Guard release with stdin.writableEnded. Why: the stream already records whether end was called, so both callers can safely release without new state. Alternatives: a separate released flag (rejected: duplicates stream state); an error listener that ignores write-after-end (rejected: hides the duplicate write instead of preventing it).

The same regression command exits 0 after the guard, without post-test activity. The fix prevents the
second chunk from reaching an ended stream and leaves the teardown's SIGKILL, reaper close status,
PID ESRCH and process-group ESRCH checks unchanged. The existing surviving PID/process-group tests
still cover the failure path where cleanup must reject at its deadline without killing the survivor.

Sibling search: inspected all `stdin.end(`, `setTimeout(release` and resident-helper callers in
tests, ops and plugin code. Both delayed cleanup callers share this fixed helper; nearby MCP EOF
paths end stdin once. No additional sibling defect or found-work task identified.

Lesson: none. The violated invariant is captured by the named regression.

AC1 validation: `node --test tests/design-map.test.mjs tests/design-map-mcp.test.mjs` exited 0:
196 passed, 0 failed, 0 skipped. Independent code review found no issues; Node 22 runtime validation
is delegated to the repository's hosted CI (local Node is 26.3.0).

AC2 validation: `bin/orbit load run --priority side -- npm test` exited 0: 2,399 passed,
0 failed, 0 skipped across 105 test files. The full suite ran once, at the end of the unit.
