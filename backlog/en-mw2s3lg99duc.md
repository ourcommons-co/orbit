---
id: EN-MW2S3LG99DUC
title: "Router S15: Orbit-managed children on other harnesses"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - EN-MW2S3HLOBI8A
  - T-MWITGRNSMIV7
  - BF-MWN35Z30QPNW
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A parent session asks Orbit for a child on another harness with `orbit router child run`; Orbit launches it once through that harness's launch adapter under the child's recorded decision, in a process outside the parent's session, and hands the parent the child's artifact with its receipt (T31)."
    check: { command: "node --test tests/router-managed-child.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A lost launch response holds until a native listing reconciles it and never launches twice; a revoked parent gets no child; a second writable child for the same worktree waits for the first writer's lease; a Codex child without the removal contract or, when writable, without the worker home is refused (T32, T37, T38)."
    check: { command: "node --test tests/router-managed-child.test.mjs tests/router-launch-codex.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Every managed child launch runs with the supervisor: when the controller exits without completing, the expected event does not arrive or the evidence store cannot be read, a durable hold is written to a fixed place under `.orbit/router/` and the parent is told the child is held, not done (T41, T42)."
    check: { command: "node --test tests/router-managed-child.test.mjs tests/router-supervisor.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md documents `orbit router child run`, which harnesses it can launch, where holds are written and how a parent reads the result; docs/PROVIDERS.md's launch-site table names the new site."
    check: { command: "grep -q 'orbit router child run' docs/ROUTER.md && grep -q 'child run' docs/PROVIDERS.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/managed-child.mjs }
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: lib/router/supervisor.mjs }
    - { kind: path, ref: lib/router/dispatch-keys.mjs }
    - { kind: interface, ref: "orbit router child request", from: EN-MW2S3HLOBI8A }
    - { kind: doc, ref: docs/superpowers/specs/2026-11-02-model-routing-design.md }
  outputs:
    - { kind: interface, ref: "orbit router child run", ac: [AC1, AC2] }
    - { kind: interface, ref: "lib/router/supervisor.mjs writeHold", ac: [AC3] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
    - { kind: doc, ref: docs/PROVIDERS.md, ac: [AC4] }
  effects:
    writes: [lib/router/managed-child.mjs, lib/router/children.mjs, lib/router/supervisor.mjs, lib/router/launch.mjs, lib/router/dispatch-keys.mjs, ops/router.mjs, tests/router-managed-child.test.mjs, tests/router-child-request.test.mjs, tests/router-launch-codex.test.mjs, tests/router-supervisor.test.mjs, tests/helpers/practical-router.mjs, docs/ROUTER.md, docs/PROVIDERS.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2015a-ea26-76e0-a9f8-7e4cecb5ca76, usage: { input: 148083, cache_read: 6131712, output: 30397 }, context_pct: 61.1 }
---

Slice S15 of the [Router delivery plan](../docs/plans/model-routing.md#s15). Requirements R16, R20, R21; tests T31, T32, T37, T38, T41, T42 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

A parent cannot hand work to a model on another harness. A Claude parent's native child can only be a Claude model, and
a routed Codex launch has delegation removed altogether (`CODEX_CONTRACT` in lib/router/launch.mjs), so Codex children
are Orbit-managed or nothing. No session has a way to ask Orbit for a child: the plugin has no hook on `Agent`, no
agent definitions and no tool for it. The supervisor (lib/router/supervisor.mjs) is never started, and its holds have
no fixed place.

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

Scope:

- `orbit router child run`: the parent states the role, the declared characterization and the bounded outcome it
  wants; S13 decides and records; Orbit launches the child through `codexLaunch` or `claudeLaunch`
  (lib/router/launch.mjs) with `DispatchController.launch` and `reconcile`, and returns the artifact and receipt.
- The launch happens in an Orbit process outside the parent's session. The baseline says a sandbox with no allowed
  network domains blocks shell relaunch from a routed Claude session, and lib/router/launch.mjs sets no sandbox today:
  establish which is true first, then choose how the request leaves the session (a request folder an Orbit process
  watches, or a tool Orbit serves to the session) and record the choice as a decision.
- Writable children take a writer lease (`DispatchController.lease`); concurrent writers are a held surface, so one
  writable child a worktree at a time.
- Start the supervisor with each managed launch and give its holds a fixed, private place.
- Mirror is launched this way only once T-MW1EB25ZHDKA has qualified it; until then asking for it is refused with the
  reason.

Boundaries this task keeps: the Codex removal contract and the dedicated worker home stay as qualified; the child
never chooses its own configuration; remote cancellation and concurrent writers stay held surfaces. When a parent
should or must delegate is not decided here.

Tests that prove it: tests/router-managed-child.test.mjs runs the command as a child process over a scratch project
with stub harness binaries on PATH (the argv tests' approach in tests/router-launch-codex.test.mjs), a temporary HOME
and recorded fixture decisions, with real processes for the supervisor cases.

Gate: G1 per surface. Rollback: `router.mode` `fixed`, or revert.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Practical-routing amendment (2026-11-09)

Complete the managed child decision, launch, isolation, supervisor, receipt and independent release path before full practical activation. Share paid admission and recovery allowances with the parent; no duplicate or competing writer.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Reconciliation, 2026-11-17

Read against main before building: AC1 and AC3 look shipped (`orbit router child run` with the supervisor and holds: ops/router.mjs:54 and :360-374, lib/router/managed-child.mjs:35-52, tests/router-managed-child.test.mjs:54 and :100). AC2 contradicts what shipped: every managed writer is refused as `child-writer-held` (lib/router/children.mjs:252; the test at :120), not leased, and Mirror is refused (lib/router/managed-child.mjs:45). AC4: docs/PROVIDERS.md has no "child run" row.

Agent decision (2026-11-17, yolo): AC2 stays as the remaining build, a writer lease behind a quiescent ownership boundary (docs/ROUTER.md:153 and :358 hold writable managed children until one exists). Why: the operator put the whole Router programme in scope, and this is the only task that holds that boundary. Alternatives: rewrite AC2 to the shipped refusal and close (rejected: it would leave writable children with no task); mint a separate task (rejected: this one already owns the criterion).

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on T-MWITGRNSMIV7 for ordering only (both write tests/helpers/practical-router.mjs); depends on BF-MWN35Z30QPNW for ordering only (both write ops/router.mjs, which T-MWKFJK3FB731 and BF-MW33DDAQJSC8 also write before it). It needs none of those tasks' behaviour.

Agent decision (2026-11-22, yolo): keep the synchronous child CLI as the handoff to a separately supervised native process under the inherited sandbox. Why: the shipped Claude adapter installs the hook without enabling the no-network sandbox used by probe V-C11. Alternatives: introduce a privileged out-of-sandbox service (rejected: it would widen parent authority); add a watched request spool (rejected: the existing CLI already returns the decision and receipt).

Agent decision (2026-11-22, yolo): qualify a managed Codex writer separately and return its patch from a leased, isolated checkout of the recorded commit. Why: the parent retains its own checkout and trusted acceptance checks while Orbit can fence a lost launch across parents. Alternatives: lend the live parent checkout (rejected: the running parent can still write); issue a new lease after a timeout (rejected: a missing response cannot prove the old writer stopped).
