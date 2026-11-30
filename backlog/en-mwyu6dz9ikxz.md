---
id: EN-MWYU6DZ9IKXZ
title: Let a background Claude task session be a Router parent
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [T-MWZ0GD8QMW4F]
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A background launch (`_agent_launch claude <dir> --bg`) under a policy in automatic with a current activation leaves a parent that is still active after the launching command has returned, is owned by something that lives as long as the session does, and is revoked when the session ends for good. The test 'a background session is a Router parent for as long as it lives' in tests/router-launch-sites.test.mjs proves it over the stand-in harness."
    check:
      command: "grep -q 'a background session is a Router parent for as long as it lives' tests/router-launch-sites.test.mjs && node --test tests/router-launch-sites.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Everything such a session needs reaches a process that has the launch's flags and none of its environment: the guard finds its assignment, `orbit router child request` and `run` find the parent, and the SessionStart hook offers the delegation section. The assignment file is kept where neither a reboot nor the operating system's temp-folder clean-up removes it while the job can still be resumed. A test in tests/router-child-guard.test.mjs named 'a daemon-hosted parent finds its parent record without the launch environment' proves the lookup."
    check:
      command: "grep -q 'a daemon-hosted parent finds its parent record without the launch environment' tests/router-child-guard.test.mjs && node --test tests/router-child-guard.test.mjs"
      expected_exit: 0
  - id: AC3
    text: "One live `claude --bg` task session on the checked Claude build, hosted by the daemon in a process started before the launch, runs one native and one managed read-only child to an accepted receipt, and its ordinary subagents are untouched. The observation is recorded in docs/research/model-routing-probes.md with the build, the job id and the process start time."
    check:
      command: "grep -q 'daemon-hosted background parent' docs/research/model-routing-probes.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's launch-sites section says a background session is a parent, who owns and revokes it, and how its guard and commands find their files; the `background-parent-unavailable` paragraph is removed or narrowed to the cases that remain."
    check:
      command: "grep -q 'background session is a Router parent' docs/ROUTER.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: lib/router/delegation-guard.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: plugin/hooks/operations-list.mjs }
    - { kind: doc, ref: docs/ROUTER.md }
  outputs:
    - { kind: interface, ref: "a parent record a background session owns for its life (registerParent, attachParent, revokeParent in lib/router/children.mjs)", ac: [AC1] }
    - { kind: interface, ref: "the parent and assignment found without the launch environment", ac: [AC2] }
    - { kind: doc, ref: docs/research/model-routing-probes.md, ac: [AC3] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
  effects:
    writes: [lib/router/launch-site.mjs, lib/router/launch.mjs, lib/router/children.mjs, lib/router/delegation-guard.mjs, ops/agents.zsh, plugin/hooks/operations-list.mjs, docs/ROUTER.md, docs/research/model-routing-probes.md, tests/router-launch-sites.test.mjs, tests/router-child-guard.test.mjs]
    changes: [plugin-hook, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh, plugin-hooks]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## What is wanted

Ops' "Claude, background" is the usual way a Claude task is dispatched, and such a session cannot hand read-only work
to Router children. docs/ROUTER.md says an interactive task session may delegate; BF-MWYTZENQ2U5I made the background
case an explicit exception (`background-parent-unavailable`) because the parts it would need do not hold there. This
task makes them hold.

## Why it does not work today (found while fixing BF-MWYTZENQ2U5I, 2026-11-27)

1. **Nothing can own the parent.** `_agent_launch` attaches its shell as the owner and revokes the parent when
   `command claude` returns (ops/agents.zsh, the `always` block). `claude --bg` returns as the session starts: a parent
   registered at 19:49:08 was revoked at 19:49:09. `decideChildRequest` and `beginChild` in lib/router/children.mjs
   also require the owner process to be alive (`parentAlive`).
2. **The environment does not arrive.** Claude Code's daemon can host the session in a process it started earlier.
   That process has the launch's flags (`respawnFlags` in the job's `state.json`) and one saved credential variable,
   not `ORBIT_ROUTER_PARENT` or `ORBIT_ROUTER_ASSIGNMENT`. The `orbit router child` commands and the SessionStart hook
   (plugin/hooks/operations-list.mjs) read `ORBIT_ROUTER_PARENT` from the environment.
3. **The daemon can end and restart the session's process.** A job that goes idle can be resumed later in a new
   process from its saved flags, so an owner pid, and a SessionEnd hook that revokes, both describe one process and not
   the session.
4. **The assignment file is in the temp folder** (`_route_flags`: `${TMPDIR}/orbit-route.<pid>.<time>.json`), which
   outlives a terminal tab's session and may not outlive a job resumed days later. The hooks also name node by its
   versioned path (`process.execPath`), which an upgrade removes.

