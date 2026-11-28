---
id: BF-MWEN52YWDK7D
title: "In yolo, let a session remove a worktree it unlocked itself"
type: BF
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "In a yolo repository the rule guard, run as Claude Code runs it on stdin JSON, allows (exit 0, empty stderr) a plain `git worktree remove <path>` on an unlocked worktree when the same session id was that worktree's last lock owner and unlocked it itself in an earlier guarded call; it still refuses, with today's 'a worktree no session owns' message and exit 2, when another session was the last owner, when no owner was ever recorded, and when the record is unreadable (not JSON, a wrong shape, a folder in its place). Outside yolo nothing changes and no record is written. tests/rule-guard.test.mjs proves the allowed case and the three refusals in the test 'yolo: a session may remove a worktree it unlocked itself'. It fails on the code before the fix."
    check:
      command: "grep -q 'yolo: a session may remove a worktree it unlocked itself' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: hook-test
    text: "The last-owner record opens nothing else. With S1's record on an unlocked worktree in yolo, the guard still refuses S1 with today's messages and exit 2 for `git worktree move`, `git worktree remove --force` and `-f`, a remove of a path inside the worktree rather than its root, an Edit in it and a commit in it. A record is written only when the lock named the caller's own session id: not for an unlock of a lock that is the caller's only by succession, and not when the same Bash call is refused for another reason. Any later lock forgets it: after S2's claim (worktree-claim.mjs) or an agent's `git worktree lock`, and that lock's removal outside the guard, S1's remove is refused as one no session owns; while S2's lock stands it is refused as another session's worktree. The test 'yolo: the last-owner record opens only a plain remove' in tests/rule-guard.test.mjs holds these, and the existing yolo refusal tests in that file pass unchanged."
    check:
      command: "grep -q 'yolo: the last-owner record opens only a plain remove' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs tests/worktree-claim.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    text: "The guard table of docs/superpowers/specs/2026-10-06-yolo-mode-design.md says, in its yolo row on unlock, remove and prune of an unlocked worktree, that a plain remove by the session that unlocked it itself is allowed, and changelog.d/bf-mwen52ywdk7d.md has one bullet saying what the next `orbit update` changes."
    check:
      command: "grep -q 'unlocked it itself' docs/superpowers/specs/2026-10-06-yolo-mode-design.md && test -f changelog.d/bf-mwen52ywdk7d.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: plugin/hooks/rule-bypass-guard.mjs }
    - { kind: path, ref: plugin/hooks/worktree-claim.mjs }
    - { kind: path, ref: tests/rule-guard.test.mjs }
    - { kind: path, ref: tests/helpers/yolo.mjs }
    - { kind: doc, ref: docs/superpowers/specs/2026-10-06-yolo-mode-design.md }
  outputs:
    - { kind: interface, ref: "the rule guard in yolo: a plain git worktree remove of an unlocked worktree root by its recorded last owner is allowed", ac: [AC1] }
    - { kind: interface, ref: "the last-owner record in the worktree's git admin dir: written by the hook after an allowed own unlock, forgotten by any later lock", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/superpowers/specs/2026-10-06-yolo-mode-design.md, the guard table; changelog.d/bf-mwen52ywdk7d.md", ac: [AC3] }
  effects:
    writes: ["plugin/lib/rule-guard.mjs", "plugin/lib/worktree-owner.mjs", "plugin/hooks/rule-bypass-guard.mjs", "tests/rule-guard.test.mjs", "docs/superpowers/specs/2026-10-06-yolo-mode-design.md", "changelog.d/bf-mwen52ywdk7d.md", "backlog/bf-mwen52ywdk7d.md"]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a20856-0c46-7dc3-9c45-af35b820feda, usage: { input: 64169, cache_read: 792704, output: 7875 }, context_pct: 31.2 }
---

In yolo the rule guard refuses `git worktree remove` and `move` on an unlocked worktree
(the `worktree` branch of `judgeGit` in plugin/lib/rule-guard.mjs): "a worktree no session owns". Git refuses to remove a
locked worktree without forcing, so a session that owns a worktree must unlock before removing. The BATCH brief does both
in one shell function (chain/briefs/AGENT.md `cleanup`), which the guard judges while the lock is still the
session's. A session that unlocks in one tool call and removes in the next is refused on the second, and has made
its own worktree ownerless: reported from an adopting project, where the operator then had to remove it by hand.

## Fix

When the guard allows a session's own `git worktree unlock`, record that session as the last owner in the
worktree's git admin dir. Allow a later `remove` of an unlocked worktree in yolo when the caller is that recorded
owner. Everything else about an unlocked worktree in yolo is unchanged.

The rule, where that leaves a choice:

- **What is recorded.** Only in yolo, only for `git worktree unlock <path>` whose path is a linked worktree's root and
  whose lock is `orbit:session=<the caller's session id>`, with or without a pid. A lock that is the caller's by
  succession alone names another session, which was the last owner: no record.
- **Where.** One small JSON file (the session id and the worktree path) in the folder `git rev-parse --absolute-git-dir`
  prints for that worktree, so git removes it with the worktree and a new worktree at the same path starts without one.
- **When.** `judge` writes nothing. It notes the unlock on its context, and plugin/hooks/rule-bypass-guard.mjs writes the
  record after the whole call is allowed. A write that fails leaves the unlock allowed and no record.
- **Forgotten by any later lock.** `lockTo` in plugin/lib/worktree-owner.mjs, which makes every Orbit session lock,
  deletes the record before it locks, and refuses to lock when it cannot. An allowed agent `git worktree lock` of that
  worktree deletes it the same way the hook writes one.
- **What it allows.** `git worktree remove <path>` with no option, on the worktree's root, while `git worktree list`
  shows it with no lock at all and the record names the caller's session id and that path. With `--force` or `-f`, or
  anything else after `remove`, it is refused as today, so git's own refusal of a worktree with changes still stands.
- A record that cannot be read, or that reads as anything else, is no record.

Agent decision (2026-11-23, yolo): allow only a plain remove, never --force. Why: the criterion names the plain command, and git then still refuses a dirty worktree. Alternatives: allow --force too, as on a worktree the session still holds (rejected: wider than the criterion); allow move (rejected: the criterion keeps it refused).
Agent decision (2026-11-23, yolo): any later lock forgets the record. Why: without it a session could remove a worktree another session owned after it, if that lock was dropped outside the guard. Alternatives: trust the last recorded unlock (rejected: the last recorded is not the last owner); expire the record after some minutes (rejected: neither proves nor refutes ownership).
Agent decision (2026-11-23, yolo): the hook writes the record, not judge. Why: a call refused for another reason must leave none, and judge is also called in process. Alternatives: write inside judgeGit (rejected: writes before the rest of the call is judged); write in a PostToolUse hook (rejected: the lock is gone by then, so ownership can no longer be read).

## Edge cases

- The record names a session that has ended and a different session asks: refused, as today.
- The worktree is re-locked by another session after the unlock: judged as another session's, refused.
- `git worktree unlock` run by the operator with `!`: no record is written (the guard sees only agent tool
  calls), so an agent's later remove is refused as today.
- `orbit wt drop` (a later task) is the preferred route once it exists; this fix keeps the plain git route from
  stranding a worktree.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

Agent decision (2026-11-23, yolo): a lock anywhere in an allowed compound call suppresses its pending unlock record. Why: the pre-tool hook cannot know which shell branches will execute, so invalidation takes precedence. Alternatives: replay textual command order (rejected: shell control flow can skip a later unlock); preserve the record until a post-tool hook (rejected: leaves stale ownership available before invalidation).
