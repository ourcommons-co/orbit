---
id: EN-MWEN51TV9MXR
title: "Show a failed lane on its task in BACKLOG, FOR YOU, orbit status and dispatch status"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: 
  - EN-MWEN51OK3GDY
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "In Ops BACKLOG a task whose newest lane verdict is crashed, failed or unlanded carries a tag saying so in its row, ahead of the plain `worktree` tag, and its opened view has one detail line with the run, the exit code or signal, when it ended, the worktree with its dirty and unpushed counts and the key that resumes it; a task whose verdict has cleared shows nothing. The rows are built by a pure function in ops/backlog_view.mjs from the reader's output, tested over fixture rows in tests/ops-backlog.test.mjs in the test 'BACKLOG shows a failed lane on its task'; the view still writes nothing."
    check:
      command: "grep -q 'BACKLOG shows a failed lane on its task' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: view-test
    text: "FOR YOU's NEEDS YOU list has one row counting tasks with a lane that crashed, failed or ended unlanded, opening BACKLOG filtered to them (the cache-row pattern of drain.row); `orbit status` and `orbit status --json` list those lanes in their own section with task, verdict, run and worktree; `orbit dispatch status` has a verdict column. A reader failure shows as 'lanes: unavailable' with the reason in each, never as no failures. tests/for-you.test.mjs, tests/orbit-status.test.mjs and tests/dispatch-headless.test.mjs prove each in tests named 'FOR YOU counts failed lanes', 'status lists failed lanes' and 'dispatch status shows a verdict'."
    check:
      command: "grep -q 'FOR YOU counts failed lanes' tests/for-you.test.mjs && grep -q 'status lists failed lanes' tests/orbit-status.test.mjs && grep -q 'dispatch status shows a verdict' tests/dispatch-headless.test.mjs && node --test tests/for-you.test.mjs tests/orbit-status.test.mjs tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's BACKLOG and FOR YOU sections describe the tag, the detail line and the row, and name the new tests in 'Behaviour the tests pin'; lib/operator-help.mjs's `status` entry names the lanes section."
    check:
      command: "grep -q 'BACKLOG shows a failed lane on its task' docs/OPS-MENU.md && grep -q 'failed lanes' lib/operator-help.mjs && test -f changelog.d/en-mwen51tv9mxr.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "laneOutcomes and its verdicts (lib/lane-outcomes.mjs)", from: EN-MWEN51OK3GDY }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/status.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_view.mjs, ac: [AC1] }
    - { kind: path, ref: ops/for_you.mjs, ac: [AC2] }
    - { kind: interface, ref: "orbit status, a lanes section; orbit dispatch status, a verdict column", ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [ops/lane_status.mjs, lib/dispatch-state.mjs, lib/lane-outcomes.mjs, lib/status.mjs, ops/backlog.zsh, ops/help_view.mjs, ops/backlog_view.mjs, ops/for_you.mjs, ops/status.mjs, ops/dispatch_headless.mjs, ops/ops_menu.zsh, lib/operator-help.mjs, tests/ops-backlog.test.mjs, tests/for-you.test.mjs, tests/orbit-status.test.mjs, tests/dispatch-headless.test.mjs, docs/OPS-MENU.md, changelog.d/en-mwen51tv9mxr.md]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f26-b254-78f3-8d06-1402e074fe5d, usage: { input: 177683, cache_read: 7912192, output: 40223 }, context_pct: 46.2 }
---

## Review note (2026-11-27, checked at the head after #1584)

Still wanted; nothing is done. A spec block was added and two checks tightened.

The reader it needs has landed: `laneOutcomes` and its verdicts are in lib/lane-outcomes.mjs (EN-MWEN51OK3GDY,
DONE). No view calls it yet. The places to hook in exist: the in-flight tag in ops/backlog_view.mjs, the
needs-you count and the preview data in ops/for_you.mjs, and the status text in ops/dispatch_headless.mjs.

**A design point to settle first.** lib/lane-outcomes.mjs imports from ops/dispatch_headless.mjs, so a verdict
column added there by importing the reader makes an import cycle. Pass the outcomes in, or move the shared
helpers.

