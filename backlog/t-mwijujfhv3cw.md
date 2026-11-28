---
id: T-MWIJUJFHV3CW
title: Let an interactive task session register as a Router parent for managed read-only children
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MWIJU21R062L
  - T-MWIJUIRWORYB
  - T-MWIJUJ0841W7
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Under a router policy with a current activation, an interactive claude or codex launch carrying a task registers a Router parent (`registerParent`, lib/router/children.mjs:60) with `choice` set to the fixed configuration, and the launch-site resolver prints `env=ORBIT_ROUTER_PARENT=<id>` but no `arg=` lines, so the operator's model, effort and settings are untouched. A launch without a task, or with no activation, registers nothing. tests/router-launch-sites.test.mjs asserts all three."
    check: { command: "node --test tests/router-launch-sites.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`_agent_launch` in ops/agents.zsh attaches its own shell as the parent's owner (`children.mjs attach-parent`) and revokes the parent when the session ends, including on Ctrl-C (the existing `always` block, through a new `children.mjs revoke-parent`). It also treats any backlog type's task id (BF-, EN-, …), not only T-, as the launch's task. tests/router-launch-sites.test.mjs runs the real wrapper with a BF- task and asserts the attached owner and the revoked parent; a revoked parent's child is already refused (tests/router-child-request.test.mjs). `zsh -n ops/agents.zsh` passes."
    check: { command: "zsh -n ops/agents.zsh && node --test tests/router-launch-sites.test.mjs tests/router-child-request.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The launch record for such a session carries `manual-unrouted` and `router-parent`. The session learns it may delegate from the plugin's SessionStart hook (plugin/hooks/operations-list.mjs): with ORBIT_ROUTER_PARENT naming an active parent, it adds T-MWIJUJ0841W7's delegation section in managed-only form (`delegationBrief({ native: false })`), and nothing once the parent is revoked. tests/router-launch-sites.test.mjs and tests/hooks.test.mjs assert both."
    check: { command: "node --test tests/router-launch-sites.test.mjs tests/hooks.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "A dated amendment in docs/superpowers/specs/2026-11-02-model-routing-design.md records the operator's 2026-11-16 decision: interactive selection of the session's own model still does not change, but an interactive session carrying a task may register as a parent for qualified read-only children. docs/ROUTER.md says the same."
    check: { command: "grep -q '2026-11-16' docs/superpowers/specs/2026-11-02-model-routing-design.md && grep -q -i 'interactive' docs/ROUTER.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: lib/router/children.mjs }
  outputs:
    - { kind: path, ref: lib/router/launch-site.mjs, ac: [AC1] }
    - { kind: path, ref: ops/agents.zsh, ac: [AC2] }
    - { kind: path, ref: plugin/hooks/operations-list.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/superpowers/specs/2026-11-02-model-routing-design.md, ac: [AC4] }
  effects:
    writes: [lib/router/launch-site.mjs, lib/router/children.mjs, ops/agents.zsh, plugin/hooks/operations-list.mjs, docs/ROUTER.md, docs/superpowers/specs/2026-11-02-model-routing-design.md, tests/router-launch-sites.test.mjs, tests/helpers/practical-router.mjs, tests/hooks.test.mjs]
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 55.632621, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 978, cache_creation: 1339227, cache_read: 194302166, output: 302723 }, context_pct: 69.9 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

Most of the operator's real work runs in interactive task sessions (22 of the 26 tasks launched in automatic mode,
2026-11-09 to 11-15), and they can never reach a cheap worker: only headless dispatch, BATCH and unattended jobs
register a parent and set `ORBIT_ROUTER_PARENT` (ops/dispatch_headless.mjs:328/343, launch-site.mjs:141-151,
unattended.mjs:87-90). The 2026-11-09 amendment ("Interactive selection does not change") keeps the session's own
model off the Router; that stays.

Operator decision (2026-11-16): approved the remediation plan that lets interactive task sessions delegate read-only
sub-work to Router children while keeping their own model. This task records it as a spec amendment.

Managed children only here: they need no change to the native delegation guard, which today denies every non
`orbit-child:` Agent call once a parent assignment carries children (lib/router/delegation-guard.mjs:25-34) and would
break the operator's ordinary subagents. Native children in interactive sessions are T-MWIJUJPQDG7L.

The parent's owner pid: `_agent_launch` runs the harness in the foreground (ops/agents.zsh ~:2445), so it can't learn
the pid in advance; start it in the background, attach its pid, then `wait`, keeping the TUI attached to the
terminal. A long session can outlive the activation's `expires_at`; children are then held parent-revoked, which the
section in the brief should say.

Agent decision (2026-11-16, yolo): the interactive session learns it may delegate from the plugin's SessionStart hook, not from its brief. Why: the interactive brief is composed and passed as the launch argument before `_agent_launch` registers the parent, while the hook runs inside the session with ORBIT_ROUTER_PARENT already set and covers resumes too. Alternatives: register the parent before the brief is composed in `_task_route_dispatch` (rejected: a plain `claude` in a task worktree, which is also a task session, never goes through it); append to the brief argument in `_agent_launch` (rejected: the brief is one opaque argument among the operator's own)

Agent decision (2026-11-16, yolo): attach the wrapper's own shell (`$$`) as the parent's owner rather than the harness process. Why: the harness runs in the foreground with the terminal, so its pid is not known before it starts, and the shell outlives it only until the `always` block revokes the parent. Alternatives: background the harness and `wait` (rejected: risks the TUI's terminal control); leave the owner unattached (rejected: children refuse an unowned parent)

Agent decision (2026-11-16, yolo): `_agent_launch` treats any backlog type's task id as the launch's task (it matched only T-). Why: most bugfix and enhancement sessions carry BF- or EN- ids, so they were neither logged against their task nor eligible as parents. Alternatives: keep T- only (rejected: excludes most work); read the id from the worktree's branch (rejected: the label is already what the wrapper names sessions by)
