# Durable agent plans and in-tab progress

[Documentation index](../README.md)

**Initiative tracker: [EN-MVZ2GQPWX1P7](../../backlog/en-mvz2gqpwx1p7.md).** Use this page as the stable
reference for the initiative. The tracker stays open until the component work and integrated qualification
are complete. The [canonical store and explicit CLI](../DURABLE-PLAN.md) now define the version 1 foundation.
The [Claude adapter](../DURABLE-PLAN.md#claude-code-adapter) now captures and restores in Claude Code.
The [Codex adapter](../DURABLE-PLAN.md#codex-adapter) now qualifies project hooks and captures/restores native
arrays with an explicit CLI fallback. The [in-tab view](../OPS-MENU.md#plan-the-agent-tabs-durable-plan) now shows
the plan through shared observations. [Dispatch application](../DURABLE-PLAN.md#dispatch-application) now carries a
recorded stage assignment into new dispatches and their receipts.

## Outcome

The agent always knows its live plan: goal, completed steps, current step, remaining work and revisions survive
context loss and session changes. In that agent's own tab the operator sees the same state, worktree and branch,
task ids, PR and check state. A plan change updates the record and view without making a fixed “X of N” misleading.
The plan has explicit ownership, attachment and retirement; a completed or unrelated plan must not reappear.

[Research RS-MVXHD2IDHLQ4](../research/durable-plan.md) and PR #1018
provide the evidence and ranked recommendation. The recommended hybrid uses one authoritative versioned plan per
worktree, successful native checklist capture where supported, and an explicit agent-maintained fallback.
Claude and Codex are the primary targets; Mirror needs an honest explicit fallback. Native Codex `/goal`
remains separately authorized thread state. The view reuses PR #1015's shared observer. Handoff retains its
one-shot narrative role and receives separate diagnostic repairs.

## Delivery map

Membership lives in the backlog, not here: the umbrella's `depends_on` names the five component tasks, and each
member's own file holds its state and acceptance evidence. Render the map on demand, with each member's current
status, points and prerequisites:

```bash
ops/backlog_cli.mjs delivery-map EN-MVZ2GQPWX1P7        # the members of the initiative tracker, live
```

[EN-MVZ2GQPWX1P7](../../backlog/en-mvz2gqpwx1p7.md) is the one file to edit when a member is added; closing a
member edits only that member's file (backlog/README.md, "delivery-map"). This page holds no status snapshot. The
components own the store ([version 1 contract](../DURABLE-PLAN.md)), the Claude and Codex adapters, the in-tab
view and the handoff repair; `depends_on` on each expresses real delivery prerequisites, not a new backlog
hierarchy field or an executable program.

The umbrella owns final integration: remaining dispatch wiring, cross-component recovery qualification and
the routing continuity acceptance criteria. Completing all five components is necessary but does not alone
close the initiative.

## Model-routing crossover

The [Router design baseline](../superpowers/specs/2026-11-02-model-routing-design.md#persistent-choices-and-restoration)
is authoritative for selection behavior and the shared persistence contract. Related research is
[RS-MVX72DYBKZEK](../../backlog/archive/rs-mvx72dybkzek.md). This initiative preserves and carries assignments;
it does not choose a routing algorithm or activate routing.

The operator's 2026-11-02 requirement is reconciled as three operations: **select** for new work without an
applicable assignment; **revalidate** scope, qualification, capabilities, authority and availability before
execution; **revise** affected assignments for material new facts, changed requirements or an authorized override,
retaining prior revisions and unaffected assignments. Dispatch, restoration and checklist progress alone never
invoke suitability prediction again.

Inheritance requires an explicit task/initiative and stable stage binding. A child with materially different
requirements needs its own assignment; unrelated work cannot inherit a machine-wide sticky setting. Unavailable
assignments hold visibly or use an already-authorized qualified fallback with a separate execution receipt.
Stored intent never renews a grant. Requested versus applied settings, unknowns, mismatch and actionable holds
remain inspectable through shared observations; restore/view code never mutates global provider settings or `/goal`.

Storage belongs to T-MVYYJF7KPA26, boundary preservation to the adapters, visibility to the view, and dispatch
application plus end-to-end qualification to EN-MVZ2GQPWX1P7. Settle the D3 interface before committing routing
fields; each foundation retains its own acceptance and closure. Core plan work can proceed independently of
selection policy, and component completion alone cannot close the umbrella.

## Completion evidence

The umbrella's criteria require action-level restore evidence, current in-tab state, stage-specific routing
continuity through new dispatches, explicit revision/failure behavior and final-head CI evidence. Merely writing
a plan file, printing a hook health line or passing all component tests does not establish integrated delivery.
Each slice's evidence is linked below; the umbrella's tests drive the components together.

| Slice | Landed | Evidence |
| --- | --- | --- |
| Store and CLI ([T-MVYYJF7KPA26](../../backlog/archive/t-mvyyjf7kpa26.md)) | #1022 | `tests/durable-plan-store.test.mjs`, `tests/durable-plan-cli.test.mjs` |
| Claude adapter ([T-MVYYJSE8WK8D](../../backlog/archive/t-mvyyjse8wk8d.md)) | #1033 | `tests/durable-plan-claude-restore.test.mjs`; bounded live qualification: [real-client smoke](../DURABLE-PLAN.md#real-client-smoke) |
| Codex adapter ([T-MVYYJSM9XOZF](../../backlog/t-mvyyjsm9xozf.md)) | #1053 | `tests/durable-plan-codex.test.mjs`; bounded live qualification: [Codex qualification evidence](../DURABLE-PLAN.md#codex-qualification-evidence) |
| In-tab view ([T-MVYYJT2CVD48](../../backlog/t-mvyyjt2cvd48.md)) | #1058 | `tests/durable-plan-view.test.mjs`, `tests/durable-plan-tab.test.mjs` |
| Handoff repair ([T-MVYYJTA9GABW](../../backlog/archive/t-mvyyjta9gabw.md)) | #1026 | `tests/handoff-delivery.test.mjs`, `tests/handoff-diagnostics.test.mjs` |
| Integration ([EN-MVZ2GQPWX1P7](../../backlog/en-mvz2gqpwx1p7.md)) | this tracker's pull request | `tests/durable-plan-initiative.test.mjs` (restore, revision, next action and view together), `tests/durable-plan-routing-continuity.test.mjs` (dispatch application) |

Mirror has no native plan capture: its supported path is the explicit `orbit plan` CLI fallback
([trust boundary and disabled-provider fallback](../DURABLE-PLAN.md#trust-boundary-and-disabled-provider-fallback)),
and no routed launch adapter, so a routed Mirror launch is refused. Routing stays inactive until the router mode and
gate evidence allow it ([Router gates](model-routing.md#gates-and-activation)); that activation is future work.
