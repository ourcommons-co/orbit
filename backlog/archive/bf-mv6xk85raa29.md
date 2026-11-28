---
id: BF-MV6XK85RAA29
title: Keep absolute local paths out of the committed program REPORT.md
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-3-0-2, unit: 3 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit chain program report <program>` writes no absolute local path into REPORT.md: the status JSON it embeds has every path field under the repository's or the worktrees' root (for example `boundary.worktree`) made relative or replaced with a placeholder such as `<worktrees>/<name>`, before it is written. A test in tests/program-records.test.mjs (or the file covering `recordProgram`) builds a program whose boundary lease names an absolute worktree under a temporary HOME and asserts REPORT.md contains no absolute path and passes `scanText` from tests/scan.test.mjs; it fails on the code before the fix."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-21-3-runtime-fixes-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, pr: 573, cycle_minutes: 19, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by program 2026-10-11-3's final boundary; minted under mint slot 28.

`orbit chain program report 2026-10-11-3` (chain/program-records.mjs) embeds `program status --json` in REPORT.md as
is. That status carries `boundary.worktree`, the absolute path of the boundary's worktree, which names a home folder, so
the committed report failed tests/scan.test.mjs. The boundary replaced it with `<worktrees>/program-2026-10-11-3-boundary`
by hand before landing. Every program report will hit this.

Related: the final boundary also found that `stage-end.report` must be relative to the state dir (`report-<stage>.md`),
which docs/PROGRAM.md's event table says only as "the report's path"; the report command refused absolute paths.
Say so in the table (or accept the state-dir file) in the same change.

Root-cause hypothesis: `recordProgram` serializes `programStatus` directly at
chain/program-records.mjs:86, so boundary and nested status paths retain local roots. A completed
program with an absolute boundary lease under a temporary HOME should reproduce the leak and fail
`scanText`; normalizing path values only during report serialization should remove it without
changing live status, state or metrics.

Confirmed: `node --test --test-name-pattern='program report makes nested local paths portable' tests/program-state.test.mjs`
failed before implementation because the exported report included the temporary repository root.

Agent decision (2026-10-22, yolo): Normalize absolute JSON path fields recursively at report serialization, using known-root placeholders and `<local>/<basename>` for other roots. Why: nested path fields stay portable without changing narrative evidence or runtime consumers. Alternatives: patch only `boundary.worktree` (rejected: nested fields still leak); change `programStatus` globally (rejected: runtime consumers need absolute paths).

Review regression: a slash-prefixed endpoint title failed with the initial generic string rule. Restricting
normalization to path field names (including path arrays) preserves titles and outcomes.
