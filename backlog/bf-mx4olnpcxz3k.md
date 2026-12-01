---
id: BF-MX4OLNPCXZ3K
title: Keep a child with different or unknown requirements out of its parent stage assignment
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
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
    text: A child with different requirements is refused for parent-stage reuse both before and after the parent
      has an assignment; omitted requirements do not count as matching. The refusal produces no parent-stage
      record and no predictor call. A child explicitly bound to its own matching stage can select and reuse
      normally.
    check:
      command: grep -qF 'D5 child requirements need an explicit matching stage' tests/router-assignments.test.mjs &&
        node --test tests/router-assignments.test.mjs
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
      - tests/router-assignments.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 837d233c, its review and verifier, against the merged contract for EN-MVZTVYHNURUE. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/assignments.mjs:43 requires both latest and a defined child requirements_ref before checking mismatch. An unassigned parent stage can therefore record the child choice under the parent requirements; a child omitting requirements can inherit an assigned stage.

Root-cause hypothesis before implementation: lib/router/assignments.mjs:43 requires both latest and a defined child requirements_ref before checking mismatch. An unassigned parent stage can therefore record the child choice under the parent requirements; a child omitting requirements can inherit an assigned stage. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 child requirements need an explicit matching stage" in tests/router-assignments.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
