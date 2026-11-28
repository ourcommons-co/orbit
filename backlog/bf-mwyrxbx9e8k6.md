---
id: BF-MWYRXBX9E8K6
title: "Router: preserve activation build identity and validate stored authority text"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Activation never silently truncates a probed build identifier: a version longer than 200 characters is preserved exactly if valid or refused with a build-field diagnostic, and invalid controls or a 4200-character version cannot be persisted. The named regression fails before the fix."
    check:
      command: "node --test --test-name-pattern='activation build identity is preserved or refused' tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "Grant read/write validation rejects tabs and oversized authority references with field-specific diagnostics before returning or recording them; valid identifiers and references are unchanged. A named regression covers both read and write and proves no record is added after refusal."
    check:
      command: "node --test --test-name-pattern='stored authority metadata obeys durable text bounds' tests/router-grants.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: lib/router/grants.mjs }
  outputs:
    - { kind: interface, ref: Exact validated activation build identity, ac: [AC1] }
    - { kind: interface, ref: Validated stored grant authority metadata, ac: [AC2] }
  effects:
    writes: [lib/router/activation.mjs, lib/router/grants.mjs, tests/router-practical.test.mjs, tests/router-grants.test.mjs]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Sibling audit of BF-MWX8KGJICQJU found activationPreview truncates probed build identity to 200 characters and grant recordProblems accepts control characters or unbounded references. Validate authority metadata before recording or copying it; preserve valid values exactly.

## Evidence and scope

`lib/router/activation.mjs:100` uses `stdout.trim().slice(0, 200)` for the build identity later used for boundary qualification and drift checks. `lib/router/grants.mjs:29` checks only type and nonblank text; `recordProblems('qualifications', { ...qual(OPUS), reference: 'ref\tbad' })` returns an empty problem list, whereas `plainData({ ctx: { qualifications: [record] } })` refuses `ctx.qualifications[0].reference`. Other probe copies in requalify.mjs and check-upgrades.mjs should be audited as callers, without broadening this unit beyond the same build-identity contract.

## How and tests that prove it

Follow templates/kinds/bugfix.md. Reproduce the activation truncation and grant acceptance in the named tests before editing runtime code; record one hypothesis, consult the routed design map, and reuse the existing durable character/size rules at the producers. Include failed-read and refused-write cases, exact preservation of valid values, and checks that refused input leaves persisted authority unchanged. Run affected tests and final-head CI; record any further siblings as found work.
