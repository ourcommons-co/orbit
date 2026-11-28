---
id: T-MVZTP613F46M
title: Release the worktree session lock when its Claude session ends
type: BF
kind: hook
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - BF-MWAO0WXAS31V
  - BF-MWEN52YWDK7D
  - BF-MW22ND8Y5YV2
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md", session: 34e87158-bc49-442e-ac9a-0cca7c7de2d5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "A SessionEnd hook (plugin/hooks/worktree-release.mjs, registered in plugin/hooks/hooks.json, committed executable) run as Claude Code runs it, with SessionEnd JSON on stdin, releases the `git worktree lock` on the linked worktree the JSON's cwd is in when its reason is `orbit:session=<this session id>@<pid>` and that pid is this Claude process or has ended, exits 0 and prints a receipt naming the path. It leaves the lock and exits 0 for: another session's id; this id under another live pid; a launch lock (`orbit:launch=<ms>`), a brainstorm lock (`orbit:brainstorm=<slug>`), a Morse transfer lock (`orbit:transfer=<ticket>`), a Codex or Mirror reservation and a lock not starting `orbit:`; a reason of clear or resume; a subagent's event (agent_id); the main checkout; and a repository without an Orbit config. Malformed or empty stdin exits 0 without touching any lock. The cases 'SessionEnd releases the lock of the worktree the session ends in' and 'SessionEnd leaves every other lock in place' in tests/worktree-release.test.mjs, and 'worktree-release is registered on SessionEnd' in tests/hooks.test.mjs."
    check:
      command: "grep -q 'SessionEnd releases the lock of the worktree the session ends in' tests/worktree-release.test.mjs && grep -q 'SessionEnd leaves every other lock in place' tests/worktree-release.test.mjs && grep -q 'worktree-release is registered on SessionEnd' tests/hooks.test.mjs && node --test tests/worktree-release.test.mjs tests/hooks.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: hook-test
    text: "After the hook has released the lock, Claude's own row removal can take the worktree: the case 'a released worktree can be removed, a held one is refused' in tests/worktree-release.test.mjs runs `git worktree remove` on the released fixture worktree and it succeeds, where before the hook ran it is refused naming the lock. worktree-owner.mjs's `standing` still returns own for a dead-pid session lock, so Orbit's reservation model is unchanged; the case 'a dead-pid session lock still reads own beside the release hook' in tests/worktree-owner.test.mjs asserts it."
    check:
      command: "grep -q 'a released worktree can be removed, a held one is refused' tests/worktree-release.test.mjs && grep -q 'a dead-pid session lock still reads own beside the release hook' tests/worktree-owner.test.mjs && node --test tests/worktree-release.test.mjs tests/worktree-owner.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: The final PR head has a passing required ci-ok run (static-safety on the new hook included), recorded with run id and head SHA in the PR body.
    check:
      command: npm test
      expected_exit: 0
  - id: AC4
    done: true
    covers: hook-test
    text: "Resume finds the ended session's conversation after the release as it did before: the hook keeps the released reason in the worktree's own git folder (`orbit-last-session`), `worktreeContext` (ops/stranded_resume.mjs) reads it when the worktree is unlocked, and a lock on the worktree always wins over it. The case 'resume lookup: a lock released at session end still resumes its conversation' in tests/ops-backlog.test.mjs runs the hook on the resume fixture and gets the same { source: 'conversation', engine: 'claude', session } as before it, the handoff when the transcript is gone, and another session's lock's conversation when one has claimed the worktree since."
    check:
      command: "grep -q 'resume lookup: a lock released at session end still resumes its conversation' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC5
    done: true
    text: "docs/OPS-MENU.md's sentence on Orbit's worktree locks (under 'wt clean ends only finished sessions') says the plugin's SessionEnd hook releases a session's own lock and that a crashed session's stays until wt clean. plugin/hooks/worktree-release.mjs has its row in tests/fixtures/review-coverage.json and docs/REVIEW.md. changelog.d/t-mvztp613f46m.md has one bullet: after the next `orbit update` a Claude session releases its worktree's lock when it ends, so Agent View can delete its row; there is no opt-out short of disabling the plugin."
    check:
      command: "grep -q 'SessionEnd' docs/OPS-MENU.md && grep -q 'plugin/hooks/worktree-release.mjs' docs/REVIEW.md && grep -q 'plugin/hooks/worktree-release.mjs' tests/fixtures/review-coverage.json && test -f changelog.d/t-mvztp613f46m.md"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/hooks/worktree-claim.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: plugin/hooks/hooks.json }
    - { kind: path, ref: plugin/hooks/morse.mjs }
    - { kind: path, ref: ops/stranded_resume.mjs }
    - { kind: path, ref: tests/worktree-claim.test.mjs }
  outputs:
    - { kind: interface, ref: "plugin/hooks/worktree-release.mjs on SessionEnd: releases the ending session's own lock on the worktree it ends in, and no other", ac: [AC1, AC2] }
    - { kind: interface, ref: "worktreeContext: an unlocked worktree's last released session is its resume conversation", ac: [AC4] }
    - { kind: doc, ref: "docs/OPS-MENU.md, Orbit's worktree locks; docs/REVIEW.md; changelog.d/t-mvztp613f46m.md", ac: [AC5] }
  effects:
    writes: ["plugin/hooks/worktree-release.mjs", "plugin/hooks/hooks.json", "plugin/lib/worktree-owner.mjs", "ops/stranded_resume.mjs", "tests/worktree-release.test.mjs", "tests/worktree-owner.test.mjs", "tests/hooks.test.mjs", "tests/ops-backlog.test.mjs", "tests/fixtures/review-coverage.json", "tests/fixtures/review-coverage-extra/worktree-release.json", "docs/OPS-MENU.md", "docs/REVIEW.md", "changelog.d/t-mvztp613f46m.md", "backlog/t-mvztp613f46m.md"]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a2090d-1610-74c2-a628-f49f6911d73d, usage: { input: 100029, cache_read: 1384960, output: 11391 }, context_pct: 41.8 }
