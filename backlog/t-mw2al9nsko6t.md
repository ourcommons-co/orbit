---
id: T-MW2AL9NSKO6T
title: Find why the real PTY HOME startup tests time out on a developer's macOS machine but pass in CI
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-ci-capacity-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The 'real PTY HOME startup' cases in tests/ops-home.test.mjs pass on a macOS machine where they timed out at 25 s, run from a worktree. This check also passes on CI's macOS job, where the fault never showed, so it fails only where the fault reproduces: the pull request records the failing run and the passing one from that machine."
    check:
      command: "grep -q '^Reproduction: ' backlog/t-mw2al9nsko6t.md && node --test --test-name-pattern='real PTY HOME startup' tests/ops-home.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    text: "Review item: this task's body has a line starting 'Cause: ' naming what takes the startup past its deadline, with the evidence. The check establishes only that the line exists; its substance is reviewed in the pull request."
    check:
      command: "grep -q '^Cause: ' backlog/t-mw2al9nsko6t.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/ops-home.test.mjs }
    - { kind: path, ref: tests/helpers/ops-menu-pty.mjs }
    - { kind: doc, ref: batches/p15-ci-capacity/CURSOR.md }
  outputs:
    - { kind: path, ref: backlog/t-mw2al9nsko6t.md, ac: [AC1, AC2] }
  effects:
    writes: [backlog/t-mw2al9nsko6t.md]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 8d7d78b2)

The fault no longer shows on the machine that reported it. Both 'real PTY HOME startup' cases
(tests/ops-home.test.mjs, about line 215) pass here in about 2.5 s each, run from a worktree, and the file takes
about 2 s on CI's macOS job. The only record of the failure is one line in batches/p15-ci-capacity/CURSOR.md
(2026-11-05, "on this macOS machine"); the 25 s limit is the PTY helper's per-key timeout
(tests/helpers/ops-menu-pty.mjs). The shell layer has changed a great deal since the commit that failed (ae30f82b).

So this is an investigation whose honest outcome may be "not reproducible", and the criteria now say what to
deliver either way:

- AC1's check used to pass with nothing done (the tests pass today). It now also requires a line in this file
  starting `Reproduction: `, giving how many times the two cases were run at today's head and at an export of
  ae30f82b, with exit codes and the load average for each. The existing delay variables in the PTY helper
  (`OPS_UI_TEST_START_DELAY`, `OPS_UI_TEST_NODE_DELAY`) can stand in for a slow start.
- AC2's `Cause: ` line then says one of two things. If ae30f82b fails and today's head passes, bisect to the commit
  that fixed it and name it. If neither fails, write `Cause: not reproducible`, with the run counts, and close the
  task: the machine's state on 2026-11-05 (its live sessions and load) cannot be recreated.

No other machine and no CI run is needed: the fault was on this Mac (`macos-only`). The task writes only this
file. Both checks fail today.

Unit 1 of the ci-capacity stage saw both `real PTY HOME startup` cases in tests/ops-home.test.mjs fail at their 25 s PTY
deadline, also on an untouched export of origin/main at ae30f82b, so its change did not cause them. They passed on CI's
macOS job. So `orbit test affected` can report two failures on a healthy tree, which a unit must then spend time ruling
out.

The cause is unknown. Candidates to confirm or refute, not conclusions: what the machine runs that CI does not (load from
live sessions, a real HOME's reading under the test's HOME), a real provider call reached from the startup, or the deadline
being tight for a loaded machine. Raising the deadline is a fix only if the evidence shows startup is merely slow.
