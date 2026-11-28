---
id: BF-MWYMIB7AVRUP
title: Isolate the crashed-session probe fixture from forced-color PID output
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: The crashed-session probe fixture reports and parses a plain PID even when FORCE_COLOR=1 and NO_COLOR=1 are inherited. The existing crashed-lock release test passes with those variables set and without them; retain its real SessionStart claim, sweep, resume record and removal assertions.
    check:
      command: env FORCE_COLOR=1 NO_COLOR=1 node --test --test-name-pattern='probe sweep releases a crashed Claude session lock' tests/worktree-release.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/worktree-release.test.mjs
    - kind: path
      ref: tests/helpers/hermetic-env.mjs
  outputs:
    - kind: path
      ref: tests/worktree-release.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/worktree-release.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: cheap
  consequence: low
  complexity: small
---

## Summary

Found during EN-MWYB7VFH1BHX's affected-test run. The test at tests/worktree-release.test.mjs:135 fails before exercising the sweep: the real lock contains a numeric PID, but the fixture expects orbit:session=S1@NaN.

## Evidence and hypothesis

The crash helper (tests/worktree-release.test.mjs:125) prints process.pid as a number with console.log, then parses stdout with Number. hermeticEnv intentionally preserves FORCE_COLOR for styled fixtures. With FORCE_COLOR=1 the number carries ANSI formatting, so Number returns NaN. The guard still creates the correct lock; this is test isolation, not a production locking defect.

The existing affected run reproduced the mismatch. The unchanged case passes with FORCE_COLOR removed:

`env -u FORCE_COLOR node --test --test-name-pattern='probe sweep releases a crashed Claude session lock' tests/worktree-release.test.mjs` (1/1 passed).

Hypothesis: keep the PID protocol plain or explicitly remove color forcing from this child's fixture environment. Confirm with the same named case under forced color before and after the fix. Do not weaken the lock identity assertion or change production lock behavior.

## Tests that prove it

- Run the existing named failure under the conflicting inherited settings and confirm the pre-fix NaN mismatch.
- Preserve the real SessionStart claim, crashed-process state, refused removal before sweep, successful sweep, saved resume evidence and final removal.
- Use scratch HOME and checkout fixtures; keep child environment construction through hermeticEnv.
- Follow templates/kinds/bugfix.md: reproduce, localise, state the hypothesis, consult the design map, fix minimally, verify, search siblings and record the cause.

The three brainstorm diagnostic failures from the same run are already tracked by BF-MWRSQZB0K6SP; this task is only the PID protocol in worktree-release.test.mjs.
