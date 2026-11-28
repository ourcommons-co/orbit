---
id: T-MVUH7MUCGSFF
title: Gate Ops menu caller-kill teardown on preview writer readiness
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a controlled four-second PTY startup delay, the existing 'after the caller kills the driver' case first observes its preview writer, then kills the driver and proves the owned writer stopped before scratch deletion while the unrelated sentinel survives. Keep failing-parent evidence; do not solve this by increasing callerTimeout or skipping the case."
    check:
      command: "OPS_UI_TEST_START_DELAY=4 node --test --test-name-pattern='after the caller kills the driver' tests/ops-menu-pty-teardown.test.mjs"
      expected_exit: 0
      timeout_s: 60
  - id: AC2
    done: true
    text: "A named missing-writer readiness case fails with a bounded, actionable startup diagnostic and cleans up the recorded PTY session; the ordinary-return, driver-deadline, caller-kill and failed-ownership-query cases still pass."
    check:
      command: "rg -qF 'missing-writer readiness' tests/ops-menu-pty-teardown.test.mjs && node --test tests/ops-menu-pty-teardown.test.mjs"
      expected_exit: 0
      timeout_s: 60
  - id: AC3
    covers: suite-green
    text: "The final PR head's required ci-ok passes; record its run id, head SHA and result in the PR body."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: 72fa31d970a744d5b24220d6dd7b1b10, usage: { input: 1085694, cache_creation: 0, cache_read: 3656704, output: 23847 } }
---

Found during T-MVTYS1IBRLHL's affected-test run on 70cac95d: the existing Ops menu
caller-kill teardown case failed after 8196 ms under concurrent local test load,
while a focused rerun of the unchanged case passed in 4433 ms. That PATH-rule
change only adds a comment to this file; it does not change this test's behavior.

The case passes callerTimeout: 3000 to onTty before it has observed the writer.
The driver is started by spawnSync in tests/helpers/ops-menu-pty.mjs, while
teardownCase.identity() in tests/ops-menu-pty-teardown.test.mjs waits up to five
seconds for the writer file only after onTty has returned. Hypothesis: a slow
startup lets the caller kill the PTY driver before the preview writer can start,
so the regression never reaches the teardown boundary it claims to test.
The controlled reproduction confirms the missing-readiness boundary:
`OPS_UI_TEST_START_DELAY=4 node --test --test-name-pattern='after the caller kills the driver' tests/ops-menu-pty-teardown.test.mjs`
exited 1 in 8.95 seconds, with ENOENT reading the control folder's `writer` at
`teardownCase.identity()` (line 71), called at line 112. Record failing-parent
evidence again before implementing the fix; refute this hypothesis if an observed
writer is published before the kill and the same failure still occurs.

Reproduce first on the unchanged parent, record the failure and location, then
consult the routed design map before a minimal fixture-only fix. Start the
caller-kill phase from observed writer readiness, retaining an independent bound
for failed startup. Preserve the session ownership checks and unrelated sentinel;
do not increase timeouts, add retries, or change production Ops behavior.

Related: BF-MVTHB30KYNOC investigates cumulative per-key driver deadlines, a
different boundary; BF-MVOOB8PGIOLP introduced whole-session teardown. Neither is
a prerequisite. Check overlap before implementation without entering another
agent's worktree. The existing helper already has a controlled startup delay, so
no stress harness or machine saturation is needed.

## Tests that prove it

- Run AC1 against the parent with the four-second startup delay and retain the
  failing output; after the fix, assert writer identity is observed before the
  driver kill, the writer is gone after cleanup, scratch stays absent and the
  unrelated sentinel remains alive.
- Add a named never-ready writer case with a bounded readiness failure and
  recorded-session cleanup; assert the error describes startup rather than
  treating a missing writer file as successful teardown.
- Run the full teardown test file and affected tests, using scratch HOME and
  repositories with inherited ORBIT_* removed. Use CI for suite-green.
- Search nearby caller-timeout fixtures for the same readiness race and capture
  siblings without expanding this implementation's scope.

Mint validation: backlog lint passes. AC1 fails on the current code as required;
AC2 requires the new negative case before running the retained file. AC3 remains
for CI. The controlled delay uses an existing fixture hook, not host saturation.
