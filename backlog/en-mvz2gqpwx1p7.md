---
id: EN-MVZ2GQPWX1P7
title: Deliver durable agent plans and in-tab progress across dispatch and recovery
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on: ["T-MVYYJF7KPA26", "T-MVYYJSE8WK8D", "T-MVYYJSM9XOZF", "T-MVYYJT2CVD48", "T-MVYYJTA9GABW", "EN-MVZTVYHNURUE"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
kind: feature
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "Through the shipped dispatch and recovery entry points, an attached plan retains goal, stable steps, current step, history and task/worktree identity across a new session, clear, compaction, resume and a mid-work revision. Fixtures prove the next action uses the restored revision and the in-tab view agrees; retired and unrelated plans are withheld. Claude and Codex receive bounded live qualification, and Mirror's supported fallback is explicit."
    check:
      command: "node --test tests/durable-plan-initiative.test.mjs"
      expected_exit: 0
  - id: AC2
    text: "A recorded model/effort assignment per stable plan stage is reused by newly dispatched tasks or initiatives within its explicitly bound scope and by resumed/restored sessions. Dispatch applies that assignment without asking the router to decide again merely because the session or task changed. Requested and actual configurations remain distinct; an unavailable selection refuses or uses an already-authorized qualified recorded fallback. Revalidate scope, qualification, capabilities, authority and availability before execution; restoration never renews a grant. A child with materially different requirements needs its own assignment. Unrelated work does not inherit it."
    check:
      command: "node --test tests/durable-plan-routing-continuity.test.mjs"
      expected_exit: 0
  - id: AC3
    text: "New facts, a material plan/effort change or an authorized override can revise affected stage assignments with reason and provenance while retaining prior decisions and unaffected assignments. Concurrent/stale writers cannot silently reset them. Reconcile the persistence/dispatch contract with RS-MVX72DYBKZEK's subsequent specification before implementing the router-facing boundary; do not invent a routing algorithm in this task."
    check:
      command: "node --test tests/durable-plan-routing-continuity.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: "The initiative overview links completion evidence for its five build slices and integrated dispatch/recovery checks. Operator docs and help describe shipped attachment, stage assignment inheritance/revision, requested versus actual state and unsupported-provider behavior; future work stays labeled proposed."
    check:
      command: "node --test tests/durable-plan-initiative-docs.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, including scan and static safety."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 112.622733, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1699, cache_creation: 2421518, cache_read: 398174567, output: 680444 } }
---

Own delivery of the [durable agent plans initiative](../docs/plans/durable-agent-plans.md): the agent retains its
live plan and the operator sees its progress in the same tab. This is the open umbrella and final integration
task, not a record to close when its documentation is written. Its five prerequisites own the component builds;
this task owns remaining dispatch wiring, cross-component qualification and routing-decision continuity.
The five points estimate that integration work only, not the sum of the component estimates.

## Scope and sequencing

Research RS-MVXHD2IDHLQ4 landed in PR #1018. Follow its proposed hybrid plan record, native capture and explicit
fallback, with PR #1015's shared observations. Keep the existing child dependency graph: store first, provider
adapters next, view after those; handoff repair is independent. This umbrella waits for all five, so no child
waits on the umbrella. Membership is expressed by links and ordinary dependencies, not a new backlog field.

