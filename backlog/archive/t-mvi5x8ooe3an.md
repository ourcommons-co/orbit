---
id: T-MVI5X8OOE3AN
title: ops-load 'final caller retains ownership when release cannot read the process table' times out waiting for the surviving descendant on macOS
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-throughput-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/ops-load.test.mjs 'load run final caller retains ownership when release cannot read the process table' no longer races the late descendant's start: the fixture or the test waits on a condition that holds whenever the descendant is live (or the cause found in step 3 of the kind's How is fixed in ops/load.mjs), and a named case reproduces the reported ordering (the unreadable failure firing before the late stub has written its start record, forced with a delayed stub start) and fails on the code before the fix. The file passes twenty times in a row on macOS."
    check:
      command: for i in $(seq 1 20); do node --test tests/ops-load.test.mjs || exit 1; done
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-1-1, unit: 7, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 633, cycle_minutes: 33, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

On the macOS runner, `tests/ops-load.test.mjs:472` ('load run final caller retains ownership when release cannot
read the process table') failed with `timed out: surviving descendant starts` at its 10 s `until`, in run
39607617411 attempt 1 (job 119251391400), on PR #543, whose diff touched nothing near ops/load.mjs or this test. The
re-run passed. It is the third known flake beside BF-MVFC51PRDC2J (ops-backlog fixture digest) and BF-MVHBIAXJUL0X
(ops-ui zshFixture teardown, done); each costs a full CI re-run on an unrelated pull request.

Found by unit 1 of run 2026-10-21-3-throughput-0-1 (EN-MVI04P87CVFC, PR #543), recorded in its unit-end `found`
list (not minted there: authorisation.mint none); minted at the program 2026-10-21-3 boundary under mint slot 1.

## Where to look

`finalReleaseFixture` (tests/ops-load.test.mjs:406) preloads a `ps` wrapper into the slot supervisor: on the first
`ps` poll after `final.end` with no other group member it spawns the `late` stub (default spawn, so in the
supervisor's process group, `unref`'d) and writes `drained.json`; on a later poll that sees the descendant's pid it
writes `late.observed` and, with `unreadable`, returns a failed `ps`. The test then expects exit 2 and waits for
`f.started('late')`, the stub's own start record.

Candidate root causes (unconfirmed; the fix starts by confirming one with evidence, per the kind's How):

1. The descendant's pid shows in `ps` as soon as it is spawned, before its node process has booted and written its
   start record, so the run can exit 2 first; if anything then signals the supervisor's process group (its exit
   path, or the release failure's cleanup), the late stub dies before it starts and `started('late')` never holds.
2. The late stub is merely slow to boot under macOS runner load and the 10 s `until` is too short; this is weaker
   evidence, since the sibling test at :446 waits on the same stub with the same bound and has not been seen to fail.

A diagnostic such as the sibling test's `t.diagnostic` (pid liveness of `drained.json`'s descendant at the timeout)
tells the two apart.

**Second sighting (2026-10-21).** PR #570, a backlog and batches report change only, run 39690923859 attempt 1:
`test-macos` failed with exactly this one test (`not ok 1254`, `timed out: surviving descendant starts`, duration
10392 ms, tests/ops-load.test.mjs:481 → :242), after the sibling 'final caller exit while descendant live: null;
events: acquired, released' diagnostic of the test before it. The failed-job rerun passed. Two in one day on unrelated
diffs, both on macOS.

## Unit 7 investigation

Root-cause hypothesis before the fix: the unreadable-release test uses the late
command's application-level start record as a liveness signal, although the real
`ps` wrapper can observe that command and fail release before its Node startup
publishes the record. A live descendant with its start writer held behind a
barrier must still retain ownership and block a waiter. If the parent assertion
continues to wait for that record and times out, while the descendant is live,
that confirms the fixture readiness dependency; an already-dead descendant would
refute this explanation and require further investigation.

A diagnostic on the unchanged parent with a 500 ms delayed stub observed the
supervisor's exit 2 with `lateStart: false`, then passed once the stub started.
A second barrier probe held Node startup until after the supervisor exited and
also completed after releasing the barrier. Neither probe observed a parent
priority error; that proposed explanation is unconfirmed.

Confirmed ordering and regression: with a real descendant paused in a preload
before its stub executes, the supervisor returns 2 for the controlled unreadable
process table and the descendant reaches its startup barrier. The unchanged
assertion then fails with `timed out: surviving descendant starts` (10,648 ms):
`node --test --test-name-pattern 'descendant start record delayed beyond release failure' tests/ops-load.test.mjs`.
The parent behavior was exercised before replacing its readiness assertion.

The fix reads the PID from the fixture's real drained-snapshot receipt, confirms
that release observed it in a later real `ps` snapshot, and checks that PID's
liveness directly. The delayed case keeps its start record unpublished through
the retained-holder and refused-waiter assertions, then releases its startup
barrier. The existing process-group teardown bounds cleanup without waiting for
a start or end record. All four final-caller cases pass after the change. This
confirms the readiness race without claiming that either historical CI descendant died; no
production change or longer timeout is needed. The neighboring successful-release
case keeps its supervisor alive and legitimately waits for the stub before
releasing it. Other late-start waits in this file have a live supervising parent;
no additional sibling was found.

Final local evidence: twenty consecutive serial final-source macOS file runs
(logs 7–26, conservatively excluding the first six runs around review changes)
passed, 41 tests per run / 820 test passes. The test source SHA-256 remained
`7e0ee8a7b3bbc73182e526a0d5a5aa74c122da9d690e441936979e34e95a5c7a`.
AC2 is discharged by final-head CI in the PR body; its local mark stays unset.
