---
id: EN-MVZTW0UVHSW5
title: "Router S8: data-handling boundary and drift invalidation"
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
    text: "A decision-only service asking for disallowed fields gets nothing and prediction abstains visibly (T27); task or predictor text claiming authority stays data (T28); a changed alias, harness or effort semantics invalidates affected automatic eligibility pending requalification (T29); retirement excludes a configuration from new selection while historical outcomes stay queryable (T30)."
    check: { command: "node --test tests/router-data-boundary.test.mjs tests/router-drift.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md describes the data boundary and drift invalidation."
    check: { command: "grep -q 'drift' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 50.11195, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 885, cache_creation: 680610, cache_read: 186431151, output: 368865 } }
---

Slice S8 of the [Router delivery plan](../docs/plans/model-routing.md#s8). Requirements R14, R15; proposed tests T27–T30 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Pins builds by version and executable hash, as the probe protocol does.

Gate: G1; G7 monitors drift after activation. Rollback: Revert.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/data-boundary.mjs` (`predictorInput`, `predictorChoice`, `boundedPredictor`, `trustedLabel`) and
`lib/router/drift.mjs` (`driftCheck`, `retirement`, `forSelection`, `historyFor`), documented in docs/ROUTER.md,
"Data boundary and drift". Both feed S1's `route` through its existing context (`predictor`, `qualifications`,
`roster`), so no controller change was needed.

Agent decision (2026-11-03, yolo): treat an unobserved pinned value as drift. Why: a qualification pinned to a build cannot be shown still to hold when the build is unknown, and the baseline forbids inheriting stale eligibility. Alternatives: ignore unobserved fields (rejected: a missing observation would keep stale eligibility); refuse records without pins (rejected: existing records carry none, and S3 adds pins when it writes them).

Lesson: none.
