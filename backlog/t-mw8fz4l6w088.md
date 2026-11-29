---
id: T-MW8FZ4L6W088
title: Let the design-map recovery verifier accept later edits to files it published
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-09
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With `--require-publication`, `verifyPrivateRecovery` in docs/research/design-map-depth/recovery.mjs proves publication from the merge commit: each receipt file's bytes at `receipt.merge` must match its recorded SHA-256, and that merge must be an ancestor of origin/main. A later commit on main that edits a published file (a backlog task's done mark, a docs index line) or moves a task to backlog/archive/ no longer fails. A named test, `a later edit on main to a published file does not fail publication`, replaces the 'subsequent drift' assertion at tests/design-map-depth-recovery.test.mjs:106 and fails before the change."
    check: { command: "grep -q 'a later edit on main to a published file does not fail publication' tests/design-map-depth-recovery.test.mjs && grep -q 'a backlog task moved to backlog/archive/ still counts as published' tests/design-map-depth-recovery.test.mjs && node --test tests/design-map-depth-recovery.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC2
    covers: regression-test
    text: "What publication must still refuse still fails: a receipt whose bytes differ at the merge commit, a merge that is not on origin/main, a failed or missing final-head CI, and an incomplete file list. The existing tests for them pass unchanged, and one new named test, `a published file deleted from main still fails publication`, shows a published file deleted from main (not moved to the archive) still fails."
    check: { command: "grep -q 'a published file deleted from main still fails publication' tests/design-map-depth-recovery.test.mjs && node --test tests/design-map-depth-recovery.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: AC3
    covers: regression-test
    text: "Against the real recovery folder, `node docs/research/design-map-depth/recovery.mjs --verify-private \"$RECOVERY\" --require-publication --require-cleanup-readiness` exits 0 again on current main (it fails today with 'published content mismatch')."
    check: { command: "test -n \"$RECOVERY\" && node docs/research/design-map-depth/recovery.mjs --verify-private \"$RECOVERY\" --require-publication --require-cleanup-readiness", expected_exit: 0, timeout_s: 300 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run, named in the pull request body, is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/recovery.mjs }
    - { kind: path, ref: tests/design-map-depth-recovery.test.mjs }
  outputs:
    - { kind: path, ref: docs/research/design-map-depth/recovery.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/design-map-depth-recovery.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [docs/research/design-map-depth/recovery.mjs, tests/design-map-depth-recovery.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1580)

Still present. docs/research/design-map-depth/recovery.mjs has not changed since it landed: its required files
(from line 43) include three backlog tasks and docs/README.md, and line 159 requires both the merge commit's bytes
and today's `origin/main` bytes to match the recorded hash. Published files have been edited many times since, so
the verifier fails on honest history.

One case was added to AC1's check: a backlog task that has moved into `backlog/archive/` still counts as
published. Some of the published task files have moved. All three checks fail today.

AC3 runs against the real recovery folder, which exists only on this machine, outside the repository, and is named
by `$RECOVERY`; the check fails where that variable is unset. A worker on this machine finds the folder from the
seedling note this task came from; a worker without it cannot meet AC3 and routes the task with that reason
instead of marking it. The task edits two files the verifier itself lists as published, which the new rule
allows. No other open task writes these files.

The private recovery verifier for the design-map depth research (EN-MW1TUJHQ8NK4) fails on current main with
`published content mismatch`. For every published file, the publication check at recovery.mjs:155-160 requires the
bytes on origin/main to equal the bytes at the merge commit. That list (REQUIRED_FILES, recovery.mjs:43) includes
three backlog task files and docs/README.md. So any later ordinary edit breaks the verifier for good. The first one
was PR #1199, which added EN-MW1TUJHQ8NK4's AC6 done mark on 2026-11-08, and archiving that task will do the same.
Found on 2026-11-09 while removing the retained worktrees. The evidence checks (bundle, restore, roots, seals,
candidates) all still pass; only this last check fails.

This was deliberate, not an oversight: tests/design-map-depth-recovery.test.mjs:106 asserts that "subsequent drift"
fails. The intent was to prove publication. Proving it at the merge commit, which is on main, does that without
freezing files that are meant to change. Keep the merge-commit byte check and the ancestry checks
(recovery.mjs:153-154). Drop byte equality on main, except that a published file must still exist on main, or under
backlog/archive/ for a backlog task.

Set RECOVERY to the private recovery folder named in EN-MW1TUJHQ8NK4's origin note when running AC3. CI never sees
it, so AC3 is a local check recorded in the PR.

Tests that prove it: AC1 and AC2 in tests/design-map-depth-recovery.test.mjs, using its existing fixture repo.

Agent decision (2026-11-09, yolo): prove publication at the merge commit instead of freezing main's copies. Why: the published set includes backlog tasks and the docs index, which change in normal work, so the current rule breaks on the first edit. Alternatives: drop backlog files and docs/README.md from REQUIRED_FILES (rejected: it narrows what publication proves); keep the rule and never edit those files (rejected: tasks cannot be closed or archived).
