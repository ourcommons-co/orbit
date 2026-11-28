---
id: T-MW1F5PVE5ZHM
title: Stop stale worktrees reporting every newly minted task as a local deletion
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A worktree that branched before a task was minted on the base, and never touched that task, produces no `local-deletion` observation for it; a worktree that really deleted a task it had still does. The test 'a task minted after a worktree branched is not its local deletion' in tests/backlog-state.test.mjs passes."
    check:
      command: "grep -q 'a task minted after a worktree branched is not its local deletion' tests/backlog-state.test.mjs && node --test --test-name-pattern 'a task minted after a worktree branched' tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a21544-c47b-7e20-973f-ba8bc9ba2c44, usage: { input: 67480, cache_read: 1003264, output: 7104 }, context_pct: 28.3 }
---

`BacklogIndex.reconcile` (lib/backlog-index.mjs) compares each worktree's task files with the landed tasks and records
`local-deletion` for every landed task the worktree lacks. A worktree that is simply behind the base lacks every task
minted since it branched, so it reports them all as deleted.

Measured 2026-11-04 with 26 worktrees: 12.8 MB of a 19.5 MB snapshot was `observations`, and 1,044 of its 1,384 rows
were `local-deletion`. The size is sent on every snapshot and adds to what the live scan waits for. Those rows also
claim something untrue, for any reader of observations.

Telling the two apart needs the merge base: a task is a local deletion only if it existed at the worktree's merge base
with the base ref. Check the cost of that lookup, since reconcile runs every 30 seconds per repository and fresh
requests have a five second bound; cache it by head and base as the associations are cached.

Tests: a fixture worktree branched before a mint on the base, and one that deleted a task it had.

## Investigation

On parent `9c29eb9938c1`, `node --test --test-name-pattern 'a task minted after a worktree branched' tests/backlog-state.test.mjs` exited 1. Both `early` and `later` reported the minted task as deleted. Only `later` had the file and removed it.

Hypothesis: the missing-ID check at lib/backlog-index.mjs:332 uses only the two tips and treats every absent landed ID as a deletion. Checking membership at their common ancestor should drop the observation from `early` and retain the one from `later`. Either a surviving false deletion or a lost real deletion would refute this.

Confirmed by the passing regression after gating missing landed IDs on their presence at the merge base. The shared task-tree reader recognizes active and archived task filenames. A second fixture commits a deletion on one branch and archives the task on the other. A failed ancestor-tree read refuses publication and a retry reports the deletion.

Lookup cost on 2026-11-26, with 11 registered worktrees, 8 distinct heads and 1,197 landed tasks at `9c29eb9938c1`: checking all 11 histories sequentially took 563 ms and 14 Git processes cold, then under 1 ms and zero processes warm. This measures the history lookup alone. Reconcile skips it for worktrees missing no landed tasks.

Agent decision (2026-11-26, yolo): cache merge-base task IDs in memory by repository, worktree head and base commit, checking the configured task directory on reuse. Why: unchanged scans reuse the listing across worktrees at the same head. Alternatives: store the IDs in snapshots (rejected: increases the payload this fix reduces); query Git per missing task (rejected: process count grows with the backlog).
