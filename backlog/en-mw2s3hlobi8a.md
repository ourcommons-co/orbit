---
id: EN-MW2S3HLOBI8A
title: "Router S13: a parent's child request goes through the controller"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - EN-MW2S37ACPR36
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router request --boundary child` builds a child request carrying the parent's identity, the child's harness and mechanism and its `requirements_ref`, with the observed harness build and the recorded boundary qualifications in `ctx`; without a qualified boundary record for that build the decision is `unsupported` and nothing is recorded (T02, T40)."
    check: { command: "node --test tests/router-child-request.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit router child request` decides a child under a parent: a child whose requirements differ from the parent stage gets its own assignment, the decision is recorded before anything launches, one unit is reserved against the parent's grant so two requests racing for the last unit yield one decision and one hold, and the same logical dispatch key asked twice returns the first decision (T13, T37, T40)."
    check: { command: "node --test tests/router-child-request.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "When the chosen configuration is unavailable the request uses a recorded, still-qualified fallback and says so, and with none it writes a hold naming what is missing; a revoked parent, a dependency cycle or a stale accepted input is refused; state survives a restart of the command (T37, T38, T45)."
    check: { command: "node --test tests/router-child-request.test.mjs tests/router-fallback.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md ('The route input', 'Boundaries and child coverage') documents the child boundary flags, `orbit router child request`, what it records and where, and the hold it writes."
    check: { command: "grep -q 'orbit router child' docs/ROUTER.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1c515-d82e-78e0-a0e8-5e25f6c353ea, usage: { input: 124028, cache_read: 2682624, output: 20050 }, context_pct: 31.7 }
---

Slice S13 of the [Router delivery plan](../docs/plans/model-routing.md#s13). Requirements R05, R06, R07, R19, R20; tests T02, T13, T37, T38, T40, T45 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

A parent's request for a child never reaches the controller. `orbit router request` refuses any boundary but `manual`
and `headless` (`ROOT_BOUNDARIES` in ops/router.mjs). The library accepts `child` (`BOUNDARIES` and `boundaryCheck` in
lib/router/eligibility.mjs; `own-assignment-required` in lib/router/assignments.mjs), but `routeInput` sets neither
`request.child`, `requirements_ref`, `ctx.builds` nor `ctx.boundaryQualifications`. The parts a child needs exist and
only tests call them: `DispatchController` (lib/router/dispatch-keys.mjs), `Allowance` and `withReservation`
(lib/router/reservations.mjs), `launchGuard`, `validFallback` and `tupleHash` (lib/router/fallback.mjs), and
`failurePacket` (lib/router/supervisor.mjs).

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

This slice connects them, up to the recorded decision. It launches nothing: S14 applies the decision to a Claude
native child and S15 to an Orbit-managed child.

Scope:

- Lift the root-only check for a child request and carry the parent's identity, `request.child` and
  `requirements_ref`. Read the observed build of each harness the way the `fixture-client` inventories do, and the
  boundary qualification records from S10's store.
- `orbit router child request`: build the input, decide through `stageRoute` and `route` for the child's own stage,
  record the assignment (`writePlan('revise')`), reserve against the parent's grant, register the logical dispatch
  key, and validate with `launchGuard`. Its output is the child's decision with its key, reservation and tuple hash,
  or a hold.
- Persist the `DispatchController` state and the allowance where a restart finds them, with the private modes
  lib/router/gates.mjs uses.
- The parent's grant: use the limits a launch already has (the subagent cap and depth a BATCH plan or launch sets) as
  the hard grant, one unit a child, unless the task finds an explicit grant to read; record the choice as a decision.
- In `fixed` mode a child request changes nothing and says so.

Boundaries this task keeps: a parent may ask for a child and the controller chooses its configuration; no agent picks
its own model. When a parent should or must delegate is not decided here (the amendment's item 7).

Tests that prove it: tests/router-child-request.test.mjs runs both commands as child processes over a scratch project
with a durable plan, a temporary HOME and granted fixture records, asserting the files written, the printed decision
and the exit codes; the race, restart and refusal cases are named tests.

Gate: G1 per surface, from the boundary qualification record. Rollback: `router.mode` `fixed`, or revert.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Practical-routing amendment (2026-11-09)

Apply the same versioned practical decision interface to every permitted child of an unattended parent. Retain persisted dispatch keys, parent grants, per-child characterization, qualification and atomic reservations.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Implementation decisions and evidence

Agent decision (2026-11-10, yolo): Reuse the launcher's persisted parent cap and depth as the hard grant, reserving one unit per child decision. Why: the existing authorized launch already supplies an explicit grant and atomic allowance. Alternatives: infer a grant from task prose (rejected: prose grants no launch authority); introduce a separate unlimited child budget (rejected: it expands the parent's authority).

Agent decision (2026-11-10, yolo): Make `request --boundary child` a read-only input builder and keep decision recording in `child request`. Why: this preserves the request/context interface shared by unattended work and gives each child its own characterized stage. Alternatives: retain the builder's existing decision side effect (rejected: it contradicts the route-input contract); add another child command (rejected: it duplicates the two existing interfaces).

Local criteria AC1–AC4 pass with subprocess evidence for both commands, race, restart, qualified fallback, fallback withdrawal, stale accepted input, fixed mode and malformed requests. AC5 remains unmarked pending final-head `ci-ok`; DONE proposes closure conditional on that evidence and landing. No production activation or native compatibility qualification is claimed.
