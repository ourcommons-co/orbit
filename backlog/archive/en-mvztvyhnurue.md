---
id: EN-MVZTVYHNURUE
title: "Router S2: persisted stage assignments with select, revalidate and revise"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: ["EN-MVZTVY7P16U3"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Against the shipped durable-plan store (routing extension v1), a recorded stage assignment is reused through rename/reorder/progress and whole-array replacement with zero predictor calls; deleted or ambiguous mappings and stale revisions are withheld; a material requirements change revises only the affected stage and keeps history (T39); an explicitly bound new task or initiative reuses it, a child with different requirements needs its own, and clear/compact/resume with a revoked qualification or grant or an unavailable tuple holds or uses only an authorized recorded fallback (T40)."
    check: { command: "node --test tests/router-assignments.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DURABLE-PLAN.md and docs/ROUTER.md describe select/revalidate/revise over the stored extension, without new store fields."
    check: { command: "grep -q 'revalidate' docs/ROUTER.md && grep -q 'revalidate' docs/DURABLE-PLAN.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 47.321893, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 855, cache_creation: 651317, cache_read: 175926787, output: 346129 } }
---

Slice S2 of the [Router delivery plan](../docs/plans/model-routing.md#s2). Requirements R19; proposed tests T39, T40 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Consumes `lib/durable-plan-store.mjs` (T-MVYYJF7KPA26, done); adds no store. Exposes the revalidation call EN-MVZ2GQPWX1P7 applies at dispatch.

Gate: G1. Rollback: Revert; stored extension data is untouched and stays readable.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/assignments.mjs` adds `resolveStage`, `stageHistory` and `assignmentRecord` over the shipped store's
routing extension v1, reusing S1's `route` for every decision; docs/ROUTER.md, "Persisted assignments", has the
state → operation table. No store field is added. One compatibility fix was needed: the store's profile validator
rejected Orbit's own roster ids (`claude-opus-5-5[1m]`) because its token rule excludes brackets; `model` now
accepts a bracketed suffix while provider and effort keep the token rule (tests/durable-plan-store.test.mjs pins
both directions).

Agent decision (2026-11-03, yolo): widen only the profile `model` check to allow brackets rather than store a mapped id. Why: assignments must name the roster id exactly so S1's eligibility and S3's launch use the same string. Alternatives: encode the suffix as a separate field (rejected: a new store field, which this slice may not add); strip the suffix (rejected: `[1m]` selects a different context window).

Lesson: none.
