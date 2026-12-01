---
id: BF-MX3XMFF8OBRV
title: Repair the PTY cleanup failure stub for the deadline-aware snapshot signature
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: agent, via: drain, drain: en-mx3wqcedlu5q }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: The PTY cleanup failure stub accepts the snapshot deadline keyword, reaches the controlled ownership failure, retains scratch and its live writer on unknown ownership, and permits cleanup after a valid query. The existing named test fails on the parent and passes after the repair with real zsh, fzf and Python available.
    check:
      command: node --test --test-name-pattern='failed ownership query retains scratch' tests/mint-sibling-pty-teardown.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/helpers/open_view_processes.py }
    - { kind: path, ref: tests/mint-sibling-pty-teardown.test.mjs }
  outputs:
    - { kind: path, ref: tests/mint-sibling-pty-teardown.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/mint-sibling-pty-teardown.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
---

Repair the Python failed_query stub in the existing PTY teardown regression. The helper calls snapshot(deadline=deadline), but the stub accepts no arguments, so TypeError masks the controlled ownership error and the test fails before verifying scratch retention.

Found while validating BF-MWEN652B2DJD. This is already present on its parent 1e1dde574e83f9cc937e63a4e64ddbc2807558e1, independently of the slug changes. Related completed deadline work: BF-MX3G0JB0YST5. No prerequisite task is required.

Reproduction: node --test --test-name-pattern='failed ownership query retains scratch' tests/mint-sibling-pty-teardown.test.mjs exits 1 on Darwin with zsh, fzf and Python. The assertion at line 168 expects controlled ownership query failure, but tests/helpers/open_view_processes.py:49 calls snapshot(deadline=deadline), and the stub at lines 161-162 raises TypeError: failed_query() got an unexpected keyword argument 'deadline'.

Root-cause hypothesis before implementation: the stub signature drifted when snapshot gained a keyword deadline. Confirm by accepting the same keyword in the stub and observing the intended RuntimeError and scratch/writer assertions; refute if the original TypeError persists. Keep the production helper and safety guards unchanged.

Tests that prove it: retain the existing named failed-query test as the parent-failing reproduction; run it with real PTY prerequisites, not a skipped test. Run the whole tests/mint-sibling-pty-teardown.test.mjs file after the repair to retain ordinary return, driver deadline, caller kill, no-job and unknown-ownership negatives. Record CI suite evidence separately.

Confirmed cause and repair: the helper's deadline keyword reached a no-argument test stub. Accepting the keyword in that stub lets its intended RuntimeError exercise the existing scratch-retention assertions. Production cleanup code is unchanged. The isolated named test failed before the repair; the complete test file now passes 5/5 on Darwin with real PTY prerequisites in 19.95 seconds. AC1 is marked; proposed closure remains conditional on final-head CI, with AC2 intentionally unmarked locally.

Agent decision (2026-12-01, yolo): include the one-line PTY failure-stub compatibility repair with its found-work task in this pull request. Why: it is a reproduced baseline blocker of the required affected validation and preserves the intended safety assertions. Alternatives: change the cleanup helper (rejected: its deadline contract is correct); leave the validation failure for another pull request (rejected: prevents a clean local verification and costs another CI cycle).
