---
id: T-MVPWSPLKQS3X
title: Agent pickers count Agent View, spares and helpers as agents; show them as an infra layer
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "processLayer() in ops/agent_holds.mjs sorts a claude/codex command line and its session record into agent or infra: `claude agents`, `claude --chrome-native-host`, `claude daemon run`, an unrecorded or spare `claude bg-spare` and `codex app-server` are infra; `claude`, `codex`, a claimed `claude bg-spare` are agents with their existing labels (claude, claude bg, codex). collect() uses it, so `claude --chrome-native-host` no longer becomes an agent holding its folder."
    check:
      command: node --test tests/ops-tooling-agent-holds.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "`node ops/agent_holds.mjs --roots` prints layer, repository root, label and status for every claude/codex process in a repository, from fake processes and Claude session records; _agent_roots keeps only the agent rows, so the one-agent guard, wt clean and the picker's ● never count Agent View, a warm spare or a daemon sitting in a worktree."
    check:
      command: node --test tests/ops-tooling-agent-holds.test.mjs tests/ops-codex.test.mjs
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "The worktree picker's preview lists agents (● running, or dim idle) apart from infra (a separate dim `infra:` group), from one --roots call."
    check:
      command: node --test tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The `wt` picker (Codex tab) marked the main checkout with "claude (pid N) is running here" and "claude bg (pid N)
is running here" when neither was a working session: one was `claude agents` (the Agent View window, opened from
the repository) and the other a warm Agent View spare that the daemon had pre-assigned a job id and folder
(`~/.claude/sessions/<pid>.json` with `spare: true`). The session really working there was not shown until it
had claimed its spare.

Cause: `_agent_procs` in ops/agents.zsh matches `ps comm` only, so every claude process counts, while
ops/agent_holds.mjs already knows which subcommands are no session (NOT_AGENT) and skips spares and daemon
plumbing. `_agent_roots` feeds the one-agent guard (`_agent_guard`), `wt clean`'s busy map and the picker, so
infra in a worktree blocked launches there and kept it from cleaning.

Fix: one classifier in agent_holds.mjs (processLayer), used by collect() and by a new `--roots` mode the shell
reads. Infra is shown, not hidden: the picker preview separates agents from an `infra:` group, so the layers
stay visible.
