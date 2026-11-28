---
id: T-MVI3YB5ZDS78
title: orbit chain program report writes the boundary's absolute worktree path into REPORT.md
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit chain program report <id>` for a program whose state records a boundary lease with an absolute worktree path writes REPORT.md with that path shown as `<worktrees>/<the worktree's folder name>` (the form earlier reports carry), and no absolute path under the home folder appears anywhere in REPORT.md. A named case in tests/program-state.test.mjs, beside the existing program report cases, fails on the code before the fix (the absolute path is present) and passes after it."
    check:
      command: node --test tests/program-state.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 639, cycle_minutes: 34, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Found by program 2026-10-21-2's stage-end boundary session: its pull request #542's first CI run (39601963815)
failed tests/scan.test.mjs, `Orbit holds nothing project-specific or secret`, on
`batches/<program>/REPORT.md:924: a home folder that names someone`.

Verified on 13215cd: chain/program-records.mjs:86 embeds `JSON.stringify(status, null, 2)` in REPORT.md, and
`status.boundary.worktree` is the boundary session's absolute worktree path. Program 2026-10-21-1's stage-end
session redacted it by hand to `<worktrees>/program-2026-10-21-1-boundary` (70fcf4b), and 2026-10-21-2's did the
same, so every program's stage-end costs a CI round or a hand edit of generated output.

Redact in the writer, not by hand: map the boundary's (and any other) worktree path in the status snapshot to
`<worktrees>/<basename>`, leaving the program state itself unchanged. Search the snapshot for other absolute paths
(lane plan workspaces are already relative) and list any as found work.

This session is a program boundary, so the mint is recorded with `{ by: operator }` origin by the CLI default; it
holds mint slot 13 of program 2026-10-21-2 (no member run or unit found it).

## Tests that prove it

- A named case in tests/program-state.test.mjs: a fixture program with a boundary lease whose worktree is an
  absolute path under a temporary HOME; the written REPORT.md shows `<worktrees>/<name>` and not the absolute path.
  Run it red before the fix.
- The failure mode: a status with no boundary lease (null) still writes the report.

## Implementation evidence

Root-cause hypothesis: ec5ec64 (BF-MV6XK85RAA29, PR #573) removed the absolute-path leak, but its generic
root-based export normalizer does not guarantee the boundary's required `<worktrees>/<basename>` form.
A saved boundary outside the current configured root, equal to the report worktree, or nested below the
configured root should reproduce this remaining gap. Giving the boundary lease its own export-only
normalization should pass those cases without changing live status or state.

Agent decision (2026-10-24, yolo): Normalize the absolute boundary lease to `<worktrees>/<basename>` before the existing generic export rules. Why: the task requires that representation regardless of the current configured root, while live consumers still need the original path. Alternatives: retain root-based boundary labels (rejected: violates AC1 after a configuration change); normalize program status itself (rejected: changes runtime consumers).

Confirmed: `node --test --test-name-pattern='program report uses the worktree folder name' tests/program-state.test.mjs`
failed all three cases before the residual fix: the writer emitted a repository-relative boundary path,
`<repo>`, and `<worktrees>/nested/program-fixture-boundary` instead of the required basename form.
The original path-leak regression was also observed red against ec5ec64's parent writer, then green when restored.
The regression cases verify scanner acceptance and unchanged live paths/state; the null-boundary case is explicit.
Sibling audit: held worktrees, lane workspace worktrees and scope paths already use export-only normalization;
no additional absolute-path leak was found in the status snapshot. No committed report is rewritten.
