---
id: T-MW4MLM2IOHZU
title: Complete phase routing after qualified native and recovery acceptance
type: T
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW4MLL07Q5K1
  - T-MW4MLL4CUE1K
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A launch is routed by its phase: a launch that repairs CI records the fix-ci phase at the boundary and may take a different route from the implement launch, which keeps its own. The test 'a fix-ci launch records its phase at the boundary, and implement keeps its route' in tests/router-launch-record.test.mjs proves it."
    check:
      command: "grep -q 'a fix-ci launch records its phase at the boundary' tests/router-launch-record.test.mjs && node --test tests/router-launch-record.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Repair follows the worker's reported confidence: on a first red, a confidence of 70 or more continues the same session, and a lower, missing or repeated one goes to qualified recovery; an outage, an exhausted budget and a crashed recovery each end in a recorded state, not a loop. The test 'confidence of 70 or more on a first red continues the same session' in tests/drain-report-back.test.mjs proves the cases."
    check:
      command: "grep -q 'confidence of 70 or more on a first red continues the same session' tests/drain-report-back.test.mjs && node --test tests/drain-report-back.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: docs-updated
    text: "docs/ROUTER.md has a 'Phase routing' section saying what each phase routes to and how repair uses confidence; docs/plans/target-rollout.md records the evidence; changelog.d/t-mw4mlm2iohzu.md says what the next orbit update changes. Existing automatic routing stays enabled, and no qualification or grant is invented."
    check:
      command: "grep -q '^## Phase routing' docs/ROUTER.md && test -f changelog.d/t-mw4mlm2iohzu.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/launch-log.mjs }
    - { kind: path, ref: lib/router/attempts.mjs }
    - { kind: path, ref: lib/router/recovery.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: doc, ref: docs/ROUTER.md }
  outputs:
    - { kind: path, ref: lib/router/launch-log.mjs, ac: [AC1] }
    - { kind: path, ref: lib/router/attempts.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC3] }
  effects:
    writes: [lib/router/launch-log.mjs, lib/router/attempts.mjs, lib/router/dispatch.mjs, ops/drain.mjs, tests/router-launch-record.test.mjs, tests/drain-report-back.test.mjs, docs/ROUTER.md, docs/plans/target-rollout.md, changelog.d/t-mw4mlm2iohzu.md]
    changes: [run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

## Review note (2026-11-27, checked at the head after #1580)

This task stays DEFERRED: the review changes no status, and the operator moves it to TODO when its trigger
holds. The trigger below is unchanged, word for word. The task had no kind and no criteria; it now has both, and
a spec block.

Where things stand: lib/router/launch-log.mjs says "Every site launches a task's implementer today", so no launch
is routed by phase. Read-only native children do run under writable parents (the Router remediation,
EN-MWIJUK8KQQ50, whose members are all DONE). Recovery is one stronger successor and two attempts, under the
activation's exception. A worker's confidence is recorded (ops/drain.mjs) and nothing acts on it.

The trigger's clauses: bounded native execution is partly met; "existing automatic routing remains enabled" holds
(Orbit's `router.mode` is automatic and the activation is current); confidence-aware repair and phase-boundary
routing are not built, and are what AC1 and AC2 ask for. Outage, exhausted budget and recovery-crash tests are not
shown either way.

All three checks fail today. lib/router/ is on the Router's high severity list: `consequence: high`,
`complexity: consequential`. Points: 5. Files this task creates: changelog.d/t-mw4mlm2iohzu.md.

Trigger (operator rollout decision, 2026-11-09): Existing qualified routes and grants pass bounded native execution, confidence-aware repair, phase-boundary routing, outage, exhausted budget and recovery-crash tests. Existing automatic routing remains enabled; no qualification or grant is fabricated.

No calendar delay or minimum production sample blocks activation. Use contract tests, available historical replay,
fault injection and bounded native integration. Keep research measurements as post-activation evaluation goals;
never label missing evidence as passing. Track implementation, functional verification, effective enablement and
operational observation separately in [the rollout checklist](../docs/plans/target-rollout.md).

Original evaluation goal (preserved, no longer an activation prerequisite):

Trigger: ~100 tagged launches; leave-one-out kNN AUROC > 0.7 on pass/fail per route; confidence AUROC > 0.75 against outcome. Pass after four weeks: ≤70% of incumbent cost at ≥95% of its pass rate. Routes change only at phase boundaries. §7 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).
