---
id: T-MW030MP5QK0K
title: "Design lifecycle as a field: stop moving a task file on close"
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
unblock: { kind: decision, effort: hard }
created: 2026-11-03
origin: { by: operator }
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "A design spec under docs/superpowers/specs/ settles whether `ops/backlog_cli.mjs done` stops moving the task file into backlog/archive/. It names every consumer of the location as state and what each would read instead: the lint's location/status invariant (`backlog_cli.mjs` near line 286, a closed status must sit in archive/), the archive-derived landing evidence (the newest first-parent commit that added an archive file, near line 1101, which the ledger uses for `pr` and `outcome: accepted`), readTasks/ledger status filtering, BACKLOG and `orbit backlog list` views, the docs link check fallback, `orbit design-map` intake of task files, and the found-work and dispatch flows that read archive/. It states the migration or dual-read decision for the ~460 archived files with its reason, and marks every interface it proposes as proposed."
    check:
      command: "test -f docs/superpowers/specs/2026-11-lifecycle-as-a-field.md && grep -q 'proposed' docs/superpowers/specs/2026-11-lifecycle-as-a-field.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The spec records the decision as an operator decision line, and either mints the build task(s) with acceptance criteria that prove closing two sibling tasks on two branches merges without conflict and that editing a task main has closed no longer produces a modify/delete conflict, or records why the move stays and closes this task as the record of that decision."
    check:
      command: "grep -q 'Operator decision' docs/superpowers/specs/2026-11-lifecycle-as-a-field.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 28.791344, session: a5448572-a4d5-4593-aeb2-143267953236, usage: { input: 2162, cache_creation: 881414, cache_read: 47802348, output: 198318 } }
---

`status: DONE` already lives in a task's front matter, yet `done` also moves the file into backlog/archive/. The
move is why every path-based reference to a task looks broken after a close (the repoint habit behind the
PR #1033 vs #1030 conflict), why `../docs/...` links inside archived task files dangle, and why a branch that edits a
task main has closed hits a modify/delete conflict (PHB24EDEEB945FE147E153-S1-ARCHIVED_TASK_MODIFY_DELETE_CONFLICT).

Socrates (2026-11-03, Codex high effort) found the migration objection overstated: `readTasks` and the ledger
already read both folders and filter by status. The real dependencies are the lint invariant that ties status to
location and the landing evidence derived from when an archive file was added, which the acceptance ledger uses.
Those deserve a design decision, not a side fix. This task is that decision; the build, if any, follows from it.
T-MW01MN0WF7C3 (id-based link resolution) stays useful either way, because the historical archive keeps both
link forms.

## Tests that prove it

- tests/operator-docs.test.mjs over the spec (paths, commands and anchors exist; proposed interfaces marked).
- No new code in this task; a minted build task carries the two-branch and modify/delete proofs.

## Decisions

- Operator decision (2026-11-03): stop moving the file on close; status is the lifecycle; `backlog/archive/` is frozen history with no migration. Spec: docs/superpowers/specs/2026-11-lifecycle-as-a-field.md. Build: T-MW07I8PZ6KTR. Considered: a periodic sweep (rejected: defers link rot, keeps modify/delete); id-based links in CI only (rejected as sufficient: readers' renderers follow no fallback).
