---
id: BF-MWYTZENQ2U5I
title: Stop a background Claude task session refusing every subagent call
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The passthrough guard's hooks, run exactly as `claudeLaunch(..., { passthrough: true })` installs them in a process with none of the launch's environment, let an ordinary Agent and Skill call through, and still refuse when the assignment file has gone. The test 'passthrough adapter: its hooks name the assignment file themselves' in tests/router-delegation-guard.test.mjs proves it and fails on the parent commit; a routed launch's hooks carry no such argument."
    check:
      command: "grep -q 'its hooks name the assignment file themselves' tests/router-delegation-guard.test.mjs && node --test tests/router-delegation-guard.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A background launch (`claude --bg` or `--background` through `_agent_launch`) under a policy in automatic with a current activation starts with no `--settings`, no `ORBIT_ROUTER_ASSIGNMENT`, no registered parent and no assignment file, and its launch row carries `background-parent-unavailable`. The tests 'a background launch is not a Router parent' and '_agent_launch tells the launch site that --bg is a background launch' in tests/router-launch-sites.test.mjs prove it and fail on the parent commit."
    check:
      command: "grep -q 'a background launch is not a Router parent' tests/router-launch-sites.test.mjs && node --test tests/router-launch-sites.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/ROUTER.md says a background session is not a Router parent and why, names `background-parent-unavailable`, and says a passthrough hook names its assignment file in its own arguments; changelog.d/bf-mwytzenq2u5i.md says what the next orbit update changes."
    check:
      command: "grep -q 'background-parent-unavailable' docs/ROUTER.md && grep -q -- '--assignment <file>' docs/ROUTER.md && test -f changelog.d/bf-mwytzenq2u5i.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: lib/router/delegation-guard.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: doc, ref: docs/ROUTER.md }
  outputs:
    - { kind: interface, ref: "claudeLaunch passthrough hooks: `--assignment <file>` in each hook's arguments, read first by delegation-guard.mjs", ac: [AC1] }
    - { kind: interface, ref: "launch-site.mjs `--background`: no parent, no adapter, reason background-parent-unavailable; passed by _agent_launch for --bg", ac: [AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC3] }
  effects:
    writes: [lib/router/launch.mjs, lib/router/launch-site.mjs, lib/router/delegation-guard.mjs, ops/agents.zsh, docs/ROUTER.md, tests/router-delegation-guard.test.mjs, tests/router-launch-sites.test.mjs, changelog.d/bf-mwytzenq2u5i.md]
    changes: [plugin-hook, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 27.220011, session: 28db9f6f-f5f1-4a2b-9d45-2ffaf78a03d6, usage: { input: 158, cache_creation: 278050, cache_read: 16723931, output: 98670 }, context_pct: 30.8 }
---

## What happened

On 2026-11-27 a Claude task session dispatched from Ops as "Claude, background" (job `e012219f`, task RS-MWYQGMYGSYXB)
had every Agent call refused, 11 of 11, with:

```
PreToolUse:Agent hook error: router: assignment missing; delegation refused
```

It could not fetch a web page (web fetch is a subagent there) or fan research out, and retrying could not help.

## Cause, with the evidence

Under a `router.policy` in `automatic` with a current activation, an interactive task launch registers as a Router
parent, and a Claude one gets the passthrough guard: the delegation guard's hooks in `--settings`, and the path of its
assignment file in the environment variable `ORBIT_ROUTER_ASSIGNMENT` (lib/router/launch-site.mjs, the policy branch of
`main`; lib/router/launch.mjs `claudeLaunch`). Ops' background dispatch goes through the same wrapper with `--bg`
(ops/agents.zsh, `_agent_launch claude "$dir" --bg`).

`claude --bg` hands the session to Claude Code's daemon. The daemon keeps processes started ahead of time and gives a
new session to one of them. The launch's flags travel with the job; its environment does not.

- The session ran in pid 19354, which the daemon started at 13:54:11. The task was dispatched at 19:49:08. That
  process's environment has `ORBIT_HOME` and the daemon's own variables and no `ORBIT_ROUTER_*`.
- The job's record (`~/.claude/jobs/e012219f/state.json`) keeps the `--settings` guard in `respawnFlags` and saves one
  variable, a credential (`providerEnv`).
- The assignment file the launch wrote was intact: `{"status":"active","passthrough":true,"children":{…}}`.
- The guard, run on the same Agent payload: without the variable it prints the refusal above; with the variable naming
  that file it prints nothing and the call is allowed.
- A task session started in a terminal tab the same day (pid 1488) has the variable, and delegates.

So the guard and the thing it reads travelled by different routes, and only one of them reaches a background session.
The guard fails closed on a missing assignment (lib/router/delegation-guard.mjs), which in passthrough refuses the
operator's own subagents and skills too.

It is intermittent: another background session that day, with the same guard in its flags, ran three Skill calls. It
was launched before the current daemon started, which fits a cold start that inherited the shell's environment; that
reading was not confirmed.

A second defect sits on the same path. `claude --bg` returns as the session starts, so `_agent_launch`'s `always`
block revokes the parent at once: this one was registered at 19:49:08 and revoked at 19:49:09. A background session
has therefore never been able to use Router children.

## The fix

1. A background launch is not a Router parent. `_agent_launch` passes `--background` to the launch site for `--bg` or
   `--background`; the launch site then registers no parent and prints no adapter, and logs
   `background-parent-unavailable` when an activation would otherwise have made it one. Nothing in that session can
   refuse a subagent.
2. A passthrough hook names its assignment file in its own arguments (`--assignment <file>`), and the guard reads that
   before the environment. Wherever the hook is installed, it can find its file. A routed (strict) launch's hooks are
   unchanged: its assignment stays in the environment with its depth and concurrency caps, so a session that lost the
   caps still finds no assignment and refuses.

Making a background session a working parent is EN-MWYU6DZ9IKXZ.

## Agent decisions

Agent decision (2026-11-27, yolo): a background launch takes no parent and no guard, rather than a guard made to work there. Why: its parent is revoked the moment the command returns, so the guard has no function in that session and can only refuse; this follows the existing `--operator-settings` pattern and is one flag to undo. Alternatives: keep the guard and only deliver its path in the hook arguments (rejected: the hook would still depend on a temp-folder file and a versioned node path for the life of a job that can be resumed days later, to guard a parent that is already revoked); tie the parent's life to the background job in this change (rejected: who owns a parent across the daemon's respawns is a design question for an ownership rule, not a bug fix)

Agent decision (2026-11-27, yolo): only passthrough hooks carry `--assignment`, and a routed launch's hooks stay on the environment. Why: a routed assignment must not be reachable in a process that lost the launch's caps. Alternatives: carry the path in every hook (rejected: it would allow delegation at the assignment without the depth cap in a daemon-hosted session, which is weaker than today's refusal); move the caps into the settings as well (rejected: whether Claude Code applies a settings environment in a daemon-hosted process is unverified, which BF-MWYU6EFOKCKR looks at)
