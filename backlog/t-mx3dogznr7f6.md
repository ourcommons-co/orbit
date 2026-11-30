---
id: T-MX3DOGZNR7F6
title: Investigate PTY cleanup process-snapshot timeouts under concurrent tests
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22d15-4460-7ac3-8175-06c4ee57a1d4, usage: { input: 56853, cache_read: 817920, output: 4828 }, context_pct: 14.7 }
---

Diagnose and fix the PTY cleanup process-query timeout found during BF-MWYRXBX9E8K6's affected tests. This initiative explicitly includes CI flake killers. Preserve ownership refusal checks; do not merely increase timeouts or skip the test.

## Evidence

On commit 822afa36a022430bd9ccea121beb783d86211dbc, the 106-file affected selection run with `node --test --test-concurrency=4` failed the after-hook of `completion toast: a success returns to the menu at once, a failure waits for a key` in tests/ops-ui.test.mjs. `tests/helpers/open_view_processes.py:27` raised `process snapshot is unknown`: `/bin/ps -ww -o pid=,uid=,stat=,pgid=,tty= -A` timed out after 2 seconds, status -9, empty stdout/stderr. `tests/helpers/ops-menu-pty.mjs:123` asserted cleanup exit 0 but observed 1. The same named test passed alone immediately afterward (1/1, about 2.3 seconds). No Ops runtime or test file changed. The assertion was cleanup, not the toast behavior previously addressed by archived BF-MV01GUS3CILT; an isolated pass does not explain the timeout.

## How and tests that prove it

Follow templates/kinds/bugfix.md. Capture process snapshot timing under controlled delay or load, then state one root-cause hypothesis before edits. Use the PTY ownership test fixtures to reproduce the slow successful snapshot and genuinely unreadable snapshot separately. Prove the AC1 regression red on the parent, preserving refusal to delete scratch state when ownership is unknown and avoiding unsafe process signalling. Retain missing-prompt, child-failure and deadline negatives. Run affected files and final-head CI, recording environment and repetitions. A passing check without a controlled reproduction does not close this task.

## Investigation

Hypothesis before any helper edits: the reported per-query timeout prematurely aborted cleanup despite remaining verification budget. PR #67 (d0abba1) already fixes that cause on this task's launch parent 7d4fa91. The existing controlled test exercises open-view cleanup; the reported failure uses ops-menu-pty. Confirm by running the same controlled first-query timeout through the menu hook against both the reported commit's helper and the launch parent; refute if the menu hook still fails on the launch parent or the reported helper succeeds. No helper edit is planned unless evidence reveals another cause.

Agent decision (2026-12-01, yolo): reuse the landed PR #67 fix and extend controlled snapshot coverage to the reported Ops menu cleanup hook. Why: both hooks use the same ownership helper and an additional runtime change would duplicate a confirmed repair. Alternatives: widen snapshot timeouts (rejected: prohibited and unnecessary); route the entire task as a duplicate (rejected: the reported menu hook still benefits from explicit controlled regression coverage).

Controlled reproduction: with the reported commit 822afa36a022430bd9ccea121beb783d86211dbc's open_view_processes.py temporarily restored in this worktree (and restored afterward), `node --test --test-name-pattern='^PTY cleanup snapshot remains reliable under controlled load$' tests/ops-ui.test.mjs` failed 1/1 in 2.93 s. The finite 2.2 s delay precedes exec of the real /bin/ps in the same child. Trace: ops-menu-pty.mjs:123 -> end_sessions:93 -> members:34 -> snapshot:27, unknown, status -9, empty stdout/stderr after the two-second timeout. No new helper fix was made: the launch parent already includes #67, so this regression correctly passes there; the pre-fix reproduction uses the actual reported revision instead.

Confirmed cause: a transient query timeout used to end cleanup before its remaining verification budget could obtain a fresh census. The existing bounded retry fixes it for both callers. The new menu control requires a timed-out, killed/reaped query followed by a real exit-0 census before deletion; a persistent unknown control preserves scratch, with killpg replaced by a failing assertion throughout fault injection. Scratch deletion assertions remain in the real hooks. No timeout or ownership rule was relaxed.

Environment: Darwin 25.6.0, Node v26.13.1, Python 3.15.2. Initial menu control pair passed 2/2; final AC1 command passed 14/14 in 20.34 s while other affected files ran concurrently. Finite-delay trace: timeout 2.004 s, killed/reaped 2.006 s, successful fresh census 2.039 s. Persistent query attempts exhausted the original five-second budget (2.005, 4.010, 5.005 s), preserving scratch until a subsequent clean census. No uncontrolled host saturation was manufactured.

Sibling search: both open-view-fixture.mjs and ops-menu-pty.mjs call the repaired shared helper. Its other read_ps callers in acceptance-processes.py intentionally refuse unknown selected-PID observations; no additional equivalent defect was established. No found work to mint. The durable invariant is captured by the two menu-hook tests rather than another runtime change.

The focused final-source run also passed 5/5 (both menu snapshot cases and all three R2 missing-prompt, child-failure and deadline negatives) in 9.82 s. Proposed task closure remains conditional on final-head CI and merge; AC2 is intentionally unmarked locally and npm test is reserved for CI.

Full affected Ops UI run 1: 315/316 passed in 919.49 s. All snapshot, toast and R2 negatives passed. The sole failure was a distinct outer cleanup caller timeout in the after-hook of worktree pending-enumeration Escape: open-view-fixture.mjs:22 -> child-status.mjs:17, null status, SIGTERM, ETIMEDOUT, empty stderr (ten-second caller bound). Captured as BF-MX3G0JB0YST5, Diagnose outer PTY cleanup caller timeouts without snapshot diagnostics; no speculative runtime repair or timeout increase. The other seven affected files passed 149/149 in 31.95 s after the deliberate negative-delay annotation was corrected. A final full affected-file run is in progress.

Final full affected-file validation: tests/ops-ui.test.mjs passed 316/316 in 919.01 s on the same Darwin environment, including both menu snapshot controls, toast, missing-prompt, child-failure, deadline, fork-race and unreadable-ownership cases. This successful rerun does not explain the prior outer cleanup timeout: BF-MX3G0JB0YST5 retains that evidence and requires controlled diagnosis.
