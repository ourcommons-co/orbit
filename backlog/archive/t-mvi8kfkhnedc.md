---
id: T-MVI8KFKHNEDC
title: worktree-claim claims a worktree its Bash call created even when the call fails
type: BF
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on: [T-MVHZZWBQU840]
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-throughput-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "A Bash call whose command creates a worktree (`git worktree add <path> -b <branch> && <a later step that fails>`) and then fails is delivered to plugin/hooks/worktree-claim.mjs as Claude Code's `PostToolUseFailure` event; the hook locks the one new unlocked worktree the command created to the calling session, exactly as it does on `PostToolUse`, and removes the session's snapshot. A named case in tests/worktree-claim.test.mjs runs the hook as a child process on stdin JSON (PreToolUse, then PostToolUseFailure), asserting exit 0 and the session lock; it fails before the fix."
    check:
      command: node --test tests/worktree-claim.test.mjs tests/hooks.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: hook-test
    text: "The failure path claims nothing the command did not create: on `PostToolUseFailure`, a worktree that existed before the call, one another session created during it, and one the command text does not name all stay unclaimed, and a malformed or session-less input still exits 0. plugin/hooks/hooks.json registers worktree-claim.mjs under `PostToolUseFailure` with the same `Bash|EnterWorktree` matcher and timeout as `PostToolUse`, and a test reads hooks.json to assert it."
    check:
      command: node --test tests/worktree-claim.test.mjs tests/hooks.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, the static-safety checks on the hook's file included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-1-1, unit: 8, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 634, cycle_minutes: 21, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

plugin/hooks/worktree-claim.mjs claims the worktree a Bash call creates only in its `PostToolUse` branch
(worktree-claim.mjs:47), and plugin/hooks/hooks.json registers it for `SessionStart`, `PreToolUse` and
`PostToolUse` only. Claude Code sends a failed tool call to `PostToolUseFailure` instead, so when chain/briefs/AGENT.md's
one-shell start runs `git worktree add` and a later step of the same command fails, the new worktree exists but is
never locked to the session; the PreToolUse snapshot is also left behind. The rule-bypass guard then refuses git and
edits in the unit's own worktree, and the agent has no sanctioned way to claim it.

Found by unit 3 of run 2026-10-21-3-throughput-0-1 (DO-MVI04PKUHINR, PR #546), recorded in its unit-end `found`
list (not minted there: authorisation.mint none); minted at the program 2026-10-21-3 boundary under mint slot 2.
The finder asked whether T-MVHZZWBQU840 covers it: that task makes the hook recognise the one-shell start's command
text (values only in the environment) on a successful call, and its criteria say nothing about a failed call, so
this is separate work. It depends on T-MVHZZWBQU840 because both change the same hook's PostToolUse selection; this
task reuses whatever selection that one lands, on the failure event too.

Confirm the failure event's name and payload in Claude Code's hooks documentation before wiring it, and record the
reference in the pull request.

Agent decision (2026-10-24, yolo): Share the success/failure completion path, consume exact Orbit creation receipts from the documented failure `error` string, and reserve unnamed/explicit EnterWorktree entry claims for successful calls. Why: this reuses the existing fresh-worktree attribution and cleanup without claiming a concurrent tree after failed entry. Alternatives: duplicate the failure claim implementation (rejected: two safety paths would drift); claim the sole fresh tree on failure (rejected: it could belong to a concurrent creator).

Confirmed the event and payload against https://code.claude.com/docs/en/hooks#posttoolusefailure (via Context7 and the official reference). Failed Bash output arrives in top-level `error`, not successful `tool_response.stdout`; only exact Orbit receipt lines are consumed, not Git's display text. Missing or truncated receipts cannot identify an environment-only path and safely leave it unclaimed.

Before the fix, the six named PostToolUseFailure cases failed: registration was absent, the three real Bash creation-then-failure cases left locks null, and both completion cases retained snapshots. Read-only review found the failed EnterWorktree unnamed-tree fallback could claim a concurrent worktree; the strengthened stdin-JSON regression reproduced that lock, and the successful-event restriction passes it. The hook template's allowed/changed paths assert exit 0 with empty stdout/stderr, session locks and snapshot removal. AC3 stays locally unmarked; closure is conditional on final-head ci-ok evidence in the PR body.
