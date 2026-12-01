---
id: BF-MX4OLBGRV02K
title: Choose a Mirror plan default model from its explicit hosted provider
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
    text: A two-field engine with provider mirror and model_provider reflection validates and launches the
      Reflection model with --api reflection. The corresponding OpenRouter two-field engine keeps its existing
      default; an explicit mismatched model/host or unknown host refuses.
    check:
      command: grep -qF 'D5 Mirror defaults match the selected host' tests/mirror-workers.test.mjs && node --test
        tests/mirror-workers.test.mjs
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
      ref: chain/plan-check.mjs
  outputs:
    - kind: path
      ref: chain/plan-check.mjs
      ac:
        - AC1
  effects:
    writes:
      - chain/plan-check.mjs
      - chain/harnesses.mjs
      - tests/mirror-workers.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 98672241, its review and verifier, against the merged contract for EN-MVUIVYPUX0R3. See docs/research/router-d5-results.md for the merge SHA and verdict.

chain/plan-check.mjs:232 resolves an omitted model from the harness-wide OpenRouter default before validating the explicit reflection host at :241.

Root-cause hypothesis before implementation: chain/plan-check.mjs:232 resolves an omitted model from the harness-wide OpenRouter default before validating the explicit reflection host at :241. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 Mirror defaults match the selected host" in tests/mirror-workers.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
