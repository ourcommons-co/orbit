---
id: BF-MWTFMEIHMRWH
title: Release dead Claude session locks during the worktree probe
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - T-MVZTP613F46M
blocked_reason: null
created: 2026-11-23
origin: { by: agent, via: drain, drain: en-mwszhbcbgl0t }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A worktree probe over a dead-pid Claude session lock releases it and preserves orbit-last-session before unlocking. A subprocess fixture proves Agent View's equivalent git worktree remove is refused before the sweep and succeeds after it; the regression fails before the fix."
    check:
      command: node --test tests/worktree-release.test.mjs tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "The sweep retains live, pid-less, malformed, launch, brainstorm, transfer, Codex, Mirror and foreign locks; concurrent replacement wins. An unavailable process or worktree read retains ownership, and transition contention returns within a documented bound."
    check:
      command: node --test tests/worktree-release.test.mjs tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes the required ci-ok check, including static-safety.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/hooks/worktree-release.mjs }
    - { kind: path, ref: ops/agents.zsh }
  outputs:
    - { kind: path, ref: plugin/hooks/worktree-release.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: ops/agents.zsh, ac: [AC1] }
  effects:
    writes: [plugin/hooks/worktree-release.mjs, ops/agents.zsh, docs/OPS-MENU.md, changelog.d/bf-mwtfmeihmrwh.md, tests/worktree-release.test.mjs, tests/ops-worktrees.test.mjs]
    changes: [plugin-hook, ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.6172, session: 5f26d407-1c15-4c20-b1e5-50857590d592, usage: { input: 124, cache_creation: 152088, cache_read: 7546099, output: 44539 }, context_pct: 16.4 }
---

A Claude session that crashes without SessionEnd keeps its Orbit worktree lock, so Agent View cannot delete its row until wt clean. Add a bounded dead-pid sweep that the worktree probe can invoke, preserving exact resume evidence and every live or unidentifiable holder.

## Root-cause hypothesis

SessionEnd cannot run when Claude crashes, leaving orbit:session=<id>@<pid> in git's
worktree registration. standing already treats the dead holder as claimable, but
Claude row removal still refuses the lock. Confirm with a child process that exits
without invoking SessionEnd; refute if the worktree probe already releases it.

## How

Add a bounded --sweep mode in plugin/hooks/worktree-release.mjs, invoked by
_wt_probe in ops/agents.zsh. Reuse the transition lock and compare-and-unlock,
saving the exact released reason first. Restrict this path to identifiable Claude
locks with verified dead PIDs. Do not change live ownership or remove worktrees.
Document the probe's side effect and add an adopter changelog fragment.

## Tests that prove it

Use scratch repositories and temporary HOME. Run the sweep as a child process,
then exercise _wt_probe through the existing zsh fixture. Test a dead process,
a live process, all protected reasons, failed reads, failed record writes and a
concurrent replacement. Assert exit code, receipts, preserved resume context and
the git removal result. Record the regression failing on the parent commit.

## Cause

Confirmed. Reproduced with a stand-in Claude process that claims a worktree through the real SessionStart hook,
then exits without SessionEnd (tests/worktree-release.test.mjs `R1: ...`). On the parent commit (c2ea9b91) the
worktree stays locked `orbit:session=S1@<ended pid>`, `git worktree remove` is refused (`locked`), and nothing
short of `wt clean`'s removal releases it: `node --test --test-name-pattern=R1 tests/worktree-release.test.mjs
tests/ops-worktrees.test.mjs` fails all three R1 cases there (no receipt; `_wt_probe` writes no `released` file and
leaves the lock). The only release path was plugin/hooks/worktree-release.mjs's SessionEnd branch, and _wt_probe
(ops/agents.zsh) read agents but changed no lock. Fix: `worktree-release.mjs --sweep <dir>` calls
`releaseEnded` (plugin/lib/worktree-owner.mjs), which releases only identifiable Claude session locks whose pid the
kernel reports gone (ESRCH), through the existing compareAndUnlock with `rememberSession`, so the exact reason is saved
before the unlock and a replaced lock wins; it waits on a busy transition for at most SWEEP_WAIT_MS (1 s), once.
`_wt_probe` runs it beside the other probes (`_wt_sweep`), and a sweep that keeps a lock never fails the probe.

## Found by

T-MVZTP613F46M explicitly leaves crash recovery to wt clean. This follow-up covers
the remaining adopting-project Agent View removal failure within EN-MWSZHBCBGL0T.

## Agent decisions

Agent decision (2026-11-26, yolo): add the spec block the backlog requires, drawn from the files this task's How and Tests name, so drain EN-MWSZHBCBGL0T can dispatch it. Why: spec_missing was the only reason it was held. Alternatives: turn off backlog.requireSpec (rejected: weakens every task's routing to unblock two); leave it for the operator (rejected: yolo, and the block is derivable from the task's own text).
Agent decision (2026-11-26, yolo): the sweep's release logic lives in plugin/lib/worktree-owner.mjs (releaseEnded), with the hook's --sweep mode as its command line. Why: the concurrent-replacement case needs a stale snapshot passed in, which a child process cannot be given deterministically, and the library already owns every other lock transition. Alternatives: all logic inside the hook (rejected: the race could only be tested by timing); a new worktree-owner.mjs subcommand (rejected: the task names the hook's --sweep).
Agent decision (2026-11-26, yolo): a busy transition ends the sweep after one wait of 1 s (exit 75), keeping every remaining lock, instead of ORBIT_OWNER_WAIT's 5 s per lock. Why: the probe runs on every Ops menu draw, so its bound must be small and independent of the number of locks. Alternatives: the default 5 s wait per lock (rejected: unbounded in the lock count); no wait at all (rejected: a claim's brief transition would skip the sweep needlessly).
