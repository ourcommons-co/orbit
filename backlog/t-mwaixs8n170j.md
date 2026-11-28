---
id: T-MWAIXS8N170J
title: Let a routed Claude BACKLOG dispatch launch into the worktree it reserved
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With router.mode automatic and router.policy set, `_task_route_dispatch claude` run over a fresh linked worktree, with the real `_wt_take` and `_agent_reserve` (not stubs), launches the stub claude and exits 0, where it exited 2 with `not started: ... is being launched into` before the fix."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: regression-test
    text: "A worktree holding another launcher's unexpired `orbit:launch=` reservation still refuses a claude launch with `is being launched into`, as tests/autonomy-flags.test.mjs asserts today."
    check: { command: "node --test tests/autonomy-flags.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: regression-test
    text: "When buildDecision returns no file because router.policy is set and the boundary is manual, lib/router/dispatch.mjs prints no `could not write the dispatch decision` line; a real write failure still prints it."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: lib/router/dispatch.mjs }
  outputs:
    - { kind: interface, ref: "ops/agents.zsh _task_route_dispatch claude path", ac: [AC1, AC2] }
    - { kind: interface, ref: "lib/router/dispatch.mjs bridge stderr", ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, lib/router/dispatch.mjs, tests/router-dispatch-decision.test.mjs]
  consequence: low
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1c732-0cd4-7d61-adf6-dca18b40b9cb, usage: { input: 81696, cache_read: 2236416, output: 10438 }, context_pct: 20.9 }
---

A BACKLOG dispatch that Orbit routing sends to Claude never starts. Observed 2026-11-10 21:02 dispatching
T-MWA9SW8PYMAF from the Ops menu on 2026.11.10-1:

```
router: no-decision: could not write the dispatch decision
not started: ~/orbit-dev/.claude/worktrees/feat-t-mwa9sw8pymaf-... is being launched into; try again in a few minutes
removed the untouched worktree ... so the next dispatch starts clean
BACKLOG FAILED  exit 2
```

Root-cause hypothesis (from reading the code, not yet reproduced in a test): the dispatch collides with itself.
`_task_route_dispatch` (ops/agents.zsh, around line 1808) calls `_wt_take "$dir"`, which reserves the worktree with an
`orbit:launch=<ms>` lock (plugin/lib/worktree-owner.mjs). On the Claude branch it then calls
`_agent_launch claude "$dir" --bg ...`, which calls `_agent_reserve` → `_wt_take --started`. `_wt_owner` now reports
`launch` (the reservation made a moment earlier, by this same dispatch), and `_wt_take` refuses any `launch` owner
(ops/agents.zsh, around line 2223). Codex and Mirror reserve a lasting session lock instead of a launch lock, so their
second reserve passes. That explains why the Codex dispatch at 16:45 the same day worked. Retrying cannot help.
Confirm by running the existing routed-claude test in tests/router-dispatch-decision.test.mjs with the `_wt_take` and
`_agent_reserve` stubs removed: it should fail with the message above.

The existing test `BACKLOG automatic hands the built decision to claude` stubs both `_wt_take` and `_agent_reserve`,
so it cannot see this. The fix must keep refusing a launch lock held by a *different* launcher
(tests/autonomy-flags.test.mjs:112, :158). Candidate fixes: skip the second reserve when this dispatch already holds the
reservation (for example by passing AGENT_SHARE or a held-reservation marker into `_agent_launch`), or drop the
first `_wt_take` on the Claude branch and let `_agent_reserve` take it, keeping `_wt_untake` on failure.

A second, cosmetic defect: with `router.policy` set, `buildDecision` returns `{ file: null }` on purpose for a manual
boundary (lib/router/dispatch.mjs:57), and the bridge (around line 105) reports this as `could not write the dispatch
decision`. That message points the operator at the wrong cause.

## Agent decisions

Agent decision (2026-11-10, yolo): mint this as a task instead of fixing it in the session that found it. Why: the operator asked what had happened, not for a fix, and minting keeps the change reviewable and dispatchable. Alternatives: fix it in this session (rejected: goes beyond the question that was asked); only report it (rejected: yolo says to mint found work, and an unrecorded bug blocks every routed Claude dispatch).

AC1 and AC3 name the test file that will hold the new regression tests. Until those tests are written, their checks can pass on the current code. AC2 passes early on purpose: it guards behaviour that already exists and must be kept.

## Reproduction and root cause

Before changing runtime code, ran `node --test --test-name-pattern='BACKLOG automatic launches|BACKLOG bridge reports' tests/router-dispatch-decision.test.mjs` against the parent runtime. Both Claude cases (with and without policy) exited 2 with `not started: ... is being launched into`; Codex passed. The manual-policy bridge case also failed because stderr falsely reported a write failure; the real filesystem failure case passed.

Hypothesis: `_task_route_dispatch` at ops/agents.zsh:1825 takes a launch reservation which `_agent_launch` then attempts to take again via `_agent_reserve` at :2303 and `_wt_take` at :2272. The launch-owner refusal at :2225 confirms the collision. A fresh linked-worktree test passing without a second reservation, while another launcher's lock still refuses, would confirm the fix; a first-reservation failure would refute this hypothesis. Separately, lib/router/dispatch.mjs:105 treats the intentional `{ decision: null, file: null }` manual-policy result as a write failure.

The regression passes after passing a one-use, exact-directory reservation marker in the Claude launch subshell. `_agent_reserve` consumes it instead of reacquiring; `_task_route_dispatch` retains failure cleanup. No marker escapes to subsequent launches. The bridge now reports a missing file only when a decision was actually attempted. Tests also cover failed provider startup releasing the lock and a competing launch retaining its lock; the filesystem failure case places a directory at the final decision path to force the atomic write to fail.

Agent decision (2026-11-11, yolo): keep the dispatch's reservation and hand it to the Claude wrapper through a one-use shell-local marker. Why: program handoff remains protected and existing cleanup stays with the acquiring dispatcher. Alternatives: remove the initial Claude reservation (rejected: program handoff would precede reservation and failure cleanup could drop a competing lock); use AGENT_SHARE (rejected: its broad override would also reach the provider environment).

Sibling search: inspected `_wt_take`, `_agent_reserve`, `_agent_launch` callers and adjacent dispatch paths. Fixed Claude dispatch calls the external command directly; Codex and Mirror use session locks. Found outer `_task_pick` refusal cleanup can release another launcher's lock; minted T-MWB5SNJOIDUO, Keep another launcher's reservation when routed BACKLOG dispatch is refused. Kept that caller cleanup change outside this task.
