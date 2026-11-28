---
id: T-MWER8SVF7PY4
title: "Make a worktree's lock hand-over atomic between launch, claim and clean-up"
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
    text: "With a reservation (worktree-owner.mjs reserve) made between clean-up's last read of a worktree's lock and its `git worktree unlock` (a git wrapper in the fixture reserves at that point), the reservation either waits for clean-up or is refused: it never reports success for a worktree that clean-up then moves into the trash. The test 'a reservation and a clean-up never both win a worktree' in tests/ops-worktrees.test.mjs passes and fails on the code before the fix."
    check:
      command: "grep -q 'a reservation and a clean-up never both win a worktree' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "Two reservations of one unlocked worktree started together never both succeed: lockTo's unlock-then-lock runs under the same per-repository lock. The test 'two reservations at once: one wins' in tests/autonomy-flags.test.mjs passes."
    check:
      command: "grep -q 'two reservations at once: one wins' tests/autonomy-flags.test.mjs && node --test tests/autonomy-flags.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: "Clean-up never unlocks a worktree whose lock is a Morse transfer's (`orbit:transfer=<ticket>`): `_wt_unlock_orbit` and its callers leave that lock and the worktree in place and say why, while a session's own lock is released as before. The test 'clean-up leaves a transfer lock alone' in tests/ops-worktrees.test.mjs fails before the fix."
    check:
      command: "grep -q 'clean-up leaves a transfer lock alone' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: lib/morse/transfer.mjs }
  outputs:
    - { kind: path, ref: ops/agents.zsh, ac: [AC1, AC4] }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs, ac: [AC2] }
  effects:
    writes: [ops/agents.zsh, plugin/lib/worktree-owner.mjs, tests/ops-worktrees.test.mjs, tests/autonomy-flags.test.mjs]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.95171, session: 34e88479-f3bd-43ad-8a15-9ca6c6fb5289, usage: { input: 140, cache_creation: 196751, cache_read: 10380409, output: 65053 }, context_pct: 21 }
---

Found while fixing BF-MWEN50MPNDHM (clean-up re-checks a worktree's lock just before it removes it). That fix makes
`_wt_unlock_orbit` compare the lock with the judged one before it unlocks, but git has no compare-and-unlock: the
read (`git worktree list --porcelain`) and the `git worktree unlock` in ops/agents.zsh (`_wt_unlock_orbit`) are two
commands, a few milliseconds apart, and the following `mv` is a third. The writers on the other side take no lock
that clean-up holds:

- `reserve` and `claim` in plugin/lib/worktree-owner.mjs read the worktree's owner, then `lockTo` unlocks and locks
  again (lines 103-108): two launches can both read `unlocked` and both succeed, and a reservation that lands between
  clean-up's read and its unlock is still removed.
- `_wt_untake` (ops/agents.zsh) reads the owner, then unlocks, the same check-then-act.
- `_wt_unlock_orbit "$dir"` after a failed program handoff or a launch that never started (ops/agents.zsh, the
  dispatch paths) drops whatever `orbit:*` lock is there by then, without comparing it with the reservation that
  dispatch made.

## What to change

- One per-repository lock for every lock transition: `reserve`, `claim`, `_wt_untake`, and clean-up's last look
  through its `mv`. Clean-up already holds `orbit-wt-clean.lock` (a flock in the repository's git folder) for its
  whole run; holding it for the whole run would make a launch wait on a long clean-up, so use a second, short lock
  around each transition instead, taken by both sides. Bounded wait, refusal naming the holder
  (design map: PH8016FB826DBB19ADE17A-S1-LOCK_NEEDS_RECLAIM_AND_BOUND).
- The dispatch paths release the reservation they made (compare with the reason they wrote), not any Orbit lock.

## Edge cases

- The claim hook runs at SessionStart in Node, clean-up in zsh: both must take the same lock (an fcntl lock from
  `zsystem flock` and a Node lock are not the same mechanism; pick one both can use, for example a lock folder
  made with mkdir plus a dead-holder check, or a small helper both call).
- A reservation refused because clean-up holds the transition lock says so, and the launch can be retried.

## Tests that prove it

The two named tests, the first with a git wrapper that reserves between the read and the unlock, as the
BF-MWEN50MPNDHM tests in tests/ops-worktrees.test.mjs do. Run each against the parent commit once before the fix,
and include the failure mode: a transition lock that cannot be taken refuses the reservation and keeps the worktree.

## Progress

2026-11-15, with Morse's transfers (docs/MORSE.md, "Transfers"): the Node side is done. `withTransition` in
plugin/lib/worktree-owner.mjs is the per-repository lock, a folder `orbit-owner.lock` in the git common folder taken
with `acquireHeldLock` (plugin/lib/state.mjs): a holder that died or held it past a minute is taken over through a
tombstone rename, so two waiters cannot both win; a live one is waited on for 5 s, then refused by name, and `reserve`
returns that as a refusal. `reserve`, `claim` and `orbit wt claim` re-read the lock inside it, and `compareAndLock`
uses it for transfers. AC2's test passes, and fails on the
parent commit. Still to do here: clean-up's side in ops/agents.zsh (`_wt_unlock_orbit`, `_wt_untake`, the last look
before `mv`) taking the same folder lock, the dispatch paths releasing only their own reservation, and AC1's test.

## Amendment, 2026-11-17

AC4 and the spec block were added. Clean-up's one-argument `_wt_unlock_orbit` (ops/agents.zsh:1212, and its caller near :2358) drops any `orbit:*` lock, a Morse transfer's `orbit:transfer=<ticket>` included, so a clean-up during a hand-over could trash a worktree that is changing owner. This task is a member of [EN-MWK1WQUCI4XH](en-mwk1wquci4xh.md) and must land before any project raises Morse to the transfer stage; [EN-MWK1WL0D7XVX](en-mwk1wl0d7xvx.md) follows it in ops/agents.zsh.

## Cause (2026-11-18)

Reproduced first: 'a reservation and a clean-up never both win a worktree' and 'clean-up leaves a transfer lock alone'
(tests/ops-worktrees.test.mjs), run with `node --test --test-name-pattern='never both win|transfer lock alone'
tests/ops-worktrees.test.mjs` on the parent commit (d4c86e74), failed: "the reservation reported success (… raced
reserved) for a worktree clean-up then removed", and "a worktree changing owner stays" (actual false).

