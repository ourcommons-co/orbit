---
id: NF-MV8S57RUSFLF
title: Dispatch a backlog task to a headless Claude or Codex session from the command line, as Ops does in a terminal
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit dispatch <task-id> --headless --provider claude|codex [--note <file>]` does what Ops' dispatch does without a terminal: pulls the main checkout, renders the task brief (the Claude form told it was launched inside its worktree), creates the worktree on the task's branch, runs npm ci when a lockfile exists, and starts `claude -p` or `codex exec` detached in its own session, logging the brief, the event stream and the final message under the state folder; `orbit dispatch status` lists headless runs as running, exited or silent. Tests drive it with fixture provider binaries in a scratch repository and a temporary HOME."
    check:
      command: node --test tests/dispatch-headless.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A headless run's status never mistakes a reused process id for a live run (an exited run stays exited once its final message is written), and a run silent past a threshold is reported; tests cover both."
    check:
      command: node --test tests/dispatch-headless.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md (or docs/BATCH.md) documents headless dispatch, its logs and how it differs from Ops' interactive dispatch (no operator at the terminal: the brief must say so)."
    check:
      command: "grep -rq 'dispatch.*--headless' docs/"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-features-0-1, unit: 4, model: "claude-opus-5-5[1m]", harness: claude, reason: "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)", pr: 681, cost_usd: 6.66, cycle_minutes: 36, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Overnight on 2026-10-14 and 15 the coordinating session ran about twenty Codex and Claude tasks headless with a script outside the repository: it rendered Ops' task brief, made the worktree and launched `codex exec` or `claude -p` detached, with a watcher for exits and stalls. Lessons it encoded: a process must start in its own session or the shell kills it; a reused pid looked like a live run; the Claude brief must say it was launched inside its worktree; an interactive session told to wait for a fix waits for a person. That is a general capability, not a design-map one.

Agent decision (2026-10-15, yolo): add headless dispatch beside Ops' interactive dispatch, sharing its brief renderer. Why: sessions that run unattended are the common case for agent work, and Ops' brief is the tested source. Alternatives: keep the script (rejected: one machine, untested); run a program for every batch of tasks (rejected: programs serialise lanes and add a supervisor; small batches do not need it).

Agent decision (2026-10-24, yolo): `orbit dispatch --headless` runs a zsh `_task_headless` that reuses Ops' own dispatch helpers (`_main_sync`, `_backlog_guard`, `_bg_wt`, `_task_brief`, `_wt_take`), and a new `ops/dispatch_headless.mjs` launches the detached monitor and reads runs back. Why: the guard, the pull and the worktree rules stay Ops' one implementation. Alternatives: a standalone Node dispatcher (rejected: a second copy of the guard, sync and worktree rules to drift); a headless engine inside `_task_pick` (rejected: it starts with the interactive picker and the agent choice).
Agent decision (2026-10-24, yolo): a headless Codex worktree goes under `.claude/worktrees/` like Claude's, and a run is `silent` after 20 quiet minutes (`--silent-minutes`, `ORBIT_DISPATCH_SILENT_MINUTES`). Why: no tab opens, so one place for both providers; 20 minutes is past a long test run's quiet stretch. Alternatives: Codex in `ORBIT_WT` through `wt` (rejected: `wt` changes the calling shell's folder and serves a tab); a 5-minute threshold (rejected: flags a unit's ordinary test runs).
