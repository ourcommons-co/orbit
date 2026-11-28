---
id: BF-MWEN50MPNDHM
title: "Re-check a worktree's lock and processes just before clean-up removes it"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a worktree judged eligible whose lock is replaced by a new orbit:launch= or orbit:session= lock after the judgement and before the removal (a git wrapper in the fixture takes the lock at that point), wt clean keeps the worktree and its new lock and reports it as kept. The test 'clean-up keeps a worktree whose lock changed after it was judged' in tests/ops-worktrees.test.mjs passes and fails on the code before the fix."
    check:
      command: "grep -q 'clean-up keeps a worktree whose lock changed after it was judged' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "A process that starts with its working directory in an eligible worktree after the probe and before the removal keeps that worktree: the per-worktree process check runs again immediately before the move. The test 'clean-up re-checks for an agent just before it removes a worktree' passes."
    check:
      command: "grep -q 'clean-up re-checks for an agent just before it removes a worktree' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "Two wt clean runs started together on one repository never both judge and remove: the second waits a bounded time for a whole-run lock, then either runs after the first or exits non-zero naming the holder. The lock is released when its holder dies. The test 'two clean-ups at once run one after the other' passes."
    check:
      command: "grep -q 'two clean-ups at once run one after the other' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 11.144429, session: 5f222850-5b1a-41d1-b825-16f2ca85066b, usage: { input: 70, cache_creation: 171149, cache_read: 5504999, output: 44315 }, context_pct: 20.2 }
---

`_wt_clean` (ops/agents.zsh) reads each worktree's lock once, early in its loop (the `wlockwhy` read, about line
1147), judges it, and only later calls `_wt_unlock_orbit` (about lines 1223 and 2297-2301), which removes whatever
`orbit:*` lock is on the worktree by then. A launch that reserves the worktree between the two (`_wt_take`, or a
dispatch that reuses a task's existing worktree) has its fresh lock removed and its worktree moved to the trash
under it. The process probe (`_wt_probe`) is likewise taken once for the whole run. There is no whole-run lock, so
two runs can judge the same worktrees at once.

This race exists in the manual clean-up today. It matters more once clean-up runs automatically (EN-MWEN50VCZALS,
EN-MWEN512Z6MB7), so it is fixed first.

## What to change

- Unlock only when the lock still equals the one that was judged (compare and unlock); otherwise keep the worktree
  with a blocker that says its lock changed.
- Re-run the agent and process check for that one worktree immediately before the `mv` into the trash.
- Take one whole-run lock per repository with `zsystem flock` (as the trash block already does near line 1063; a
  flock is released when its holder dies, so no stale holder is possible). A second run waits a bounded time, then
  refuses with a distinct message naming the holder (design map: PH8016FB826DBB19ADE17A-S1-LOCK_NEEDS_RECLAIM_AND_BOUND).
- Hold nothing across the detached trash sweep.

## Edge cases

- The lock disappears entirely between judgement and removal (the session ended): still eligible, proceed.
- The lock changes from one session to another: keep.
- The lock file cannot be read at the re-check: keep (fail closed, as `cannot read git status` does).
- `--preview`, `--summary` and `-n` write nothing and take no whole-run lock.

## Tests that prove it

The three named tests, behind `{ skip: NO_ZSH }` with a source-level pin beside them, using a git wrapper that
acts between the judgement and the removal as the `_wt_times` regression in tests/ops-worktrees.test.mjs does. Run
each against the parent commit once before the fix. Record the cause in this file.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Cause (recorded 2026-11-13)

Reproduced first, on the parent commit 2d008b9c, with
`node --test --test-name-pattern='clean-up keeps a worktree whose lock|clean-up re-checks for an agent|two clean-ups at once' tests/ops-worktrees.test.mjs`:
all three failed. With a git wrapper that takes a lock right after the worktree's landed check, the run printed
`chore/launched ✓ removed` and `chore/taken ✓ removed` (`removed 4 · kept 0`); with an agent that appears in the
hold scan after the probe, `chore/late ✓ removed`; and a second run started while the first sat in its fetch judged
at once instead of waiting.

Hypothesis, stated before the fix: `_wt_clean` checks and acts at different times with nothing joining the two. The
lock reason comes from the one `git worktree list` snapshot taken before the loop (`_wt_candidates`), the agents from
the one `_wt_probe` before that, and the removal line (`elif _wt_unlock_orbit "$wpath" && mv …`) read the lock again
only to drop any `orbit:*` reason, never comparing it with the judged one; nothing made a second run wait. It would
be refuted if a reservation made in the window were still honoured (it was not: the fixture's fresh
`orbit:launch=` lock was unlocked and the folder moved), or if the removal read the agents again (it did not).

The fix closes each gap where it was: `_wt_unlock_orbit <dir> <judged reason>` unlocks only the lock that was
judged (status 2 when it changed, 3 when the lock cannot be read, 0 when it has gone); `_wt_recheck` runs the hold
scan again for that one worktree and then that compare-and-unlock, as the last step before the `mv`; and
`_wt_clean_alone` holds a per-repository `zsystem flock` (`orbit-wt-clean.lock` in the git folder) around a run
that removes, released before the detached sweep, with a bounded wait (`ORBIT_CLEAN_WAIT`, default 30 s) and a
refusal (status 75) that names the holder. The same three tests pass after it.

What remains: git has no compare-and-unlock, so a few milliseconds separate `_wt_unlock_orbit`'s read from its
unlock and the `mv`, and the launch side (`worktree-owner.mjs reserve`) takes no lock clean-up holds. That sibling
is T-MWER8SVF7PY4.

Agent decision (2026-11-13, yolo): the re-check counts as new only an agent the dispatch rule (`_binding_holds`) would refuse and that is not one this run already saw resting in the worktree or ended there. Why: the first judgement lets finished sessions rest in a worktree and ends idle ones, so a plain "any hold" rule would keep every worktree whose session this run had just ended. Alternatives: re-run the whole probe and judgement per worktree (rejected: four probes and a second copy of the judgement for every removal); count any process with its working folder there (rejected: a left-over dev server is a warning by design and never stops the clean, tests/ops-worktrees.test.mjs "tab warns only when active").
Agent decision (2026-11-13, yolo): the whole-run lock is a file in the repository's git common folder, the wait is 30 s (`ORBIT_CLEAN_WAIT`) and the refusal exits 75. Why: the git folder is the repository's identity whatever path names it, a clean-up of a few dozen worktrees ends inside 30 s, and the design map entry asks for a distinct exit code. Alternatives: a lock under `~/.cache/wt-trash` keyed by the path (rejected: two paths to one repository would get two locks); refuse at once without waiting (rejected: the criterion asks for a bounded wait, and the view's `c` pressed twice should just run twice).
