---
id: BF-MWAOFV7Z8OAT
title: Clear a backlog observer watch error once its path is no longer watched, and name the unlock for a locked worktree whose folder is gone
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With an observer that recorded a watch error for a path in a worktree, and that worktree then removed with `git worktree remove`, the test 'a watch error for a path no longer watched is dropped' in tests/backlog-state.test.mjs passes: the next fresh read answers fresh and its status lists no watch error for that path, while a watch error for a path still wanted keeps the read refused, naming the path. It fails on the code before the fix."
    check:
      command: "grep -q \"^test('a watch error for a path no longer watched is dropped'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "With a locked worktree whose folder is gone, the test 'a locked worktree whose folder is gone names the unlock' in tests/backlog-state.test.mjs passes: the fresh read's refusal names `git worktree unlock <path>` before `git worktree prune`, and an unlocked one keeps today's message. It fails on the code before the fix."
    check:
      command: "grep -q \"^test('a locked worktree whose folder is gone names the unlock'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: lib/backlog-index.mjs }
    - { kind: fixture, ref: tests/helpers/slow-backlog-observer.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_observer.mjs, ac: [AC1] }
    - { kind: path, ref: lib/backlog-index.mjs, ac: [AC2] }
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/backlog_observer.mjs, lib/backlog-index.mjs, tests/backlog-state.test.mjs, changelog.d/bf-mwaofv7z8oat.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2345b-3c6d-75a1-a0dc-33c33d58d0d0, usage: { input: 80458, cache_read: 2765696, output: 7612 }, context_pct: 38.1 }
---

## Review note (2026-11-27, checked at 086665a8)

Both halves are still present.

- **Watch errors.** ops/backlog_observer.mjs line 180 closes the watcher of a path no longer wanted but keeps that
  path's entry in `watchErrors`; an entry is deleted only when a watch on the same path succeeds (line 190). The
  snapshot is then marked stale and the fresh read refused.
- **Locked worktree.** The "folder is gone: run `git worktree prune`" messages are in lib/backlog-index.mjs (lines
  317 and 383), not in the observer, and `worktreeRecords` in that file drops the `locked` field. So
  lib/backlog-index.mjs is in this task's write set, which the text below does not say.

The paragraph below that calls BF-MW24RPSAM9D2 open is out of date: it is DONE, and the behaviour it describes is
deliberate. Ignore that paragraph.

Fixtures: for AC1, a preload that wraps `fs.watch` and throws EMFILE for paths under the second worktree (the
observer imports `watch` from the module, so the preload must sync the ES exports). For AC2, call the index
directly with a worktree that was locked and then deleted, as the existing gone-folder test does, and check both
the reconcile and the fresh read. Both checks grep for their named test at the start of a line, so they fail today.
Files this task creates: changelog.d/bf-mwaofv7z8oat.md.

Several open tasks write the observer and its test file (ops/backlog_observer.mjs, lib/backlog-index.mjs,
tests/backlog-state.test.mjs): BF-MWAO0VWN2PXJ, BF-MWAOFV7Z8OAT, BF-MWESTRQOJVVM, BF-MWG7D4XQ1M07, BF-MWG7D566WWFH,
EN-MWX9MMLK1GIH and BF-MWYBSBJVBYLC. None is a prerequisite of another; whichever lands later merges `origin/main`
first. BF-MWG7D4XQ1M07 rewrites the close loop at line 180; this task is the smaller change and is
better landed first.

Found by reading, while T-MVZSK9Q8E0YG made the fresh read's refusals name their cause. Neither was run.

- **A watch error outlives its path.** `watchers` in ops/backlog_observer.mjs records a failed watch in
  `entry.watchErrors[path]` and deletes it only when a later watch of the same path succeeds. Watchers for paths no
  longer wanted are closed, but their errors are not removed. So once a worktree that had a watch error is removed,
  the error stays, the snapshot stays `stale`, and every fresh read is refused until the observer restarts. An
  observer with a subscriber (an open BACKLOG) does not idle out, so that can be a long time. Since T-MVZSK9Q8E0YG
  the refusal names the path, which is how an operator will see it. Drop the errors of paths that are no longer
  wanted in the same pass that closes their watchers.
