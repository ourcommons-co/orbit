---
id: T-MUV6RLPVTLJG
title: Give every backlog dispatch the same task brief
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: Selecting a task through task, Ops BACKLOG or the Codex wt picker uses the same taskBrief contract,
      including a project override, acceptance criteria and close_with. Extend tests/ops-codex.test.mjs and
      tests/ops-tooling.test.mjs to capture the exact launch or pretyped command and verify that its decoded
      brief agrees for equivalent dispatch context.
    check:
      command: node --test tests/ops-codex.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    text: Both Codex entry points carry the existing-worktree/branch continuation instructions and fresh-work
      instructions correctly. Titles and briefs with spaces, quotes and newlines remain a single prompt
      argument. The current-shell path still waits for the operator to submit the pretyped command.
    check:
      command: node --test tests/ops-codex.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    text: Cancellation, stale-main refusal and live-agent routing launch no new session on every entry point.
      Selecting an ordinary existing worktree still pretypes the bare agent command. Update the picker
      preview, Agent Deck comments and docs/OPS-MENU.md to describe the common task behavior.
    check:
      command: node --test tests/ops-backlog.test.mjs tests/ops-codex.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: consolidation
Surfaces: ops/agents.zsh (_task_pick, _wt_pick, _task_brief), ops/backlog.zsh, ops/task_brief.mjs, ops/agent-deck.applescript, docs/OPS-MENU.md; task, Ops BACKLOG and Agent Deck’s Codex task picker.

Ops BACKLOG → Codex renders _task_brief and launches codex with it. Agent Deck's Codex tab starts wt; its “new worktree from a backlog task” row calls _task_pick codex, which changes directory and pretypes only codex before returning. That path never renders the dispatch brief, so choosing the same task can lose its objective, acceptance criteria, continuation instructions and close_with command depending on the entry point.

Consolidate task selection into one prepared dispatch context and brief. Keep the useful distinction between launching in the current shell and opening a new tab, but send the selected task's brief through both. Simply opening an existing worktree remains a bare-agent convenience and must not infer an unrelated task assignment.

Related: T-MUV5TF88XFS5 adds template material to task_brief.mjs; reuse its output unchanged rather than copying it. T-MUV5SC56O328 owns id and branch formatting. Neither must land first. T-MUV6AP7JOOFN reviews duplicated helpers; this task deliberately changes the missing-brief behavior and its operator contract.
