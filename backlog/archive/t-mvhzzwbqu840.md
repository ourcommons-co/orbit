---
id: T-MVHZZWBQU840
title: worktree-claim does not lock the worktree AGENT.md's one-shell start creates
type: BF
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "A Bash PostToolUse whose command is chain/briefs/AGENT.md's one-shell start (`git worktree add \"$WORKTREE\" -b \"$BRANCH\" ...`, with the values only in the environment) locks the one new unlocked worktree it created to the calling session, so the rule-bypass guard admits an edit there without EnterWorktree; and a worktree another session created during the same call, which the command did not create, stays unclaimed. A named case in tests/worktree-claim.test.mjs runs the hook on stdin JSON for each, asserting exit 0 and the lock reason (or its absence); the claimed case fails before the fix."
    check:
      command: node --test tests/worktree-claim.test.mjs tests/hooks.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, the static-safety checks on the hook's file included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-affected-loop-2-0-1, unit: 5, model: gpt-6.1-sol, harness: codex, pr: 562, cycle_minutes: 27, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 2 of run 2026-10-21-2-affected-loop-0-1 (T-MVHB6MHIH3OW, PR #530), recorded in its unit-end and the
run's cursor: "chain/briefs/AGENT.md's one-shell start runs `git worktree add \"$WORKTREE\" -b \"$BRANCH\"`, whose
command text names neither the literal path nor the branch, so plugin/hooks/worktree-claim.mjs does not lock the
new worktree and in yolo the rule-bypass guard refuses every edit in it until the agent enters it with
EnterWorktree (path)."

Verified at the program boundary on 75407c1: chain/briefs/AGENT.md:150 runs that command with `WORKTREE` and
`BRANCH` set outside the script text, and plugin/hooks/worktree-claim.mjs:53-55 claims a fresh Bash-created
worktree only when `cmd.includes(t.path)` or `cmd.includes(t.branch)`. Every unit agent currently works around it
with EnterWorktree (the handover tells it to).

The text match exists so a session never claims a worktree another session created at the same moment; keep that
property. Candidate fixes: have the one-shell start name its literal path and branch (the brief's handover knows
them), or have the hook tie the fresh worktree to the command another way (for example the cwd or the
`git worktree add` argument resolved against the snapshot). Pick the smaller change that keeps the concurrent case
unclaimed, and record the choice and the rejected one in the task.

## Tests that prove it

- In tests/worktree-claim.test.mjs, the reported input as a named case: PreToolUse snapshot, a fresh unlocked
  worktree, a PostToolUse Bash command with only `"$WORKTREE"` and `"$BRANCH"`, asserting the lock is taken.
- The failure mode: a second fresh worktree that the command did not create stays unlocked.

Agent decision (2026-10-22, yolo): Print an `orbit-worktree-created:` path receipt immediately after the one-shell start's successful `git worktree add`, and let the hook match that command's stdout receipt against fresh unlocked worktrees. Why: the hook cannot see shell-local variable values, and the receipt identifies only the successful creation without evaluating shell text. Alternatives: repeat literal paths and branches in the start command (rejected: leaves environment-only commands unsupported and duplicates plan values); infer creation from Git's preparation message (rejected: it precedes success and depends on Git's display text and locale).

Reproduced before the fix: both named one-shell stdin-JSON cases exited 0 but left the created worktree's lock null; the no-receipt concurrent case passed. The tests execute the variable-only Bash command with WORKTREE and BRANCH supplied only in its environment. The edit hook refuses the unlocked worktree before PostToolUse and admits it after the claim, without EnterWorktree.
