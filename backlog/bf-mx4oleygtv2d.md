---
id: BF-MX4OLEYGTV2D
title: Revalidate current launch authority before reusing a stored Router stage assignment
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Record a stage assignment with a valid launch authority, then revoke that authority while the tuple
      stays qualified and available. Revalidation holds with no predictor call and no executable assignment;
      only a fallback independently authorized by current authority can be used. Missing or stale authority
      cannot become an implicit renewal. Use the current authority store and existing record shapes.
    check:
      command: grep -qF 'D5 stage reuse checks current launch authority' tests/router-assignments.test.mjs && node
        --test tests/router-assignments.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: lib/router/assignments.mjs
  outputs:
    - kind: path
      ref: lib/router/assignments.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/assignments.mjs
      - lib/router/controller.mjs
      - lib/router/eligibility.mjs
      - tests/router-assignments.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 837d233c, its review and verifier, against the merged contract for EN-MVZTVYHNURUE. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/assignments.mjs:59 revalidates only the chosen tuple through route; the merged controller/eligibility have no grant input. A still-qualified tuple can be reused after the launch grant is revoked when the old authorized caller flag remains true.

Root-cause hypothesis before implementation: lib/router/assignments.mjs:59 revalidates only the chosen tuple through route; the merged controller/eligibility have no grant input. A still-qualified tuple can be reused after the launch grant is revoked when the old authorized caller flag remains true. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 stage reuse checks current launch authority" in tests/router-assignments.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
