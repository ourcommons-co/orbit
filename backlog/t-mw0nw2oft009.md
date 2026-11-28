---
id: T-MW0NW2OFT009
title: Keep a binding's stage assignment current when another binding records a decision on the same step
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A plan carrying two bindings, each with its own recorded decision on the same step, reports needs_revalidation for each binding after the other records (routingState reads the latest decision for that binding), and resolveStage reuses each binding's choice with no predictor call."
    check: { command: "node --test tests/durable-plan-store.test.mjs tests/router-assignments.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1a3e6-b964-71e3-98bd-a641e0b2d063, usage: { input: 57127, cache_read: 787072, output: 5072 } }
---

Found during EN-MVZ2GQPWX1P7. `routingState(plan, stepId, binding)` in lib/durable-plan.mjs takes the step's latest
decision across every binding (`findLast(x => x.step_id === stepId)`) and only then compares its binding. So when a
second binding attached to the same plan records a decision on a step, the first binding's state becomes
`unassigned`, and its next dispatch selects again (the predictor runs), which the operator's persistence requirement
forbids. `stageHistory` already filters by binding; routingState should too.

Tests that prove it: write a plan with two bindings, record a decision for each on `build` (one after the other),
then resolve each binding with a predictor that throws: both reuse their own choice and write nothing.

## Investigation

Before changing production code, ran `node --test --test-name-pattern='two bindings' tests/durable-plan-store.test.mjs tests/router-assignments.test.mjs`
against the dispatched parent with only the new tests added: exit 1, both tests failed. The store test got
`unassigned` instead of `needs_revalidation`; the router test threw `the predictor was consulted` through
`resolveStage`'s unassigned/select branch (`lib/router/assignments.mjs:54`).

Root-cause hypothesis (before fix): `lib/durable-plan.mjs:161-162` finds the latest decision for the step globally,
then rejects it if its binding differs. This hides an earlier current decision for the requested binding.
Filtering by both step and optional binding inside `findLast` should restore revalidation, while preserving
unscoped lookup and stale-decision detection. Confirmation: both regressions pass without predictor calls after
that change; refutation: either still reports unassigned or consults the predictor.

Confirmed on parent `387ce6728ec4e5564a5e7c7eef48bf76ac3689f9`: the two-line production change makes
both regressions pass. AC1's command passed all 23 tests. Coverage also checks unscoped reads, foreign bindings,
per-binding stale intent, holding an ineligible earlier choice, null revise records and unchanged persisted bytes.
The fix moves the existing binding equality check into the lookup predicate, so another binding cannot hide
the requested binding's latest decision. No schema or decision numbering changes are needed.

Sibling search: `stageHistory` and dispatch's `latestRevision` already scope history; the store's revise lookup
intentionally numbers decisions globally per step, and observations intentionally project an unscoped view.
Claude's `routingLines` uses the same unscoped assignment pattern in a bound capsule: captured separately as
T-MW1D751YTNAU, "Scope restored routing references to the capsule binding".

Agent decision (2026-11-04, yolo): Keep the fix in routingState and mint the bound-capsule sibling separately. Why: the assigned regression needs only the binding predicate change, while capsule receipt matching needs independent coverage. Alternatives: change both in this task (rejected: expands the assigned scope); ignore the capsule mismatch (rejected: leaves confirmed found work untracked).

Design map: searched project incidents first, then testing-and-verification, code-design-and-refactoring and
reliability-and-operations with the task's session ID. Applied SDAE-01-PRODUCTION_THINKING_OVER_PROTOTYPE to
the written hypothesis and requirement-based regressions. No fitting project, code-design or reliability
directive found. Exact queries and verdicts are recorded in the PR body.

Lesson: none; the violated persistence invariant is captured by regression tests.
