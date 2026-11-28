---
id: EN-MW2S3KTM8J06
title: "Router S14: Claude native children run under their own recorded decision"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MW2S3HLOBI8A
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In a routed Claude launch the delegation guard applies the child's own recorded decision: an `Agent` call for a role with a decision is rewritten to that decision's model and effort, and two children with different roles in one session get different configurations (T31)."
    check: { command: "node --test tests/router-child-guard.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The guard denies a child that has no recorded decision with reason `child-decision-missing`, denies when the decision is revoked, held or unreadable, still denies a fork, remote isolation, `Workflow`, `Skill` and `SendMessage`, and blocks when it crashes or exceeds its timeout (T32)."
    check: { command: "node --test tests/router-child-guard.test.mjs tests/router-delegation-guard.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "After a child ends, a receipt records what the harness applied as `confirmed`, `mismatch` or `unknown` against the decision, a mismatch stops automatic continuation, and the child's result is released to a successor only when its acceptance is `provisionally-accepted`: a child's own statement never accepts (T09, T15)."
    check: { command: "node --test tests/router-child-guard.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md ('Launch adapters') says the guard applies a decision per child, names `child-decision-missing`, and says how a role reaches the guard."
    check: { command: "grep -q 'child-decision-missing' docs/ROUTER.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/delegation-guard.mjs }
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: lib/router/acceptance.mjs }
    - { kind: interface, ref: "orbit router child request", from: EN-MW2S3HLOBI8A }
    - { kind: doc, ref: docs/superpowers/specs/2026-11-02-model-routing-design.md }
  outputs:
    - { kind: interface, ref: "lib/router/delegation-guard.mjs guardDecision", ac: [AC1, AC2] }
    - { kind: interface, ref: "lib/router/children.mjs nativeLifecycle", ac: [AC3] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
  effects:
    writes: [lib/router/delegation-guard.mjs, lib/router/children.mjs, lib/router/launch.mjs, plugin/agents/*.md, tests/router-child-guard.test.mjs, tests/router-delegation-guard.test.mjs, tests/router-launch-claude.test.mjs, tests/helpers/practical-router.mjs, docs/ROUTER.md]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.153139, session: bf40c8a5-c59d-407c-bdcf-634b1074f54e, usage: { input: 105, cache_creation: 134553, cache_read: 6829775, output: 35517 }, context_pct: 16.4 }
---

Slice S14 of the [Router delivery plan](../docs/plans/model-routing.md#s14). Requirements R05, R08, R16; tests T09, T15, T31, T32 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

In a routed Claude launch every child gets the parent's own configuration. `guardDecision` in
lib/router/delegation-guard.mjs reads one launch assignment file (`status`, `model`, `effort`) and rewrites any
`Agent` or `Task` call to that model family and effort, so a frontier parent's child is a frontier child, whatever the
child is asked to do. The baseline requires a child with different requirements to have its own assignment (R19) and
its applied settings to be observed (R05).

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

Scope:

- The guard looks up the child's decision from S13 and applies it, and denies a child that has none. It stays
  fail-closed and inside the hook's timeout: `orbit router request` walks the whole ledger, so decide what is computed
  at launch and what at the spawn, and record that as a decision.
- A child's role and declared characterization come from the authorized caller, not from the child's prompt text.
  Proposed: Orbit ships agent definitions for the delegable roles and the guard maps the requested agent type to its
  role and declared fields; an unknown type has undeclared fields and so keeps the trusted configuration. The task may
  choose another carrier if it keeps that rule.
- Write a receipt for each child from what the harness applied (`observedClaude` and `launchReceipt` in
  lib/router/launch.mjs), and release through `DispatchController.release` only on accepted work
  (`evaluate` in lib/router/acceptance.mjs).
- A Claude native child can only be a Claude model. A child on another harness is S15.

Boundaries this task keeps: the deny list and the depth cap qualified by the v2 run stay; ordinary sessions still never
load the guard; no prompt is treated as enforcement. When a parent should or must delegate is not decided here.

Tests that prove it: tests/router-child-guard.test.mjs runs the guard as a subprocess hook over real-shape `PreToolUse`
payloads with recorded fixture decisions, as tests/router-delegation-guard.test.mjs does, and where the client is
installed drives the shipped launch as tests/router-launch-claude.test.mjs does.

Gate: G1 for the Claude surface; a client build change drops the boundary qualification (S8). Rollback: `router.mode`
`fixed`: unrouted launches never load the guard.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Practical-routing amendment (2026-11-09)

Complete the native child decision and receipt path before full practical activation. Parent-tuple inheritance is not per-child routing; retain the deny list, independent acceptance and concurrency/depth caps.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Reconciliation, 2026-11-17

Read against main before building anything: AC1 to AC3 look shipped. The per-child decision, the `child-decision-missing` refusal and the receipts are in lib/router/delegation-guard.mjs:29-37 and :56-58 and lib/router/children.mjs:424-438, tested in tests/router-child-guard.test.mjs:10, :36 and :53. Run those checks and mark what passes. AC4 is open: docs/ROUTER.md does not name `child-decision-missing`. Whether AC2's guard-crash and timeout cases are all covered was not established.

## Agent decisions

- Agent decision (2026-11-17, yolo): the ledger walk runs when the parent calls `orbit router child request`, outside any hook; at the spawn the guard only revalidates the recorded decision (one build probe, a reused route, about 0.3 s), and the SubagentStop checks share one 3.5 s deadline inside the 5 s hook timeout, a check cut short proving nothing. Why: it keeps every hook fail-closed and inside its timeout without changing the shipped request path; the unbounded `verifyCompletion` re-run (60 s a check) was the one step that could overrun it. Alternatives: route afresh at the spawn (rejected: walks the ledger inside a 5 s hook); raise the hook timeout (rejected: the N09 qualification covers the shipped configuration, and a longer hold delays the parent).
- Agent decision (2026-11-17, yolo): the role reaches the guard as the recorded child spec named by `description: orbit-child:<key>`, with the prompt required to equal the recorded summary, rather than shipped per-role agent definitions. Why: it is the carrier already on main, keeps the rule (role from the authorized caller, never the prompt) and needs no new plugin agents. Alternatives: one plugin agent per delegable role mapped by `subagent_type` (rejected: a second carrier for the same fact, and the type alone carries no scope or acceptance); parse the role from the prompt (rejected: the prompt is not enforcement).
