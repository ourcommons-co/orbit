---
id: T-MUV6RLN440EX
title: Resume stranded work from NOT LANDED
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: NOT LANDED and wt stranded show an explicit resume key, with task/branch/worktree/PR context; BACKLOG’s
      stranded rows route that key to the same flow. Enter/back retains its documented behavior, and normal
      task dispatch continues to refuse unlanded tasks. Extend tests/ops-ui.test.mjs and
      tests/ops-backlog.test.mjs.
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    text: Resume reuses a worktree when present, can create one for an existing local or remote-only branch
      through the normal worktree path, and preserves uncommitted work. More than one candidate requires a
      picker; cancellation creates nothing. Fixture tests cover each case and stale/deleted candidates.
    check:
      command: node --test tests/ops-backlog.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    text: Immediately before launch, check live ownership and point to the existing agent instead of duplicating
      it. Both agents receive a continuation brief from the selected work, with landing consent still required
      by repository rules. Fake agent/git/gh traces prove resume never commits, pushes, opens or merges a PR.
      Document the workflow and keep --plain read-only.
    check:
      command: node --test tests/ops-backlog.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: feature
Surfaces: ops/agents.zsh (_wt_stranded), ops/stranded_tasks.mjs, ops/backlog.zsh, ops/backlog_view.mjs, docs/OPS-MENU.md; NOT LANDED, wt stranded and BACKLOG’s stranded rows.

NOT LANDED's only bindings are back/abort, while its preview identifies a task file and branches. BACKLOG's All open lens adds the same stranded task but its dispatch guard refuses it. The operator must copy the branch or path, locate its worktree and launch a session by hand. docs/OPS-MENU.md ends at “Land a stranded task through a PR” without an in-view route to continue it.

Add an explicit resume action that selects the existing work, chooses an agent and opens it with a brief naming the task, branch, worktree and observed PR. For multiple candidate branches ask which one; do not guess. Opening a session is not consent to commit, push or merge. A live holder should be located instead of launching a second agent. BACKLOG should offer the same resume route for a stranded row without weakening the normal dispatch guard.

Related: T-MUV5TS985YMO expands detection to brainstorm edits of existing tasks. This task consumes the detector's records and adds navigation; do not implement that detection expansion here. It works with today's records and must accept those later records without restricting resume to new T- task files. T-MUV5SC56O328 owns id-prefix expansion. T-MUV6AP7JOOFN owns robustness/security defects; no bypass or guard rewrite is proposed. No landing order is required.
