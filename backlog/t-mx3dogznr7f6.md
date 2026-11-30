---
id: T-MX3DOGZNR7F6
title: Investigate PTY cleanup process-snapshot timeouts under concurrent tests
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A controlled regression reproduces a process-snapshot timeout during PTY cleanup, fails before the fix and passes afterward. Reliable snapshots under the supported delay/load permit cleanup; an unreadable snapshot still refuses deletion and never signals unowned processes. Completion-toast behavior and missing-prompt, child-failure and deadline checks remain intact."
    check:
      command: "rg -q 'PTY cleanup snapshot remains reliable under controlled load' tests/ops-ui.test.mjs && node --test --test-name-pattern='completion.toast|PTY ownership|PTY cleanup snapshot' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/ops-ui.test.mjs }
    - { kind: path, ref: tests/helpers/open_view_processes.py }
  outputs:
    - { kind: interface, ref: Reliable and conservative PTY cleanup snapshots, ac: [AC1] }
  effects:
    writes: [tests/ops-ui.test.mjs, tests/helpers/open_view_processes.py, tests/helpers/ops-menu-pty.mjs]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Diagnose and fix the PTY cleanup process-query timeout found during BF-MWYRXBX9E8K6's affected tests. This initiative explicitly includes CI flake killers. Preserve ownership refusal checks; do not merely increase timeouts or skip the test.

## Evidence

On commit 822afa36a022430bd9ccea121beb783d86211dbc, the 106-file affected selection run with `node --test --test-concurrency=4` failed the after-hook of `completion toast: a success returns to the menu at once, a failure waits for a key` in tests/ops-ui.test.mjs. `tests/helpers/open_view_processes.py:27` raised `process snapshot is unknown`: `/bin/ps -ww -o pid=,uid=,stat=,pgid=,tty= -A` timed out after 2 seconds, status -9, empty stdout/stderr. `tests/helpers/ops-menu-pty.mjs:123` asserted cleanup exit 0 but observed 1. The same named test passed alone immediately afterward (1/1, about 2.3 seconds). No Ops runtime or test file changed. The assertion was cleanup, not the toast behavior previously addressed by archived BF-MV01GUS3CILT; an isolated pass does not explain the timeout.

## How and tests that prove it

Follow templates/kinds/bugfix.md. Capture process snapshot timing under controlled delay or load, then state one root-cause hypothesis before edits. Use the PTY ownership test fixtures to reproduce the slow successful snapshot and genuinely unreadable snapshot separately. Prove the AC1 regression red on the parent, preserving refusal to delete scratch state when ownership is unknown and avoiding unsafe process signalling. Retain missing-prompt, child-failure and deadline negatives. Run affected files and final-head CI, recording environment and repetitions. A passing check without a controlled reproduction does not close this task.
