---
id: T-MUV6RLY7JL8N
title: Browse Ops activity by project and action
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: New action records include resolved project name/main checkout and a unique action id, propagated to
      their output and completion so interleaved records can be grouped. OPS_ACTIVITY_LOG remains honored, and
      old entries remain readable with unknown project. Add fixtures to tests/ops-ui.test.mjs with two
      projects, repeated labels and interleaved output.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    text: A documented key in Ops opens a shared-style activity viewer initially filtered to the current project;
      it can include all projects and inspect a selected action’s retained output, exit, outcome and elapsed
      time. Failed, cancelled, running/incomplete, old-format and empty logs have clear states. Enter/Esc on
      TERMINAL still exits to the shell.
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    text: Viewing logs writes nothing to project files or logs, runs no action again and keeps preview rendering
      free of git/gh/agent calls. Rotation’s existing size bound remains covered, and a partially retained
      action is labeled rather than presented as complete output. Document scope, retention and the viewer
      keys.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: feature
Surfaces: ops/ops_menu.zsh (_ops_run, _ops_log_path, _ops_terminal), ops/ops_view.sh (log), docs/OPS-MENU.md; TERMINAL’s activity pane and an explicit activity viewer.

_ops_log_path defaults every project to the same ~/.cache/ops/activity.log. Entry boundaries contain time, label, exit, duration and result but no project, checkout or action id. ops_view.sh log shows eight summaries and only the last action's final fifteen output lines; the terminal hint sends the operator to less -R for anything older. With two project Ops tabs, identical PULL or BACKLOG labels cannot be attributed, and revisiting a failure means manually finding its output in the shared file.

Add project identity and an action identity to new records and a read-only viewer reachable from the TERMINAL preview with a dedicated key. Keep Enter/Esc on TERMINAL as the shell escape. Select an action to inspect its complete retained output, default to the current project and offer an explicit all-projects scope. Preserve old log readability as unknown-project records and the existing bounded retention; do not turn the activity log into telemetry.

Related: T-MUV5GNL196VU covers account usage, not action history. T-MUV6AP7JOOFN owns concurrent-write and rotation correctness; this task adds identity, navigation and rendering and must not duplicate that hardening. No prerequisite is required.