## Decisions this task has to make

- Who owns a background parent, and what revokes it: the job, a session-scoped record, or the activation's expiry
  with the two-child allowance as the bound. Say what happens across a daemon respawn.
- How the parent and the assignment are found without the environment: hook arguments (as the passthrough hooks now
  carry `--assignment`), a `--settings` environment block if Claude Code applies one in a daemon-hosted process (not
  verified), or a lookup by worktree.
- Whether a routed (strict) background launch, which a project without a policy can still make, is in scope. Today it
  refuses every delegation and skill call in a daemon-hosted process, which is safe and unusable. Its depth and
  concurrency caps travel in the environment too (BF-MWYU6EFOKCKR).

Run the plan past `ops/socrates.mjs` before building: this changes who may act as a Router parent.

## Remaining (2026-11-28)

AC1, AC2 and AC4 hold, and the code for them lands in this task's first pull request. AC3 holds for the managed
child, ordinary subagents, copies and `claude rm` (docs/research/model-routing-probes.md, "Daemon-hosted background
parent"). It does not yet hold for the native child. Its routing, correlation and independent check passed, but its
receipt is `mismatch`, because the Agent tool's `fable` alias runs `claude-fable-5-2` while the Fable profiles name
`claude-fable-5-1[1m]`. That is T-MWZ0GD8QMW4F, which this task now depends on. What is left: after it lands, run one
background probe whose native read-only child reaches `accepted`, add the row to the probe record, mark AC3 and close
the task. The code needs no change for this.

## Agent decisions

- Agent decision (2026-11-28, yolo): the job owns a background parent. The wrapper binds it, once `claude --bg` returns, to the one job under `~/.claude/jobs/` whose saved `respawnFlags` name this launch's assignment; it lives while that job folder names that session, across idle, finished and respawned processes, and `claude rm` ends it (the next sweep revokes it; the activation's expiry and the two-child allowance bound it regardless). Why: `--bg` ignores `--session-id` (checked live on 2.1.326), the job folder is the only thing that outlives every process, and binding from the wrapper leaves no first-claimant race for a fork or `--resume` copy. Alternatives: the first hook in the session claims it (rejected: a copy started from the same flags could win the race, Socrates review); the activation's expiry alone (rejected: a removed job would keep its grant for days).
- Agent decision (2026-11-28, yolo): the guard's own SessionStart hook offers a background parent's delegation section, and `orbit router child` falls back to the parent bound to `CLAUDE_CODE_SESSION_ID`. Why: the guard's hook is the one that knows its assignment through its arguments, so it needs no lookup; the session id is Claude Code's own variable, present in a daemon-hosted process. Alternatives: a session lookup in plugin/hooks/operations-list.mjs (rejected: it would duplicate the section on resume and adds nothing the guard's hook lacks); a lookup by worktree (rejected: any session in the worktree would find the grant).
- Agent decision (2026-11-28, yolo): a passthrough hook whose assignment file is gone refuses `orbit-child:` calls and passes every other call. Why: a background job keeps its hooks for its whole life, so a cleaned folder would otherwise refuse the operator's own subagents (the BF-MWYTZENQ2U5I failure); a routed launch's hook carries no `--assignment` and stays fail-closed. Alternatives: keep refusing (rejected: the interference the earlier bug fixed); drop the hooks (rejected: they cannot be removed from a running job).
- Agent decision (2026-11-28, yolo): a routed (strict) background launch is out of scope and stays fail-closed. Why: BF-MWYU6EFOKCKR covers its environment-borne caps, and a policy project never makes one. Alternatives: carry the strict assignment in hook arguments too (rejected: its depth and concurrency caps would still be missing); refuse the launch (rejected: changes behaviour outside this task).
- Agent decision (2026-11-28, yolo): land the code with AC3 open and the task depending on T-MWZ0GD8QMW4F, instead of closing it. Why: AC3 asks for an accepted native receipt, and the live native child came back `mismatch` for a reason outside this task (the Fable alias); the code that AC1, AC2 and AC4 prove is done, and holding it back would gain nothing. Alternatives: mark AC3 on the managed half alone (rejected: the criterion names both children); fix the Fable profiles here (rejected: a policy and activation change, outside this task's scope and its consequence).


## Clean-slate verification (2026-11-30)

Remains TODO. AC3 is still open: the daemon-hosted background-parent observation in docs/research/model-routing-probes.md records the native child as mismatch, not an accepted receipt; only the managed child was accepted. T-MWZ0GD8QMW4F remains TODO and is already a dependency. The heading grep for AC3 passes but does not prove the required live native receipt. Preserve the earlier decision to land the infrastructure while leaving this qualification open; do not mark AC3 or close this task from a heading match.
