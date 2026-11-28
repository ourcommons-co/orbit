---
id: T-MUV6RLVEZQB6
title: Distinguish completed work from idle and refused actions
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: Add an explicit optional outcome to the result helper, backward compatible with ops_result text, and
      render it consistently in toast and activity summaries. Refused dispatch, stale checkout, cancelled
      picker, launched session and command failure have distinct fixtures; refused/cancelled outcomes never
      get a completed-work checkmark. Extend tests/ops-ui.test.mjs and tests/ops-tooling.test.mjs.
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    text: Tab presentation distinguishes a completed turn with a live idle process, an interrupted turn/Ctrl-C
      exit, normal process exit, waiting and failure. None alone claims task completion. Preserve mint
      not-landed and PR notes, and keep BACKLOG’s agent-state wording consistent. Extend fake
      transcript/session/watcher cases in tests/ops-ui.test.mjs and tests/ops-backlog.test.mjs.
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC3
    text: Cleanup and ownership verdicts remain unchanged for the same raw process/session fixtures. Toast and log
      retain matching elapsed time and result; the existing countdown and key-drain contracts still pass.
      Document the outcome/state legend and the limits of what the watcher knows.
    check:
      command: node --test tests/ops-worktrees.test.mjs tests/ops-tooling-agent-holds.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: consolidation
Surfaces: ops/progress.sh, ops/ops_menu.zsh, ops/ops_view.sh, ops/tab_status.mjs, ops/backlog_view.mjs, docs/OPS-MENU.md; completion toasts, progress results, activity summaries, tab titles and BACKLOG in-flight tags.

The review reproduced sh ops/ops_view.sh toast BACKLOG 0 0 'not dispatched: fixture' as a green check. _task_pick deliberately returns zero for refused or stale picks, so the toast cannot distinguish a successful dispatch from an action that did not happen. Separately finalState(130) and a Codex turn_aborted event become done; an idle agent also becomes a checkmark, although the task or PR may still need work. Mint alone has a special not-landed state. These are different meanings behind the same completion signal.

Define explicit presentation outcomes for action results (completed, cancelled, not performed, failed) and session states (working, waiting, idle, interrupted, exited, failed, plus existing mint landing state). Use neutral wording/glyphs for idle, normal process exit and non-actions; do not claim a task is DONE from a turn or process event. Preserve the raw session state contract consumed by cleanup/holds, or adapt presentation separately, so this UX change does not make cleanup eligibility more permissive. Existing project scripts using ops_result text must remain compatible.

Related: T-MUV5FVRFPVAZ adds session handoffs, not completion semantics. T-MUV5GNL196VU adds budgets. T-MUV6AP7JOOFN may standardize errors but does not define these new UI outcomes; coordinate on shared files without a dependency. Detecting a daemon task after the terminal exits and adding PR tracking to all task tabs are outside this task.
