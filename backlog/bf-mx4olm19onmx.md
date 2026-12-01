---
id: BF-MX4OLM19ONMX
title: Require the selected child harness to match its qualified Router boundary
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
    text: A child request with only a Claude-native boundary qualification cannot select a Codex tuple through a
      single candidate, lock or predictor. It reports unsupported without claiming covered execution. A
      matching qualified Claude child remains supported; native and managed mechanisms keep distinct
      qualifications.
    check:
      command: grep -qF 'D5 child selection matches the qualified harness' tests/router-eligibility.test.mjs && node
        --test tests/router-eligibility.test.mjs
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
      - lib/router/controller.mjs
      - tests/router-eligibility.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet dc916bb7, its review and verifier, against the merged contract for EN-MVZTVY7P16U3. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/eligibility.mjs boundaryCheck qualifies request.child.harness but eligibility does not restrict candidate harnesses. The verifier selects Codex through a qualified Claude-native child boundary.

Root-cause hypothesis before implementation: lib/router/eligibility.mjs boundaryCheck qualifies request.child.harness but eligibility does not restrict candidate harnesses. The verifier selects Codex through a qualified Claude-native child boundary. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 child selection matches the qualified harness" in tests/router-eligibility.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
