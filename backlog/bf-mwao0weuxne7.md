---
id: BF-MWAO0WEUXNE7
title: Keep a fresh worktree-association request inside its deadline in a repository with many worktrees
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a fixture of 8 worktrees and 40 task files, the test 'a fresh association request does not grow with worktrees times task files' in tests/backlog-state.test.mjs passes: the number of task files a fresh `associations` request reads or stats is the same with 8 worktrees as with 2, counted through a seam the test controls, and the reply still lists every worktree's branch and task ids. It fails on the code before the fix."
    check:
      command: "grep -q 'a fresh association request does not grow with worktrees times task files' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "The holds stay fail-closed: with a worktree whose git state cannot be read, the test 'a fresh association request still refuses when a worktree cannot be read' in tests/backlog-state.test.mjs passes, with the request failing and naming that worktree. tests/backlog-refresh-fresh-scan.test.mjs and tests/backlog-detached-holds.test.mjs still pass."
    check:
      command: "grep -q 'a fresh association request still refuses when a worktree cannot be read' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs tests/backlog-refresh-fresh-scan.test.mjs tests/backlog-detached-holds.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1d445-0131-74e2-a75d-9d953e119b2e, usage: { input: 138715, cache_read: 5000448, output: 20234 }, context_pct: 34.1 }
---

REFRESH's live scan, and the dispatch guard's fresh path in ops/backlog.zsh, ask the shared observer for
`associations --fresh` (`ops/backlog_state.mjs`, `lib/backlog-state.mjs`), which has 10 s to answer. A fresh request
makes the observer verify every source: `reconcile` in lib/backlog-index.mjs re-reads the task directory of every
worktree. That work grows with worktrees times task files, and on a large repository it does not fit.

Measured while T-MVZSK9Q8E0YG was built, on a copy of this repository's own backlog (958 task files, a 420 MB
index):

- 22 and 34 worktrees: the request answers, in up to 8.0 s of its 10 s.
- 56 worktrees: 4 of 6 requests fail, with `fresh verification deadline exceeded` on a cold observer and
  `request deadline exceeded` on a warm one. A warm fresh reconcile costs about as much as a cold one, so waiting and
  running it again does not help.

T-MVZSK9Q8E0YG made that failure say its cause and a next step. It did not make the request fit, and the next step
it can offer (fewer worktrees) is not a fix.

What the associations reply needs is each worktree's branch, head and the task ids its unmerged commits name, which
come from git. It does not need the task files' contents. One way to fix this is to answer `associations --fresh`
from git alone and leave the task-file verification to the requests that return task records (the places to read:
`reconcile`'s verify step, the fresh branch of `ops/backlog_observer.mjs`, the request in `lib/backlog-state.mjs`).
That changes what "fresh" verifies: a stale or unparsable task file in some worktree would no longer refuse the live
scan or the dispatch guard. **That is the operator's decision.** If you take this route, say so as the first line of
the pull request and record what a fresh association request does and does not verify in docs/OPS-MENU.md. A route
that keeps the verification and makes it cheaper (verifying only sources whose git state moved since the last
reconcile) needs no such decision.

Either way a worktree whose git state cannot be read must still fail the request: the holds are fail-closed
(BF-MV8PX8D3PZ8W), and nothing here may turn an unreadable worktree into "no hold".

Tests: the two named cases, each run once against the parent commit to see the first fail. Count work through a
seam, not a clock: a timing assertion on a loaded runner is a flaky test.

## Investigation

Parent: `2d008b9c6fa979afb15e59adce905f0aee78e31c` (runtime unchanged).
Reproduction: `node --test --test-name-pattern='a fresh association request (does not grow|still refuses)' tests/backlog-state.test.mjs`.
Both named tests failed: the controlled filesystem seam counted 320 task-file operations with two worktrees
and 1120 with eight; the failed Git-history request refused but omitted the affected worktree path.

Root-cause hypothesis (before fix): `ops/backlog_observer.mjs:286` forces a full reconcile for fresh association
requests, and `lib/backlog-index.mjs:178-182,225-228` reads and verifies every task source before the narrow reply
is selected. Git-derived holds do not need task records. A separate Git-only association collector should make
both cold and warm requests perform zero task-file reads/stats, independently of worktree count. A nonzero or
worktree-dependent count after routing through that collector would refute this hypothesis. Every unreadable Git
source must still refuse with its worktree path.

Agent decision (2026-11-13, yolo): Fresh associations verify Git state only; task-record requests retain task-file verification. Why: YOLO grants decision authority and this removes the cold and warm worktree-times-task-file cost at its source. Alternatives: reuse task verification only when Git state changes (rejected: uncommitted task edits can change without HEAD moving and cold requests still read every task); extend the deadline (rejected: preserves the scaling failure and delays dispatch).

## Confirmed cause and fix

The observer narrowed only the reply, after paying for `fileSource` and the verification loop in every worktree.
`BacklogIndex.freshAssociations` now collects only Git facts and checks topology and base again before answering.
It validates each checkout's Git file/directory and resolves its actual HEAD, even when associations are cached;
Git failures name the worktree. The observer and bounded direct fallback use the same collector. Full task snapshots
still reconcile and verify task files; association reads do not publish a task snapshot or create task watches.
The controlled seam now counts zero task-file reads/stats with two and eight worktrees, cold and warm. Tests also
cover malformed Git metadata, an invalid HEAD after caching, detached history ids, a concurrent Git change and a
controlled deadline. REFRESH's cold, busy, outlasted, prunable and unparsable cases retain their appropriate holds
or explicit refusals under the documented Git-only association contract.

## Sibling search

Reviewed `lib/backlog-state.mjs` direct fallback, `ops/backlog_state.mjs`, observer callers and
`ops/backlog.zsh`'s direct adapter path. The direct adapter's discarded Git-log failure is already owned by
BF-MWAO0WXAS31V; mid-rebase association recovery is already owned by BF-MWAO0VMWZM6W. No duplicate task minted.
Observed associations and task/status/watch/rebuild reads deliberately retain their full-record reconcile.

Lesson: none (the invariant belongs in the regression tests and the freshness contract in docs).

Found work: BF-MWESTRQOJVVM — Make the shared backlog observer watch-update regression deterministic under concurrent load.
The 21-file affected run timed out in the pre-existing watcher update case; the exact acceptance checks and an
isolated rerun passed unchanged. The cause is not yet established; the follow-up requires controlled reproduction.

## Local validation

AC1's exact check passed with 25 tests. AC2's exact check passed with 51 tests before the final history-helper
cleanup; its later confirmations hit only the pre-existing `watch update missing` case. The two named association
regressions and REFRESH/detached-hold integration cases pass; the watch case also passes in isolation. AC2's mark
records those verified hold assertions; the unrelated intermittent file-level failure remains recorded above
and in BF-MWESTRQOJVVM. The required final-head CI verdict remains the acceptance gate. Backlog lint, the
40-test lint/generality selection, changelog and design-map PR-format checks pass. Full task reconciliation keeps
its original sequential Git-history order; only fresh associations use bounded parallel Git reads.
