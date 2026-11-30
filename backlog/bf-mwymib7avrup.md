---
id: BF-MWYMIB7AVRUP
title: Isolate the crashed-session probe fixture from forced-color PID output
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22cd2-a248-7ac1-a668-027011f10870, usage: { input: 36639, cache_read: 295168, output: 1261 }, context_pct: 10.1 }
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

## Execution evidence

Parent 825393d427b264eef5012590e13da2d66d2521ac: `env FORCE_COLOR=1 NO_COLOR=1 node --test --test-name-pattern='probe sweep releases a crashed Claude session lock' tests/worktree-release.test.mjs` failed at the lock assertion (line 138): actual orbit:session=S1@40665, expected orbit:session=S1@NaN.

Root-cause hypothesis before the fix: console.log(process.pid) at line 130 applies numeric ANSI styling under FORCE_COLOR; Number(r.stdout.trim()) at line 132 consequently yields NaN. A forced-color named regression must fail before changing the writer and pass after switching to a plain string protocol; a failure after that switch would refute this hypothesis.

Consulted docs/DESIGN-MAP.md: retrieval engine and ceremony are retired; inspected the fixture and hermeticEnv directly.

Agent decision (2026-11-30, yolo): write the PID directly as a string and keep default and forced-color named regression cases. Why: this preserves the child environment and locks in the protocol independently of console styling. Alternatives: remove FORCE_COLOR from the child (rejected: hides the protocol defect); strip ANSI during parsing (rejected: unnecessary parsing complexity for a plain PID).

The added forced-color named case failed on the unchanged writer with `node --test --test-name-pattern='probe sweep releases a crashed Claude session lock' tests/worktree-release.test.mjs`: default passed, forced-color failed (actual orbit:session=S1@56059 versus expected orbit:session=S1@NaN).

Confirmed cause: console numeric formatting contaminated the PID protocol. The fix uses process.stdout.write(String(process.pid)), matching existing plain PID writers in tests/ops-worktrees.test.mjs, tests/run.test.mjs and tests/update-safety.test.mjs. hermeticEnv and production lock behavior stay unchanged.

Sibling search: searched tests for console.log(process.pid), numeric stdout parsing and direct PID writes. No other numeric console.log PID writer was found; nearby PID protocols already write strings or use shell echo/print. No new found work. BF-MWRSQZB0K6SP remains outside this task.

## Verification and proposed closure

AC1 passed after the fix: the exact forced-color acceptance command and `env -u FORCE_COLOR -u NO_COLOR node --test --test-name-pattern='probe sweep releases a crashed Claude session lock' tests/worktree-release.test.mjs` each passed both named cases. The complete worktree-release file passed all 11 tests, retaining failure-mode coverage for refused removal and failed resume writes. The explicit digits assertion keeps the plain-output invariant in the test.

Affected selection includes backlog-lint, chain-env-isolation, child-status, env-isolation, no-clock-coordination, review-inventory, static-safety and worktree-release. The affected run passed 159 tests; final verification is repeated after the last test assertion and task closure edits.

Closure is proposed conditional on the final PR head ci-ok and merge. AC2 remains locally unset; npm test is delegated to CI under AGENTS.md rather than run locally. CI evidence belongs in the PR body.

Continuation verification (2026-12-01): the worktree lock matches this session and its live ancestor process. Rebased the existing changes onto origin/main (6724486ba3a4d69a213a82bd6fc34b39bf1c57d2) with autostash. The forced-color AC1 command and the command with both color variables removed each passed both named cases after rebasing. No production code or hermeticEnv changes are needed. Task closure remains conditional on final-head CI and merge.
