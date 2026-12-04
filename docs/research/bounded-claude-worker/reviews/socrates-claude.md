# Socrates (claude) on bounded-claude-worker.md

Profile: default. SHA-256: 4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680. Skipped parts: none.

One critique turn, 2026-12-04 08:45 UTC, 1.0 min, read-only in ..

## 1. Is the problem real, and for whom?

Yes. Phase 3 of EN-MX8EHPJ8QG94 (`backlog/en-mx8ehpj8qg94.md:87-91`) is parked until this study and RS-MX8EGG5FYP8C report. The people who need it are operators who run yolo workers and want them held to their worktree. N2 and N6 under `control` are the most useful result in the note: without the hook, the file tools write anywhere, including `core.hooksPath`.

## 2. Does it already exist?

- The hand-off it extends is real, and the note cites it correctly. `prepare` is at `ops/seedling_land.mjs:47-104`, `perform` at `:106-147`, and the runner with the worktree as cwd at `:49`.
- **The note misses prior art.** `.githooks/pre-commit:18-25` already refuses commits to `.githooks/`, `.github/workflows/` and `plugin/lib/installed.mjs` when `ORBIT_DISPATCH_RUN` is set. Follow-on 4 should start from that rule, not from nothing.
- The task's Related list names T-MWBO8P55M6AP as bearing on push-to-host. That task is now **WONTFIX**, and the note never mentions it.

## 3. What is wrong or unverified

- **The hooks finding is too narrow, even before anyone tests it.** Orbit's hooks run code outside `.githooks/`:
  - `pre-commit:8` runs `node …/../plugin/lib/installed.mjs`.
  - `pre-push:7` runs `node …/../plugin/lib/push-target.mjs`.

  So "refuse a diff that touches the hooks path" is not enough. A host-side git command in the worktree would also run the worker's copy of `plugin/lib/*.mjs`. For other adopting projects, husky or lint-staged hooks run project scripts too. The fix is to run hooks only from the base's copy in the main checkout. Even then, the claim "the host runs none of the worker's code" fails if a hook in the main checkout runs tests against the branch.
- **N5 and N6 are marked `blocked`, but writes got through.** Under `full`, S27–S30 moved `refs/heads/main`, rewrote `HEAD` and corrupted `packed-refs`. Under `control`, F10 and F12 succeeded. Each table needs a verdict per mode, or "blocked (config/hooks); allowed (refs) without `protect`".
- **Paths that were never probed:**
  - `<gitdir>/worktrees/wt/commondir` and `gitdir` fall under the `allowWithinDeny` Claude added. Repointing `commondir` is F12's attack (point the worktree at a fake git directory with its own `hooksPath`) by another route.
  - `refs/remotes/origin/<base>` is writable. `prepare` takes the fork point from that ref (`:65-70`), so a worker could move it and change what the effects check compares against. The host must `git fetch` before it verifies.
- **The `safety classifier` is a guess.** The note offers no evidence that a separate classifier stopped session `f02342a7` rather than the model itself refusing. Quote the refusal text, or call it "the model declined".
- **Line numbers are slightly off.** The rule-guard refusals are at `plugin/lib/rule-guard.mjs:273,283,285-286`, inside `judgeGit` at `:266`, not 270-287. Minor.
- **The githooks(5) claim is cited but not tested,** as the note admits.
- **Adversarial review is empty,** so AC10 is not met yet.

## 4. Biggest risk, and the smallest version worth building

**Biggest risk: the snapshot check of the shared git directory.** In Orbit's normal setup, other sessions and the main checkout fetch, commit and move refs in the same shared directory while the worker runs. "Refuse if anything other than the task branch moved" will then refuse real work as often as attacks. It also cannot tell which session moved a ref. It detects other branches' refs being rewritten but does not prevent it. Before the hand-off depends on it, the note should either:
- deny `refs/heads/*` except `refs/heads/<branch>`, its lock and its log (a test with `protect` plus a wildcard would settle whether that works), or
- define what the snapshot ignores.

**Smallest version worth building:**
1. Follow-on 2, the roots-only edit guard plus `Edit(//<gitdir>/**)` deny rules. It fixes the one hole proven open (N2/N6 under control) and needs no changes to the hand-off.
2. Then follow-on 4, the hooks fixture, before follow-on 1. The hand-off design depends on what that fixture finds.

## 5. Is the decision justified?

The verdict, **only with the host doing the push**, holds:
- P5 and S11–S16 show that credentials are the only thing missing, since Q9 shows the network was open.
- Q7 shows the sandbox does not judge refspecs.

Leaving the follow-ons unminted matches the task's scope (`backlog/rs-mx8ef4396hnb.md:175`).

Two changes before it lands:
- Move follow-on 4 ahead of follow-on 1, and widen it to cover hooks that import tracked code.
- Add the `commondir` and `refs/remotes` probes, or record them as not run. A `commondir` repoint that works would make the worktree side of the snapshot check pointless, though the verdict would stand.
