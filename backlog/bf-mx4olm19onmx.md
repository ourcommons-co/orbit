---
id: BF-MX4OLM19ONMX
title: Require the selected child harness to match its qualified Router boundary
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6-astra, harness: codex, session: 01a231e3-adff-7873-b4c6-584dc6a7f739, usage: { input: 62179, cache_read: 424064, output: 5145 }, context_pct: 29.8 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet dc916bb7, its review and verifier, against the merged contract for EN-MVZTVY7P16U3. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/eligibility.mjs boundaryCheck qualifies request.child.harness but eligibility does not restrict candidate harnesses. The verifier selects Codex through a qualified Claude-native child boundary.

Root-cause hypothesis before implementation: lib/router/eligibility.mjs boundaryCheck qualifies request.child.harness but eligibility does not restrict candidate harnesses. The verifier selects Codex through a qualified Claude-native child boundary. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 child selection matches the qualified harness" in tests/router-eligibility.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Reproduction and cause

Before runtime edits, on parent d6cf099324e3ae062853bfa15bca432a2cf9cfdc,
`node --test --test-name-pattern='D5 child selection matches the qualified harness' tests/router-eligibility.test.mjs`
exited 1. The single-candidate, operator-lock, model-only-lock, predictor and plan-unit cases returned selected
instead of unsupported; the recorded binding returned reused. The predictor also received the Codex candidate.
The real exported route function ran in a fixture repository with a temporary HOME and a local stub predictor.

Hypothesis confirmed before implementation: eligibility.mjs:83 qualifies only the declared child harness and
eligibility.mjs:167 begins checking candidates without comparing that harness. controller.mjs:76,82,93,126 then
select or reuse those eligible configurations. A refusal before selection, or absence of Codex from the predictor
input, would have refuted this hypothesis; the observed selections and predictor input confirm it.

## Agent decisions

Agent decision (2026-12-02, yolo): filter child candidates by the declared qualified harness and report mismatched selections as unsupported with unsupported coverage. Why: this enforces the existing boundary contract before prediction and preserves exact mechanism/build qualification. Alternatives: validate only after selection (rejected: the predictor would still score unsupported candidates); qualify the proposed harness implicitly (rejected: a different harness is outside the declared child boundary).

The fix shares the harness comparison between eligibility and the controller's refusal paths. Plan units inherit
the request's boundary so their per-unit eligibility cannot discard it. Native/managed and build checks remain
in boundaryCheck. Regression controls cover matching Claude and managed Codex, unavailable matching capacity,
and a separately qualified Codex harness that still cannot substitute for the declared Claude boundary.

## Found work

Reviewed sibling selection/revalidation paths in assignments.mjs, children.mjs, practical.mjs, fallback.mjs and
launch-site.mjs. Assignment and child revalidation use route; childRouteInput already filters candidates by
spec.harness; bounded fallback requires membership in the eligible set. Binding and plan-unit paths inside the
same controller reproduce this invariant violation and are covered by this fix. No additional independent defect
was established and no new task was minted.

## Validation and closure

The named regression failed on the unchanged parent and passed after the fix. AC1 is verified locally; AC2's
command remains unchanged and its local mark stays unset. Closure is proposed conditional on final-head ci-ok
and merge, with CI evidence recorded in the pull request rather than an evidence-only commit.
