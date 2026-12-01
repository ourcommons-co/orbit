---
id: BF-MX4DKULVG5DN
title: Close test-selection gaps confirmed by the first execution measurement
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on:
  - T-MW1GF6V6T2MA
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: The measured transitive executors listed in Evidence are selected for
      module-only changes, including paths beyond static discovery depth four. A
      named regression fails before the fix and passes after it; existing
      no-extra-map policy is preserved.
    check:
      command: grep -qF 'measured transitive executors are selected beyond depth four'
        tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs
        tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "Suite bootstrap dependencies are represented explicitly in selection:
      changes to chain/base-verdict.mjs and plugin/lib/config.mjs select
      tests/backlog-map.test.mjs, which fails under the real audit preload when
      either module is broken. A scratch CLI fixture proves the routing and an
      unrelated file still does not select that test."
    check:
      command: grep -qF 'suite audit dependencies select their measured tests'
        tests/ops-test-affected.test.mjs && node --test
        tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/test_affected.mjs
    - kind: path
      ref: tests/helpers/backlog-read-audit.mjs
    - kind: doc
      ref: backlog/t-mw1gf6v6t2ma.md
      from: T-MW1GF6V6T2MA
  outputs:
    - kind: interface
      ref: orbit test affected
      ac:
        - AC1
        - AC2
  effects:
    writes:
      - ops/test_affected.mjs
      - tests/test-affected.test.mjs
      - tests/ops-test-affected.test.mjs
      - tests/fixtures/review-coverage.json
      - docs/BATCH.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Close the selection gaps confirmed by T-MW1GF6V6T2MA without adding a recurring measurement or restoring hand-maintained extra maps. Captured during execution under the operator's found-work grant; the CLI-stamped origin is preserved.

## Evidence

The first trace runs on base 4d6e8c229ac86e3e037aebba7d3af4aa6a8d01ab. Scratch mutation samples append a top-level throw with marker MEASURE_MUTATION, run the named test with and without the normal backlog-read audit, then restore the module. Baselines pass. The measurement task records all ten sample results and runtime-root counts.

Confirmed ordinary-test pairs already checked:

- lib/router/profiles.mjs -> tests/agent-deck.test.mjs
- chain/mirror.mjs -> tests/agent-deck.test.mjs
- ops/mirror_progress.mjs -> tests/agent-deck.test.mjs
- plugin/lib/rule-guard.mjs -> tests/agent-deck.test.mjs
- lib/ui-design.mjs -> tests/antigravity-adapter.test.mjs
- lib/seedling-intake.mjs -> tests/antigravity-adapter.test.mjs
- lib/router/codex-controls.mjs -> tests/aristotle-research.test.mjs
- plugin/lib/installed.mjs -> tests/aristotle-brief.test.mjs

Bootstrap-only confirmations: chain/base-verdict.mjs and plugin/lib/config.mjs -> tests/backlog-map.test.mjs. Plain node --test still passes, but the suite's real --import ./tests/helpers/backlog-read-audit.mjs mode fails with the mutation marker. Keep these separate from ordinary transitive dependencies.

## Root-cause hypothesis

The four-edge static closure truncates real transitive executors, and the suite preload's imports are outside the test-source graph. Confirm by deriving the named paths and reproducing each missing selection before changing the selector. Do not turn all observed file reads into routes: source inspection is not necessarily a behavioural dependency.

## Tests that prove it

Add named real-selector regressions in tests/test-affected.test.mjs and scratch-command tests in tests/ops-test-affected.test.mjs using ops-fixture.mjs and withoutOrbitEnv. Assert printed selected paths, including an unrelated-change negative case; malformed maps must still fail with exit 2. Preserve the current baseline tests.

## Related work

T-MVTP1SFJ014Q is WONTFIX and concerned direct experimental imports; it does not cover these runtime transitive and bootstrap misses. T-MW1GF6V6T2MA supplies measurement evidence only; repair belongs here.