Hypothesis: clean-up's `_wt_unlock_orbit` (ops/agents.zsh, the read at its `git worktree list --porcelain`, then
`git worktree unlock`) and the `mv` after `_wt_recheck` take none of the locks the Node side's `withTransition`
(plugin/lib/worktree-owner.mjs) takes, so a `reserve` can land between them; and the judgement in `_wt_clean` keeps
only a non-`orbit:*` lock, so `orbit:transfer=<ticket>` was judged releasable. Evidence that would refute it: the race
test still failing with clean-up holding `orbit-owner.lock` around the read, unlock and move. Confirmed: with the
read, unlock, move and prune inside `_wt_transition` (the same folder, taken through `worktree-owner.mjs
transition-take --holder <shell pid>`, so `acquireHeldLock`'s dead-holder takeover applies to the shell too), the
reservation in the wrapper waits its bound and is refused by name, and the test passes; with the transfer lock kept in
the judgement and refused by `_wt_unlock_orbit` (status 4), the transfer test passes.

Fix: `_wt_transition`, `_wt_retire` and `_wt_forget` in ops/agents.zsh; `_wt_unlock_orbit` refuses a transfer lock;
`_wt_reserve` keeps the reason it wrote per dir, and `_wt_untake` releases only that one (`worktree-owner.mjs
release`, compare and unlock inside the transition), which the Mirror handoff and `_mirror_run` now use instead of
`_wt_unlock_orbit`. `ORBIT_OWNER_WAIT` bounds the wait on both sides.

Agent decision (2026-11-18, yolo): clean-up takes the transition lock through a Node helper (`transition-take --holder <pid>`) that writes the shell's pid as holder, and releases it in zsh by token. Why: one lock implementation (acquireHeldLock) with its tombstone takeover, instead of a second copy of that protocol in zsh. Alternatives: a zsh mkdir lock reimplementing holder.json and the takeover (rejected: `mv` onto an existing folder nests it, so the takeover's put-back is not atomic in zsh); moving the whole last step into Node (rejected: clean-up's git calls would leave the shell, which the fixture's git wrappers and the task's scope keep there).
Agent decision (2026-11-18, yolo): a dispatch's reservation is remembered in the shell that made it (`_wt_reserved`), and `_wt_take` forgets an earlier one for the same folder. Why: the reason is known only where `reserve` ran, and every `_wt_untake` runs in the shell of its `_wt_take`. Alternatives: a reservation file in the state folder (rejected: a second record to keep in step with git's lock); comparing only the lock's kind (rejected: another launch's reservation is the same kind).