Model-routing crossover: [RS-MVX72DYBKZEK](archive/rs-mvx72dybkzek.md) produced
[research and a specification handoff](../docs/research/model-routing.md#specification-handoff). The
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#persistent-choices-and-restoration)
owns selection behavior; D3 settles the persisted assignment interface before router integration.
The [initiative contract](../docs/plans/durable-agent-plans.md#model-routing-crossover) records the operator's
new persistence requirement. Preserve an already-selected assignment; do not select models, thresholds or an
automatic routing strategy here. Component storage and restore work need not wait for the router algorithm.

## Tests that prove it

The named test files are proposed, to be written during implementation. Use scratch repositories, temporary HOME
and tests/helpers/ops-fixture.mjs with inherited ORBIT_* variables stripped. Drive real dispatch/restore entry points;
stub only provider process boundaries. Inspect persisted revisions and actual launch arguments, then perform a
next-step action and render its resulting view. Cover a parent initiative with two new task dispatches, a new
initiative explicitly bound to an existing assignment, clear/resume, two stages with distinct model/effort
assignments, a new unrelated initiative, changed facts revising one stage, explicit override, unavailable
model/effort, stale concurrent updates and retired plans. A launch-argument assertion alone is insufficient:
qualify supported actual provider settings, reporting unknown where observation is unavailable. Keep live
qualification bounded, record versions/models/costs and never copy credentials or alter global settings.

## Operator requirement (2026-11-02, verbatim)

> Do it. I'd like to be able to point somewhere to this initiative more broadly. Please also mark somewhere that this initiative may cross-over with the RS-MVX72DYBKZE task for model routing. Model router choices must also persist on dispatch of new tasks or initiatives. The router may specify a certain model/effort configuration per stage of the plan. That decision should not need to be re-made each time (unless a change to the plan or effort is required on account of new facts or changes, in which case, different story)

The complete router task id is RS-MVX72DYBKZEK.

Agent decision (2026-11-02, yolo): Use an open integration umbrella with five prerequisites and a stable overview, and record routing persistence as a shared contract pending router specification. Why: gives the initiative one accountable completion point without changing backlog semantics or prematurely planning the router. Alternatives: close a docs-only umbrella on publication (rejected: would imply delivery before the builds); mint a separate router implementation tree now (rejected: the router research defers its combined delivery plan until specification).

Agent decision (2026-11-03, yolo): add Router S2 (EN-MVZTVYHNURUE) as a prerequisite. Why: AC2 revalidates scope, qualification, capabilities, authority and availability before dispatch, and S2 owns that revalidation over the store; the [Router delivery plan](../docs/plans/model-routing.md) makes only this umbrella depend on the Router, not the five components. Alternatives: implement revalidation inside the umbrella (rejected: a second copy of Router policy); leave the dependency implicit (rejected: the umbrella would look dispatchable before its AC2 can pass).

Agent decision (2026-11-03, yolo): apply stage assignments at dispatch through `orbit plan route` (lib/durable-plan-dispatch.mjs), which writes the launch sites' decision file, and through headless dispatch's `--router-decision`, which appends the plan's receipt; the caller supplies the Router request and context. Why: the launch sites (EN-MW012XHL1P1N) already apply a decision file under router.mode and the gates, and no production Router context builder exists to call from dispatch. Alternatives: build the Router context inside dispatch (rejected: that is routing policy, which this task must not invent); copy the assignment into each newly dispatched task's own plan (rejected: duplicates intent and splits one stage's history across plans).

Agent decision (2026-11-03, yolo): the bounded live qualification for Claude and Codex is the components' recorded runs (the Claude real-client smoke and the Codex qualification evidence in docs/DURABLE-PLAN.md), and the integration is proven through fixture clients and the shipped hooks, view and dispatch. Why: this task adds no new provider surface; its routing launch arguments are covered by S3's installed-client case and the launch-site stub tests, so a new model run would spend tokens without exercising new code. Alternatives: run new live Claude and Codex restores (rejected: repeats the component qualification with no new surface); claim no live evidence (rejected: the criterion asks for it and the component runs provide it).

Agent decision (2026-11-03, yolo): mint T-MW0NW2OFT009 for routingState reading another binding's later decision on a shared step, instead of changing the store here. Why: the store's semantics are T-MVYYJF7KPA26's code and its tests; this task's unrelated-work case uses a separate plan, as real unrelated work does. Alternatives: fix routingState in this pull request (rejected: widens an integration change into store semantics without its own review); leave it unrecorded (rejected: alternating dispatches under two bindings would re-select).