---

## What is wrong

Agent View rows that cannot be removed "due to locks" (operator, 2026-11-03). Orbit's claim hook
(`plugin/hooks/worktree-claim.mjs`, `claim` and `lockTo` in `plugin/lib/worktree-owner.mjs`) locks each Claude
task worktree with `git worktree lock` reason `orbit:session=<sid>@<pid>` at SessionStart, on EnterWorktree and
on worktree creation. Nothing releases it when the session ends: `plugin/hooks/hooks.json` registers SessionEnd for
Morse's hook only (read 2026-11-23), which retires an enrolled session and touches no worktree lock. Only `wt clean`
(`_wt_unlock_orbit` in `ops/agents.zsh`) or a failed-launch `_wt_untake` (launch locks only) removes it.

Claude Code refuses to delete a session whose worktree is locked: "Neither agent view nor `claude rm` removes a
worktree that another running session is using or has locked, and deleting again doesn't change that. Claude Code
keeps the worktree and the session ... in agent view, the session's row shows `not deleted`"; its sweep "never
releases a lock you set yourself with `git worktree lock`"
(https://code.claude.com/docs/en/agent-view, https://code.claude.com/docs/en/worktrees.md). Orbit's docs already
say a manual `git worktree remove` needs `git worktree unlock` first (docs/OPS-MENU.md). So after the
dispatched session has ended, the operator presses Ctrl+X in Agent View and gets `not deleted`.

For Orbit's own model the dead lock is already harmless: `standing` (`plugin/lib/worktree-owner.mjs`)
treats a session lock whose pid is no longer alive as claimable ("own"). One Orbit reader does use an ended session's
lock: `worktreeContext` in `ops/stranded_resume.mjs` takes the conversation to resume from the id in the lock reason
("Its exact locked id is authoritative"; 'resume lookup: exact Claude lock, ...' in tests/ops-backlog.test.mjs). So the
release must keep that id where resume can read it (AC4). With that, releasing the lock at session end changes nothing
for Orbit and unblocks Claude's delete.

## Root-cause hypothesis

The lock's lifecycle is open-ended by omission: the claim hook writes it and no hook event unwrites it. Confirming
evidence: on a fixture worktree, running the claim hook's SessionStart input then ending the session leaves
`git worktree list --porcelain` showing `locked orbit:session=...`; with a SessionEnd hook the line is gone. Refuting
evidence would be a consumer that reads the lock after the session has ended (search `SESSION_PREFIX`,
`orbit:session=` in ops/, plugin/, chain/ before changing anything; the known readers are `owner`/`standing`,
`agent_holds.mjs`, `_wt_clean`, `_wt_take`, `_wt_owner`). Checked on this tree (2026-11-23): `worktreeContext` is such a
consumer, handled by AC4. Morse's wake refuses only another session's lock, its transfer needs an enrolled session that
is still active, and clean-up treats a lock that has gone as its session having ended (docs/OPS-MENU.md, "The last
look").

## How

Follow templates/kinds/hook.md. Add `plugin/hooks/worktree-release.mjs` on the SessionEnd event: read the hook JSON
(session_id, cwd), find the worktree cwd is in (listTrees/treeAt/owner in worktree-owner.mjs), and unlock it
(`compareAndUnlock`, inside the transition lock) only when `owner(tree)` is `{kind: "session", id: <this sid>}` and its
pid is `claudePid()` or no longer alive: a late SessionEnd of a process a resume has replaced must not drop the new
process's lock. Write the reason to `orbit-last-session` in the worktree's git folder first, so a crash between the two
steps loses nothing. Skip the reasons clear and resume: the same Claude process goes on, and the next SessionStart takes
the lock over. Import the modules that run git only after the cheap exits, as worktree-claim.mjs does. Register it
beside Morse's SessionEnd entry with `timeout: 10` (more than the transition lock's five-second wait), and add its
sentence to hooks.json's description.
Never touch launch, brainstorm or foreign locks (PHF95FE7B19230DC6DDB40). Exit 0 always: a release hook must never
block a session's exit. A session that crashes without SessionEnd keeps its lock until `wt clean`; that is
acceptable, since `standing` already treats a dead pid as claimable. A `--sweep` mode `_wt_probe` can call
to release `orbit:session=` locks whose pid is dead is out of scope: record it as found work.

Docs: docs/OPS-MENU.md (the sentence on Orbit's worktree locks); docs/AGENT-REFERENCE.md does not list each hook, so it
stays. The changelog fragment is AC5's; CHANGELOG.md itself is not edited. A new runtime file needs its row in
tests/fixtures/review-coverage.json and docs/REVIEW.md, and the new test file its map
tests/fixtures/review-coverage-extra/worktree-release.json, naming every module it imports
(tests/review-inventory.test.mjs checks all three).

Agent decision (2026-11-23, yolo): keep the released session's reason in the worktree's git folder for resume to read. Why: the body said resume does not read the lock, which is wrong on this tree, and without it every ended session's resume falls back to the handoff. Alternatives: guess the newest transcript in the worktree's project folder (rejected: the resume code refuses to guess); drop conversation resume for ended sessions (rejected: changes Orbit, which the task says it must not).
Agent decision (2026-11-23, yolo): release only the worktree the session ends in. Why: SessionStart claims exactly that one, so a resumed session gets it back; locks on other worktrees it made stay its own by id. Alternatives: release every lock naming the session (rejected: in yolo a resumed session would be refused in its own worktrees); release the launch folder's (rejected: the event carries only cwd).
Agent decision (2026-11-23, yolo): skip SessionEnd's clear and resume reasons. Why: the Claude process is still there and re-claims at once, so a release only opens a gap another launch could take. Alternatives: release and reclaim (rejected: that gap); skip clear only (rejected: resume is the same case).

## Design map and project map

Routed domains: architecture-and-boundaries, interfaces-and-apis, process-and-delivery. Read in the seedling:

- PHF95FE7B19230DC6DDB40-S1-UNTAKE_ONLY_REMOVES_LAUNCH_LOCKS (convention): "The helper cannot clear a session lock
  even when that session is dead; such locks need another cleanup path." This hook is that path, scoped to the
  session's own lock.
- PH10A506ADA9AC563F14E6-S1-SAME_SESSION_RELOCK_AND_LIVE_PID_REFUSAL and PHD35F533AB4C774DE596E-S1-REFUSE_FOREIGN_WORKTREE_HOLDERS:
  only the lock's own session may release it; foreign or unidentifiable holders are refused.
- PH291CB9B6B21212FC4D85-S1-WORKTREE_CLAIM_BLOCKS_EDITS and PH32C17AD74DE4DF695502-S1-WORKTREE_START_ESCAPES_CLAIM_HOOK:
  earlier claim-hook incidents; keep the claim side untouched.
- BRAS-S022-HARNESS_OWNS_CONTROL_PLANE: ownership state is the harness's; it must have a complete lifecycle.
- AAEG-03-PROMPTING_CEILING_STRUCTURAL_ENFORCEMENT: enforce structurally (a hook), not by telling agents to unlock.

## Tests that prove it

- tests/worktree-release.test.mjs: run the hook as a child process with SessionEnd JSON on stdin over a scratch
  repository with a temporary HOME: own lock released with receipt; other session's lock kept; launch, brainstorm and
  foreign locks kept; malformed stdin exits 0; `git worktree remove` succeeds after release and is refused before.
- tests/worktree-owner.test.mjs: a 'dead-pid' case pinning `standing` unchanged.
- tests/hooks.test.mjs: hooks.json registers the SessionEnd hook, as its worktree-claim case does; its 'every script
  hooks.json runs is committed executable' case reads the mode git tracks (git update-index --chmod=+x).
- tests/ops-backlog.test.mjs: the resume case of AC4, on `resumeFixture`, whose lock names a pid: use one that has ended.

## Related

Seedling: ~/orbit-dev-ideas/2026-11-03-dispatching-to-claude-background-rather-than-jus.md. Archived:
BF-MV5XYPV4LOSM (owner lock shut a continued session out; `orbit wt claim`), T-MVHZZWBQU840, T-MVI8KFKHNEDC
(claim-hook lock correctness), T-MVT4XIEFPC1F. Companions: T-MVZTP5WF8AWN (rm on clean), T-MVZTP65OSH7B,
T-MVZTP6AGE4NH, T-MVZTP6F5SCN1.

## Implementation outcome

The SessionEnd hook saves the exact reason to orbit-last-session inside compareAndUnlock's
transition, then releases only the ending worktree's matching session and process lock.
Resume consults that record only when no lock exists. Claim and standing retain their behavior.
The record is conversation evidence only; orbit-last-owner.json remains separate removal authority.

Agent decision (2026-11-24, yolo): add an optional rememberSession flag to compareAndUnlock so the record write follows the successful comparison inside its existing transition. Why: release and its resume evidence must refer to the same lock. Alternatives: write the record before calling compareAndUnlock (rejected: a replacement can leave stale evidence); acquire a separate outer transition (rejected: nested acquisition can wait on itself).

## Found work

BF-MWTFMEIHMRWH — Release dead Claude session locks during the worktree probe. A crash
without SessionEnd remains outside this hook's scope and needs a distinct verified-dead sweep.

Lesson: none.
