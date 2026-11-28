---
id: T-MWB5SNJOIDUO
title: Keep another launcher's reservation when routed BACKLOG dispatch is refused
type: BF
kind: bugfix
status: TODO
owner: operator
stream: needs_operator
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Through _task_pick, a routed dispatch refused by an existing unexpired orbit:launch reservation keeps that exact reservation and does not launch a provider."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: regression-test
    text: "A routed dispatch which took its own reservation but fails to start still releases that reservation for an immediate retry, preserving session and foreign locks."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs tests/autonomy-flags.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs }
  outputs:
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [tests/router-dispatch-decision.test.mjs]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: product, detail: "premise: the fix landed in ce9acb45 (#1334): _wt_take keeps another launcher's reservation (ops/agents.zsh:2609-2613); both checks pass today; close as done, or keep as a one-point test-only pin" }
---

## Review note (2026-11-27): close candidate, the fix has landed

Routed to the operator by the backlog review (DO-MWXCHUS4B5SB). Its status is unchanged.

The code this task asks for landed in ce9acb45 (#1334, T-MWER8SVF7PY4, "Make a worktree's lock hand-over atomic
between launch, claim and clean-up"): `_wt_take` clears its own reservation marker before it refuses a worktree
another launcher holds (ops/agents.zsh lines 2609-2613), and `_wt_untake` releases only its own reason. #1485
says the same of this task: "its code is fixed since ce9acb45". Both checks pass today (exit 0), and the held case
is already covered in tests/router-dispatch-decision.test.mjs (about lines 258-302) and
tests/autonomy-flags.test.mjs (about 299-336).

What does not exist is a test that drives `_task_pick` itself for each provider. If that pin is wanted, it is a
one-point, test-only task: the spec block above describes it. Otherwise this task can be closed as done by #1334.

While fixing T-MWAIXS8N170J, caller inspection found `_task_pick` invokes `_wt_untake "$dir"` unconditionally when `_task_route_dispatch` returns 2 (ops/agents.zsh, Claude/Codex/Mirror route_rc cleanup branches). Return 2 also means the initial `_wt_take` refused another launcher's existing reservation. `_wt_untake` checks only lock kind, so the outer cleanup can unlock the other launcher's reservation. The new direct `_task_route_dispatch` held-lock regression keeps the lock, but does not exercise these outer callers.

Reproduce first with a named `_task_pick` integration case using a fresh linked worktree already holding `orbit:launch=<now>`; assert refusal and exact lock retention. Trace which attempt acquired the reservation, and make failure cleanup release only that attempt's lock. Keep failure-to-start cleanup coverage and test session/foreign locks. Consult the routed design map after stating the confirmed hypothesis and before fixing. Do not weaken live-agent or launch-owner refusal checks.
