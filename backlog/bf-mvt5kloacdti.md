---
id: BF-MVT5KLOACDTI
title: Start the worktree picker test driver's startup deadline after the fixture's hold, so the refresh test passes under host load
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MVSUJ8QNOGZA]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "'worktree picker refresh: controlled child scheduling preserves two real automatic generations' in tests/ops-ui.test.mjs passes three runs in a row on a host whose load average is at least 30, and still fails when the picker publishes before the held child starts (its `publications[0].at >= 6000` bound) or skips the three-second idle gate (its `>= 2900` bound). When the PTY run ends with no publication, its assertion message says so and names the deadline that expired, not only the raw terminal output."
    check:
      command: "grep -qF 'worktree picker refresh: a startup hold longer than the PTY startup phase still reaches every publication' tests/ops-ui.test.mjs && node --test --test-name-pattern 'worktree picker refresh' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 240
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/helpers/sibling-producer-pty.py }
    - { kind: path, ref: tests/helpers/worktree-refresh-fixture.mjs }
    - { kind: path, ref: tests/ops-ui.test.mjs }
  outputs:
    - { kind: fixture, ref: tests/helpers/sibling-producer-pty.py, ac: [AC1] }
    - { kind: path, ref: tests/ops-ui.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/helpers/sibling-producer-pty.py, tests/helpers/worktree-refresh-fixture.mjs, tests/helpers/sibling-producer-fixture.mjs, tests/ops-ui.test.mjs, tests/fixtures/review-coverage-extra/sibling-producer-pty.json]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 8d7d78b2)

Partly done, with one cause left. BF-MVSUJ8QNOGZA is DONE (#1054), and a later commit gave the PTY driver phased
deadlines and a message that names the deadline when nothing is published, which meets the last sentence of AC1.
The test is now at about line 3710 of tests/ops-ui.test.mjs (not "near 3100"), and the hold it uses was raised to
8000 ms, so the criterion's `>= 6000` bound now reads `>= 8000` in the test.

**The cause that remains.** The driver's start-up phase begins when the PTY starts
(tests/helpers/sibling-producer-pty.py line 21, `deadline = started_at + 10`), and the fixture's deliberate hold
(tests/helpers/worktree-refresh-fixture.mjs, the `sleep` of the start-up delay) runs inside that phase. With an
8 s hold, about 2 s are left for sourcing the shell layer, the producer's gate and the picker entering raw mode.
Under load that budget runs out first.

**The criterion's check is replaced.** The old one ran the existing test three times and needs a host at load 30,
which a worker may not create; on this machine it passed three times out of three. The fix is deterministic
instead: the fixture writes a marker file straight after its hold, and the driver restarts its start-up phase
once when that file appears. The new test, 'worktree picker refresh: a startup hold longer than the PTY startup
phase still reaches every publication', uses a hold of 10.5 s, longer than the whole phase, and asserts the three
publication markers in order. It fails on the code before the fix whatever the load, with the driver's own
"deadline awaiting producer/raw readiness" message. The check greps for it and runs the picker-refresh tests by
name, so it fails today.

The project's history has a rule for this driver (PHBEAC8533B14AD8CD12B4-S1-DEADLINE_ENV_OVERRIDE_FOR_FAILURE_MODE):
its deadline override in the environment may only shorten the default. Keep that; the restart after the hold
marker is the only thing that moves the deadline later, and it happens once.

No coverage map has a row for the Python driver, so a change to it alone selects no test: add the row (the file
listed last in the spec's writes, which this task creates). These PTY tests need macOS with fzf; the Ubuntu
runners install none and skip them, hence `macos-only`. Points: 2. tests/ops-ui.test.mjs is written by several
open tasks (BF-MVUTZYVQIA76, BF-MWG795346J41, BF-MWU26XM5KJM5): no prerequisite among them; whichever lands later
merges `origin/main` first.

The PTY test 'worktree picker refresh: controlled child scheduling preserves two real automatic generations'
(tests/ops-ui.test.mjs, near line 3100) holds the picker's child for 6 s (`startupDelayMs: 6000`), then expects
three publications (WT_INITIAL, WT_GENERATION_1, WT_GENERATION_2) and six producer trace events across the real
three-second idle gate. Under host load the PTY run ends first: the result has events `['producer-started-before-raw']`,
no publications and an empty trace, and the assertion message is the whole raw terminal output.

Evidence (2026-10-29, macOS, load average 86–141): it failed three runs out of three, 10–26 s each. One run was
alongside other test files, two were the test on its own. One of the two lone runs had ops/backlog_view.mjs and
ops/readiness.mjs back at origin/main's c40e9542, so the change in flight then (EN-MVRUA1RRAF8T) did not cause it.
Its sibling 'ctrl-r cannot replace a pending producer' is BF-MVSUJ8QNOGZA. Whether CI's Ubuntu shards miss the
deadline too was not checked.

Fix shape: find which deadline expires first under load (the sibling PTY driver's bound in
tests/helpers/sibling-producer-pty.py, or the fixture's own), and bound it by observed readiness, as
BF-MVOYLJCGV8IB did for the delayed worktree refresh tests, rather than by a wall-clock total. Keep the 6000 ms and
2900 ms properties the test was written to pin.

## Tests that prove it

- tests/ops-ui.test.mjs: the named test, three runs in a row under load, and still failing when either bound it pins
  is broken.

Operator decision (2026-10-29, at the Tranche 2 review): depends on BF-MVSUJ8QNOGZA, its sibling in the same
picker-refresh fixture, so the two under-load repairs land in sequence from the same understanding of which
deadline expires first, instead of two units editing one fixture at once. Not a duplicate: a different test and
a different bound.

Additional local observation (2026-10-30, T-MVTZXBIYE5NM): the unchanged controlled-child-scheduling assertion
failed once in a 20-file batch with test concurrency 2: 939 tests passed and this case failed after 10.48 s.
The child exited with status 1; its diagnostic was `PTY deadline before all keys were sent; awaiting 'WT_INITIAL';
next publication 'WT_INITIAL', last observed None`, with no publications. The same test passed unchanged on an
immediate targeted rerun in 15.17 s, observing all three publications and six producer events. The fixture now
holds startup for 8000 ms. This was local evidence, not a CI-red run; no duplicate task was minted.
