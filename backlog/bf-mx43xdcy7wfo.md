---
id: BF-MX43XDCY7WFO
title: Prevent EPERM teardown failure in ops-load finalReleaseFixture after supervisor exit
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`finalReleaseFixture` teardown in `tests/ops-load.test.mjs` handles `EPERM` when killing `-supervisor` after supervisor exit without swallowing genuine leaked owned children, proven by the named regression `finalReleaseFixture teardown tolerates an EPERM race on an already-exited supervisor` and `load run final caller retains ownership when release cannot read the process table`."
    check:
      command: grep -Fq 'finalReleaseFixture teardown tolerates an EPERM race on an already-exited supervisor' tests/ops-load.test.mjs && node --test --test-name-pattern='finalReleaseFixture teardown tolerates an EPERM race on an already-exited supervisor|load run final caller retains ownership when release cannot read the process table' tests/ops-load.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/ops-load.test.mjs
  outputs:
    - kind: path
      ref: tests/ops-load.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/ops-load.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22fe6-0bf8-7b02-a0f4-b5b5584fd952, usage: { input: 29777, cache_read: 232704, output: 3713 }, context_pct: 11.3 }
---

Observed during Wave 2 in `.orbit/drain/en-mx3wqcedlu5q/REPORT.md:69` (`EN-MWEN51TV9MXR` Found work): `tests/ops-load.test.mjs`, test `load run final caller retains ownership when release cannot read the process table`, failed in parallel during teardown with `kill EPERM` at `tests/ops-load.test.mjs:474`, and passed unchanged in isolation.

Root cause: `finalReleaseFixture` teardown (`tests/ops-load.test.mjs:470-476`) calls `process.kill(-supervisor, 'SIGKILL')` and catches only `ESRCH`. On Unix/Linux when a detached process group has already partially torn down or cannot be signalled as a group under host containment, `process.kill(-supervisor, ...)` can fail with `EPERM`, failing cleanup after the assertions already passed.

Fix: update `finalReleaseFixture` teardown so an `EPERM` race on an already-exited/unowned supervisor process group is handled safely (while still killing genuinely live owned supervisor/descendant processes), and add the named regression `finalReleaseFixture teardown tolerates an EPERM race on an already-exited supervisor`.

## Investigation

Hypothesis: the raw process-group kill at tests/ops-load.test.mjs:474 treats a teardown-only EPERM race as an assertion failure because it catches only ESRCH. A deterministic EPERM injection after supervisor exit should fail there before the fix; continued failure after using the shared group cleanup or failure at another location would refute this hypothesis. The recorded descendant must still be killed, and individual-process permission errors must remain failures.

Agent decision (2026-12-01, yolo): reuse the shared process cleanup helpers after explicitly signalling the recorded owned PIDs. Why: this tolerates group reaping races while preserving failures when an owned PID cannot be killed. Alternatives: ignore EPERM in the existing catch (rejected: live owned descendants could leak); change the shared cleanup helper (rejected: unnecessary scope beyond this fixture).

Reproduction before the fix (parent helper unchanged): `node --test --test-name-pattern='finalReleaseFixture teardown tolerates an EPERM race on an already-exited supervisor' tests/ops-load.test.mjs` exited 1 with `Error: kill EPERM` at tests/ops-load.test.mjs:474. This confirms the hypothesis. The fix explicitly kills both recorded owned PIDs (only ESRCH is ignored), then uses endGroups/endPids to tolerate group reaping races and wait before directory removal. Regression cases cover exited/live supervisors, a live descendant, individual EPERM failures and unexpected group errors.

Sibling search: tests/ops-load.test.mjs has one other raw group signal in slotFixture's generic teardown, which already catches all signal errors and awaits its callers. It does not have this ESRCH-only failure pattern; no additional confirmed defect was found. The shared endGroups helper already handles the reported group EPERM race.

AC1 passed with the exact acceptance command (9 tests including six regression subcases and both ownership-retention variants). Proposed closure is conditional on final-head ci-ok; AC2 remains unset locally.