- **A locked worktree whose folder is gone.** T-MVZSK9Q8E0YG's message for a registered worktree with no folder
  says to run `git worktree prune`. Git does not prune a locked worktree, so for one of those the next step does
  not work. `git worktree list --porcelain` marks it `locked`: say `git worktree unlock <path>` first.

Also seen, for whoever touches the dispatch guard next (BF-MW24RPSAM9D2 is the open task there): the guard relays
only the last line of the live gather's error, so a refusal of several lines loses its start.

Tests: the two named cases in tests/backlog-state.test.mjs, each run once against the parent commit to see it fail.
For the watch error, make the watch fail through a seam the test owns (the preload
tests/helpers/slow-backlog-observer.mjs shows the shape), not by exhausting file handles.

## Reproduction and diagnosis

On parent `6d3cb717`, before editing runtime code, each of these exited 1:

- `node --test --test-name-pattern='a watch error for a path no longer watched is dropped' tests/backlog-state.test.mjs` still refused the first fresh read after removal with `cannot watch …/second/backlog (EMFILE: fixture watch limit)`. The observer had verified the same error while the worktree existed.
- `node --test --test-name-pattern='a locked worktree whose folder is gone names the unlock' tests/backlog-state.test.mjs` reported only `git worktree prune` at lib/backlog-index.mjs:403. The fixture had already locked the registration and deleted its folder.

Hypothesis: each refusal uses incomplete bookkeeping about the current Git worktree list. At ops/backlog_observer.mjs:206–220 a failed watch has an error but no handle, so retiring obsolete handles cannot remove the error. At lib/backlog-index.mjs:54–58 the porcelain parser discards the lock, and lines 337 and 403 always suggest pruning. A cold task index can also have no stamps for a missing folder to check at verification. Confirmation requires the same observer to recover after removal while naming an active failure, and both index read paths to give the unlock before prune only while Git reports the lock. A failure of either regression after reconciling those records would refute this diagnosis.

Agent decision (2026-12-02, yolo): Use Git's current worktree registration to give the recovery command, including on the first verified read with no indexed task stamps. Why: an operator needs the same actionable refusal after an observer restart. Alternatives: use the last published lock state (rejected: a lock can change between reads); infer the lock from a missing folder (rejected: both locked and unlocked folders can be missing).

Both named regressions pass with the fix. The observer now removes error entries outside the desired watch set independently of handles. Git's porcelain lock flag drives one missing-folder message shared by verified task and association reads. The tests cover an active watch failure, recovery in the original process, warm and cold reads, and the same registration after unlocking and pruning.

Found work, minted as T-MX88KTSTJ0BY (2026-12-04): the day-worktree reuse path in ops/unblock.mjs (`cutDayWorktree`, shared by REFRESH) also suggests pruning without checking whether a missing worktree is locked.

## Finishing (2026-12-04)

Pull request #158's first `ci-ok` run (46793339566, head a8ec9e10) failed on one case outside this change: 'file opener keys are advertised in both pickers and only change the result bar (source)' at tests/ops-ui.test.mjs:4629, which read the SEEDLING picker's `--keys` line on the pull request's merge with the `main` of that day. Since then `main` changed all three of this task's source files, so `origin/main` (7bf4b64) was merged into the branch, as the review note says the later lander does. It merged with no conflict.

On the merged tree both named tests pass, and each fails again with its fix taken out: with the `watchErrors` pass removed from ops/backlog_observer.mjs the fresh read after `git worktree remove` is still refused with `cannot watch …/second/backlog (EMFILE: fixture watch limit)`; with `locked` forced to false in `worktreeRecords` the refusal names only `git worktree prune`.

Agent decision (2026-12-04, yolo): Merge `origin/main` into the branch rather than rebase it. Why: the branch is already published as pull request #158 and a rebase would need a force push, which the rules forbid; the task's review note names a merge. Alternatives: rebase and force-push (rejected: force push is never allowed); leave the branch behind `main` (rejected: `main` rewrote the same three files, so the regressions had to be proved against it before landing).
