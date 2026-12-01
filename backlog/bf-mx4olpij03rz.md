---
id: BF-MX4OLPIJ03RZ
title: Refuse a fresh Router handout of an IN_PROGRESS task without a continuation binding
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
    text: An IN_PROGRESS task with no verified caller continuation binding/ownership refuses at handout before
      eligibility or predictor spend, consistently with handOut. Preserve a verified continuation of the same
      work and fresh routing of a free TODO task; do not treat an empty holds list as continuation authority.
    check:
      command: grep -qF 'D5 fresh routing cannot reclaim an in-progress task' tests/router-eligibility.test.mjs &&
        node --test tests/router-eligibility.test.mjs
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
      ref: lib/router/eligibility.mjs
  outputs:
    - kind: path
      ref: lib/router/eligibility.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/eligibility.mjs
      - tests/router-eligibility.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet dc916bb7, its review and verifier, against the merged contract for EN-MVZTVY7P16U3. See docs/research/router-d5-results.md for the merge SHA and verdict.

The verifier additionally compares ops/hand_out.mjs handOut(task({status: IN_PROGRESS})) with route over the same task and no holds or binding. Router handoutReasons admits TODO and IN_PROGRESS alike; the established handout rule refuses the latter for a fresh launch.

Root-cause hypothesis before implementation: The verifier additionally compares ops/hand_out.mjs handOut(task({status: IN_PROGRESS})) with route over the same task and no holds or binding. Router handoutReasons admits TODO and IN_PROGRESS alike; the established handout rule refuses the latter for a fresh launch. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 fresh routing cannot reclaim an in-progress task" in tests/router-eligibility.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
