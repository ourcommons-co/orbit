---
id: BF-MX43XDCY7WFO
title: Prevent EPERM teardown failure in ops-load finalReleaseFixture after supervisor exit
type: BF
status: TODO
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
---

Observed during Wave 2 in `.orbit/drain/en-mx3wqcedlu5q/REPORT.md:69` (`EN-MWEN51TV9MXR` Found work): `tests/ops-load.test.mjs`, test `load run final caller retains ownership when release cannot read the process table`, failed in parallel during teardown with `kill EPERM` at `tests/ops-load.test.mjs:474`, and passed unchanged in isolation.

Root cause: `finalReleaseFixture` teardown (`tests/ops-load.test.mjs:470-476`) calls `process.kill(-supervisor, 'SIGKILL')` and catches only `ESRCH`. On Unix/Linux when a detached process group has already partially torn down or cannot be signalled as a group under host containment, `process.kill(-supervisor, ...)` can fail with `EPERM`, failing cleanup after the assertions already passed.

Fix: update `finalReleaseFixture` teardown so an `EPERM` race on an already-exited/unowned supervisor process group is handled safely (while still killing genuinely live owned supervisor/descendant processes), and add the named regression `finalReleaseFixture teardown tolerates an EPERM race on an already-exited supervisor`.
