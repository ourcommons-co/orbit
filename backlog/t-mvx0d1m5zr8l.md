---
id: T-MVX0D1M5ZR8L
title: Make nested backlog timeout fixtures wait for detached worker readiness
type: BF
kind: bugfix
status: DEFERRED
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator }
acceptance_criteria:
  - id: AC-READINESS
    covers: regression-test
    text: "A deterministic delayed-start regression exercises the detached-worker timeout fixture through the copied R16 backlog test. It fails before the fix and passes after the fixture waits for the required readiness before advancing the mocked production timeout, preserving descendant cleanup and unrelated-sentinel assertions."
    check: { command: "grep -q 'run-checks timeout waits for a detached worker that publishes readiness late' tests/backlog-lint.test.mjs && node --test tests/backlog-lint.test.mjs tests/ops-test-affected.test.mjs", expected_exit: 0, timeout_s: 600 }
  - id: AC-MISSING
    text: "A worker that never reports readiness fails with bounded diagnostics and independent cleanup; the fixture never passes merely because the process did not start."
    check: { command: "grep -q 'run-checks timeout fails with diagnostics when a detached worker never reports readiness' tests/backlog-lint.test.mjs && node --test tests/backlog-lint.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: tests/backlog-lint.test.mjs }
    - { kind: fixture, ref: tests/helpers/acceptance-processes.py }
    - { kind: path, ref: tests/ops-test-affected.test.mjs }
  outputs:
    - { kind: path, ref: tests/backlog-lint.test.mjs, ac: [AC-READINESS, AC-MISSING] }
    - { kind: fixture, ref: tests/helpers/acceptance-processes.py, ac: [AC-READINESS, AC-MISSING] }
  effects:
    writes: [tests/backlog-lint.test.mjs, tests/helpers/acceptance-processes.py, backlog/t-mvx0d1m5zr8l.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1580)

Still DEFERRED; the review changes no status and leaves the deferral passage below word for word. Its condition,
a CI-red failure, has not been met: none of the failed runs sampled from 2026-11-18 to 2026-11-26 names this test,
and it passes here in under a second.

The flaw is still in the test: in tests/backlog-lint.test.mjs (about lines 439-472, not the line cited below) an
import is not awaited, a real five-second deadline follows, and then the assertion. On a slow host the worker can
publish its readiness after the deadline.

Both checks used to pass with nothing done (they ran whole test files). Each now requires one named test first.
For the first, the process fixture (tests/helpers/acceptance-processes.py) gains a release-file gate, and the test
releases the worker only after the driver reports it is waiting; the wait is a handshake, never a literal pause
(tests/no-clock-coordination.test.mjs refuses those). For the second, a worker that never reports ends in a named
failure with diagnostics. Both fail today. The project's history has this as a standing rule
(PH09D7AA7F5D02C1484D21-S1-CANCELLATION_FIXTURES_USE_HANDSHAKE): cancellation fixtures coordinate through a
handshake and bounded checks, never a fixed sleep or a widened deadline.

tests/backlog-lint.test.mjs is also written by T-MWLNU11QVDX4, and tests/ops-test-affected.test.mjs copies the
whole file for one of its cases, so run both. It needs to read the process table, which a confined worker cannot.
Points: 2.

## What and why

Found during the local S2 affected-test run with process access enabled. The R16
case in `tests/ops-test-affected.test.mjs:894` copied and ran the backlog lint suite.
Its joined-decision run passed 35/36 nested tests, failing only
`run-checks timeout contains ready detached descendants and preserves an unrelated sentinel`.
The generated timeout driver reported `detached worker reported readiness`, with
an undefined readiness record. The outer affected run passed 512/515; the other
failures were a separately fixed dependency-map omission and T-MVWYZZWNE2GZ.

The isolated outer command `node --test --test-name-pattern='R16: a backlog change selects' tests/ops-test-affected.test.mjs` then passed (one outer test, about 102 seconds). This preserves the intermittent finding; it does not confirm the hypothesis or replace a delayed-start regression.

Deferred under the 2026-10-30 test-reliability cutoff. This is local evidence,
not CI-red. No production containment change is authorized by this study unit.

## Root-cause hypothesis

The fixture in `tests/backlog-lint.test.mjs:367` starts a real five-second readiness
deadline before the dynamic lint import and detached Python process have completed
startup. Scheduling or startup contention can exhaust that window before the
registry exists, although the production timeout itself is correctly mocked.
Confirm or refute with controlled startup delay through the nested R16 path; an
idle rerun alone is not a regression. Inspect captured child diagnostics if delay
does not reproduce the missing registry.

## Scope and tests that prove it

Read the copied-test setup in `tests/ops-test-affected.test.mjs`, the generated
`timeout-driver.mjs` fixture in `tests/backlog-lint.test.mjs`, and
`tests/helpers/acceptance-processes.py`. Follow the bugfix template's hypothesis
and design-map consultation before implementation. Fix fixture synchronization
with a bounded failure path; preserve ownership checks, mocked production deadline,
descendant termination, unrelated-sentinel survival and independent cleanup.
Do not weaken product containment or turn a missing child into a pass.

Run a deterministic regression on the parent first, then the named tests and
`orbit test affected` with its selected files. Keep suite-green pending for CI.
Search adjacent readiness waits for the same pattern without expanding scope.
The earlier BF-MVP4EYM29KK5 fixed production containment and is historical context;
this finding concerns the current fixture's startup readiness.

## Hand-off

The named outer and inner tests, assertion, startup deadline and narrow hypothesis
are sufficient to reproduce without any private study material.
