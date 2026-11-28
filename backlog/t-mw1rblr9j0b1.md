---
id: T-MW1RBLR9J0B1
title: Make Ops PULL take launch.lock and recheck under it
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
tags: [concurrency]
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With `<runs>/launch.lock` held, Ops PULL does not move the main checkout until the lock is released; a lock held past the bounded wait makes PULL report it without removing it; a checkout that became dirty during the wait is refused with HEAD unmoved. tests/ops-pull-launch-lock.test.mjs fails on the parent commit and passes after the fix."
    check:
      command: "node --test tests/ops-pull-launch-lock.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "docs/PROGRAM.md's list of fast-forward paths under launch.lock names Ops PULL."
    check:
      command: "grep -q 'Ops PULL' docs/PROGRAM.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1bd60-38bd-7600-a8a6-a1f744b46849, usage: { input: 87569, cache_read: 1796608, output: 9798 }, context_pct: 40.5 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: PULL still races dispatch and BATCH fast-forwards on the shared checkout; the launch.lock invariant survives retirement of the program specification that records it.

Ops PULL fast-forwards the main checkout outside the shared lock. `_ops_pull` (ops/ops_menu.zsh:937) runs `git fetch` and `git merge --ff-only` directly and checks only the git index lock, while docs/PROGRAM.md (section "One checkout, several lanes") and the project-map entry LAUNCH_LOCK_SHARED_WITH_FAST_FORWARD require every fast-forward of the main checkout to hold `<runs>/launch.lock`. A press can race a dispatch's `_main_sync`, `syncMain` or chain/launch-agent.sh on one git index. This holds whether or not PULL is ever automated.

Route the fast-forward through the existing lock (`plugin/lib/launch-lock.mjs`, as `_main_sync` does), keep MERGE_TRACKING_REF_NOT_LOCK (no lock around a bare fetch), and repeat the branch, clean and local-commit checks under the lock so a change made while waiting is seen.

Tests that prove it: tests/ops-pull-launch-lock.test.mjs on tests/helpers/ops-fixture.mjs with a scratch repository and a temporary HOME: the lock held, PULL does not move HEAD until release; the checkout dirtied while PULL waits, PULL refuses and HEAD stays; a lock held past the wait, PULL reports the lock and is not stealing it. Run it against the parent commit first.

## Investigation

Parent: `9d2cb036434764ee376e548b13e36fa8b5c41458`. Before changing runtime code,
`node --test tests/ops-pull-launch-lock.test.mjs` exited 1 (all five cases failed):
PULL printed `Fast-forward` and added the incoming file while another launcher still owned
`launch.lock`, instead of reaching the lock-wait barrier.

Root-cause hypothesis (before the fix): `ops/ops_menu.zsh:994-1008` checks the checkout once,
fetches, and invokes `git merge --ff-only` directly. Its index-lock check cannot serialize it
with launchers, and its pre-fetch checks cannot see changes made while waiting for a shared lock.
Confirmation would be the same regression waiting with HEAD unchanged, then refusing changes
made during that wait after routing the rechecks and merge through `launch-lock.mjs`.
If HEAD still moves under contention, or a changed checkout merges after release, the hypothesis
or critical-section boundary is incomplete.

The fix invokes the existing locked-command wrapper after fetch, with `_ops_pull_locked`
rechecking branch, cleanliness, index lock and local commits before the merge. The wait-barrier
tests confirm that HEAD stays put during contention and that dirty, switched-branch and
local-commit changes are refused after release. Both the default and overridden runs directory
are covered. The timeout case exercises the real bounded wait and verifies the other owner's
lock contents survive. The shared lock implementation is unchanged.

Agent decision (2026-11-09, yolo): Reuse `launch-lock.mjs --` around a shell helper for the rechecks and merge. Why: it preserves PULL's diagnostics and keeps fetch outside the existing lock. Alternatives: use `--sync` (rejected: it fetches inside the lock and changes PULL's reporting); add shell locking (rejected: duplicates the shared lock protocol and timeout policy).

Sibling search: the other nearby main-checkout fast-forwards in `chain/start.mjs`,
`chain/launch-agent.sh` and Ops `_main_sync` already hold the shared lock. `_bs_refresh`
resets its separate brainstorm worktree, not the main checkout. No new found work.

Lesson: none; the violated invariant is now a regression test and documented lock boundary.
