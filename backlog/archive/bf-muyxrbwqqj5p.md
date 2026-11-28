---
id: BF-MUYXRBWQQJ5P
title: Make tests/static-safety.test.mjs tolerate tracked files moved but not yet staged
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test in tests/static-safety.test.mjs (or beside it) moves a git-tracked file in a temporary repository without staging the move, as `backlog_cli.mjs done` does when it archives a task, and runs the static-safety file walk on it: the walk skips the missing path (or reads the working tree) instead of throwing ENOENT. The test fails on the code before the fix and passes after it."
    check:
      command: "node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "A file that is tracked, present and unsafe is still reported: the fix narrows only the missing-file case, and a named test shows it."
    check:
      command: "node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1 (run 2026-10-08-1-research-0-1, unit 1): "tests/static-safety.test.mjs throws ENOENT
while a git-tracked file moved by backlog_cli done is not yet staged (it reads git ls-files --cached)". Every unit
that closes its task with `backlog_cli.mjs done` and runs `npm test` before staging hits this, so a unit sees a
red suite that is not its fault.

Agent decision (2026-10-08, yolo): Keep Git's tracked and untracked file discovery and skip only reads that fail
with ENOENT. Why: unstaged moves leave stale index paths, while all present sources must still be checked and
other read failures must remain visible. Alternatives: filter against a separate working-tree listing, or skip
all read failures (which could hide unsafe files).

Regression evidence: the unchanged parent-commit test file fails with ENOENT in a temporary repository after
the same unstaged backlog move. Before the ENOENT fix, the named unstaged-move and present-unsafe-file cases both failed
with ENOENT using the existing reader; the non-ENOENT error case passed. After the fix,
`node --test tests/static-safety.test.mjs` passes all six tests, including reporting `unsafe.mjs:2` and
propagating EISDIR.

Validation: `npm test` passes all 1,180 tests with no skips. After `backlog_cli.mjs done` archived this task,
`node --test tests/static-safety.test.mjs` passes all six tests before staging the move; backlog lint also passes.
