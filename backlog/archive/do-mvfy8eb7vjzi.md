---
id: DO-MVFY8EB7VJZI
title: Tell every agent not to cd into or git -C another worktree, and that dispatch is the operator's
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every brief an Orbit agent starts from says not to cd into, or run git -C against, another task's worktree, why (the hold scan blocks that task's dispatch) and how to look instead (read files by absolute path, or git log/git show <branch>:<path> from its own worktree): yolo rule 7 (plugin/lib/autonomy.mjs), the default dispatched task brief (ops/task_brief.mjs, in every worktree case), the BATCH unit brief (chain/briefs/AGENT.md) and AGENTS.md's rules for agents. AGENTS.md and docs/OPS-MENU.md say dispatch is interactive and the operator's. Tests pin each sentence."
    check:
      command: node --test tests/autonomy.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-briefs-tooling-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 658, cycle_minutes: 18, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while handing the validation-speed effort to a fresh planning agent (2026-10-20). Two pitfalls cost real time
and are written nowhere an agent reads:

- **A read-only look blocks dispatch.** Orbit's hold scan (`claudeTouches`, ops/agent_holds.mjs) reads any `cd` or
  `git -C` path in a live session's transcript as working in that worktree. A managing session's one
  `git -C <EN-MVEUZHA0NGL4 worktree> status` blocked that task's dispatch twice (BF-MVEX7TIP7717). #437 stopped
  counting refused calls and an idle session's by-path holds, but a working session's look still holds. Yolo rule 7
  said "never touch another session's worktree", which reads as "do not edit".
- **Dispatch has no scripted path.** `task` (`_task_pick`, ops/agents.zsh) picks through fzf and syncs the main
  checkout, so a managing session cannot dispatch and should hand the operator a ranked list.

## Change

- Yolo rule 7: never edit in, cd into or run git -C against another session's worktree, the reason, and how to look.
- ops/task_brief.mjs: the same sentence appended to "Where to work" in every worktree case.
- chain/briefs/AGENT.md step 2: the same for a unit and another unit's or task's worktree.
- AGENTS.md "Rules for agents": both rules. docs/OPS-MENU.md "No double dispatch": both, beside the hold rule.
- Pins in tests/autonomy.test.mjs and tests/ops-tooling.test.mjs.

The underlying trap, that a read-only `git -C` counts as a hold at all, is BF-MVFY8EG09GCY.

Agent decision (2026-10-20, yolo): write the rule into the yolo rules, the dispatched task brief, the BATCH unit brief and AGENTS.md, and mint the hold-scan fix as a separate task. Why: those are the texts every agent on any adopted project starts from, while AGENTS.md alone reaches only sessions working on Orbit, and a documentation fix should not wait on the behaviour fix. Alternatives: AGENTS.md only (rejected: dispatched agents on other projects never read it); fix the hold scan instead of documenting (rejected: it does not cover edits or working sessions, and the warning is needed until it lands).

## Tests that prove it

- tests/autonomy.test.mjs pins rule 7's sentence; tests/ops-tooling.test.mjs pins the brief's sentence in the Claude
  and Codex cases, the unit brief's and AGENTS.md's.
