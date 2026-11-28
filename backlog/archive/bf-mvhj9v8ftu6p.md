---
id: BF-MVHJ9V8FTU6P
title: tests/ops-ui.test.mjs zshFixture teardown throws EPERM on macOS while a killed process group is being reaped
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/ops-ui.test.mjs's `endGroups` treats EPERM from `kill(-pgid, sig)` as a group still being reaped: it keeps polling until ESRCH or its 2 s deadline and then returns, so the teardown's `rmSync` (with its retries) runs; ESRCH is still a group already gone, and any other error still fails the test. A test drives `endGroups` with an injected `kill` through EPERM, EPERM, EPERM, ESRCH (one SIGKILL then polls), a group that stays EPERM (returns at the deadline), and EINVAL (throws); it is red against #496's `endGroups`."
    check:
      command: node --test --test-name-pattern "zshFixture teardown" tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the managing session watching program 2026-10-21-1 (2026-10-21). Unit 1's pull request #499, run
39536084521, attempt 1: `test-macos` failed two tests in tests/ops-ui.test.mjs, `result line: after an action the
reopened header carries its line; a fresh ops has none (delayed action)` (the test that hit ENOTEMPTY on #490) and
`terminal row: the row and esc return to the shell, and _ops_run appends each action to the activity log`, both
`failureType: 'hookFailed'`, `error: 'kill EPERM'`. All three Ubuntu shards passed. The unit's change (a new
chain/turnaround.mjs) does not touch the Ops UI.

**Cause.** #496 (BF-MVHBIAXJUL0X, e5ba1aa) added `endGroups`, which SIGKILLs each fixture process group and polls
`kill(-pgid, 0)` until the group is gone, treating any error but ESRCH as the test's failure. macOS answers EPERM to a
signal sent to a process group whose members are exiting and being reaped; the same file already allows it in the
progress-cancellation test ("macOS can briefly report EPERM while the group is being reaped"). So #496 traded its
ENOTEMPTY flake for an EPERM one, on the same tests, on every pull request that runs the Ops UI tests on macOS.

**Fix.** `endGroups` takes `kill` as a parameter (default `process.kill`), counts EPERM as still going, and returns at
its deadline; the removal's `maxRetries` covers a writer that outlives the wait. A unit test drives it with an
injected `kill`.

**Not covered by program 2026-10-21-1's standing decision,** which names only BF-MVFC51PRDC2J and BF-MVHBIAXJUL0X's
ENOTEMPTY. Unit 1 recorded its rerun as an ordinary CI failure round, which is right.

## Tests that prove it

- The injected-kill test: EPERM then ESRCH, persistent EPERM to the deadline, EINVAL thrown.
- The two existing zshFixture teardown tests still pass (a writer ended; a group already gone).
