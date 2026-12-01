---
id: BF-MX4OLGPW8CFH
title: Withhold deleted and retired Router assignments from actionable resolution results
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
    text: After recording a valid assignment, deleting the stage or retiring its plan returns held with assignment
      null, record null and no actionable requested profile or references. The durable history remains
      unchanged and available for explicit audit. A live valid stage still reuses normally with no predictor
      call.
    check:
      command: grep -qF 'D5 invalidated stages expose no actionable assignment' tests/router-assignments.test.mjs &&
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
  consequence: low
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 837d233c, its review and verifier, against the merged contract for EN-MVZTVYHNURUE. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/assignments.mjs:37 defaults assignment to latest; the invalidated branch at :39 returns held with that full historical record despite promising to withhold its references.

Root-cause hypothesis before implementation: lib/router/assignments.mjs:37 defaults assignment to latest; the invalidated branch at :39 returns held with that full historical record despite promising to withhold its references. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 invalidated stages expose no actionable assignment" in tests/router-assignments.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