AC2 named three tests but guarded two; the third, 'dispatch status shows a verdict', is now guarded too. AC3's
grep for "lanes" in the operator help already passed, on the Morse console's "guidance lanes"; it now looks for
"failed lanes". A new section in `orbit status` and a new column in `orbit dispatch status` are visible to
adopters, so AC3 also requires the fragment changelog.d/en-mwen51tv9mxr.md. All three fail today.

It leaves `bin/orbit` alone: that file is on the Router's medium severity list, and its usage comment need not
change for this. With that, no write is on a severity list: `consequence: low`. Complex: four surfaces.

Overlaps, none a prerequisite: EN-MWEN51J3RT79 also adds a FOR YOU row (ops/for_you.mjs, its test, the docs and
the help text); several open tasks write ops/backlog_view.mjs and ops/dispatch_headless.mjs. Whichever lands later
merges `origin/main` first.

EN-MWEN51OK3GDY gives every task a verdict for its newest lane run. This task puts that verdict where the operator and
a managing agent already look, so a failed lane is seen on its task when it happens, not when someone trips over
its worktree.

## Where

- **BACKLOG** (ops/backlog_view.mjs): beside `scanStranded` in the live overlay, a new tag kind ahead of
  `worktree` in `inFlightTag`, and a detail line in the opened task. Today an exited headless lane's task shows
  only `worktree` / "dispatched".
- **FOR YOU** (ops/for_you.mjs): a `needsYou` item fed by a cache row, added to `previewData`, as `drain.row` is.
- **`orbit status`** (ops/status.mjs): one more source; it has none for drains or headless dispatches today.
- **`orbit dispatch status`** (bin/orbit, ops/dispatch_headless.mjs `status`): a verdict column.

## Rules

- One judge: every surface calls the reader of EN-MWEN51OK3GDY; none re-derives a verdict.
- A view writes nothing and makes no network call.
- A failure to read is shown as unavailable, with the reason (docs/OPS-MENU.md's freshness rule for FOR YOU).
- Resume uses the existing chooser (`stranded_resume.mjs worktree-launch`), not a new path.

## Edge cases

- A drain that is still running: its failed attempts show at once; the DRAIN row keeps its own rules.
- Many failed lanes: BACKLOG tags each row; FOR YOU shows one counted row.
- A task not in the backlog any more: listed in `orbit status` as orphaned, not in BACKLOG.
- T-MVZTP6F5SCN1 (open) plans failed and done states in the WORKTREES view: read the same reader there when it
  lands; do not duplicate its rows here.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Agent decision (2026-11-13, yolo): a lane's failure is derived from the run records that already exist and shown on its task at once; the task file still changes only through the drain's batched routes pull request. Why: a derived verdict cannot be lost in a crash, costs no pull request or CI run per failure, and works in an adopting project whose own backlog CLI has no `route` verb (docs/CONFIG.md, the required contract). Alternatives: write a failure field into the task file per failure (rejected: a pull request and a CI run for each failure, and it needs a verb the adopter contract does not require); a new outcome log written at failure time (rejected: one more write that a crash can lose, when the run records already hold the facts).

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Agent decisions

Agent decision (2026-12-01, yolo): move dispatch process helpers into lib/dispatch-state.mjs with their old exports preserved, share local collection in ops/lane_status.mjs, and open failed lanes through the existing BACKLOG chooser with a scoped lens and query. Why: this removes the import cycle, keeps one verdict judge and reuses the resume path. Alternatives: import the reader into dispatch directly (rejected: creates an import cycle); add a separate lane screen and resume launcher (rejected: duplicates existing views and session selection).

Agent decision (2026-12-01, yolo): keep dispatch status JSON as an array of run rows and add lanes_unavailable to readable rows when collection fails. Why: existing consumers can still map runs while seeing the failure reason. Alternatives: wrap every response in a new object (rejected: breaks existing array consumers); omit unreadable lane evidence (rejected: falsely implies there are no failures).

Local closure is proposed conditional on the final PR head passing ci-ok and merging. AC4 remains unmarked locally; CI evidence belongs in the PR body.
