---
id: BF-MX4DKULVG5DN
title: Close test-selection gaps confirmed by the first execution measurement
type: BF
status: DONE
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
    done: true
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.124242, session: 3661bef3-6223-4295-8dc1-6eb36d530cdd, usage: { input: 66, cache_creation: 106687, cache_read: 3060908, output: 32915 }, context_pct: 12.1 }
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

## Cause (confirmed 2026-12-04)

Hypothesis: the four-edge static closure truncates real transitive executors, and the suite preload's imports sit
outside the test-source graph. Confirmed before any change, on base d786ca5. `staticImportCoverage(root)` with its
default `maxDepth = 4` (ops/test_affected.mjs, the depth loop) selected none of the eight ordinary pairs. With no cap,
all eight are selected (depth five reaches 5 of 8; depth six reaches all 8). The two bootstrap pairs stay missed at any
depth, because `tests/helpers/backlog-read-audit.mjs` is loaded by `package.json`'s `test` script
(`node --import ./tests/helpers/backlog-read-audit.mjs --test ...`), not imported by any test. So its closure
(chain/base-verdict.mjs, then plugin/lib/config.mjs and its imports) reached no test. The scratch fixture in
tests/ops-test-affected.test.mjs reproduces the measurement: with either module broken, bare `node --test` passes and
the preloaded run fails with MEASURE_MUTATION.

Fix: `staticImportCoverage` follows the whole closure (`maxDepth` defaults to Infinity; callers can still cap it).
A separate `suitePreloadCoverage` reads the relative `--import`/`--require` preloads from `package.json`'s `test`
script and maps each preload and its static closure to every test, since every suite process loads it.
`selectAffected` takes this as `bootstrapCoverage`, apart from the import graph, and counts it as mapped. No extra map
is added, and observed file reads do not become routes.

Before the fix: `node --test tests/test-affected.test.mjs` failed with "lib/router/profiles.mjs: expected
tests/agent-deck.test.mjs", and the new ops-test-affected case failed with "chain/base-verdict.mjs is mapped, not
reported unmapped". Both pass after it.

Cost: of 296 discovered runtime modules, the number whose selection is predicted over `PRESCREEN_BUDGET_MS` rises
from 113 to 142. Among the preload closure, only chain/base-verdict.mjs (9 tests before) and the preload itself
(0 before) change their fall-open status; the plugin/lib modules already selected about 209 tests.

## Agent decisions

Agent decision (2026-12-04, yolo): remove the depth cap and follow the whole static import closure. Why: the cap had no recorded reason (5ca7a2a), and the measured executors sit five and six edges deep; any fixed number repeats the same miss one edge further on. Alternatives: raise the cap to six (rejected: arbitrary, and the next deeper chain misses again); add the eight pairs to review-coverage.json (rejected: hand-kept rows are what static discovery replaced, and they drift).
Agent decision (2026-12-04, yolo): route the suite preloads' closure to every test, read from package.json's test script. Why: every suite process loads the preload, so a broken preload module fails any test, as the measurement showed for a test that imports none of it. Alternatives: map the two modules to tests/backlog-map.test.mjs only (rejected: that test was only the sample; any test fails the same way, and the rest of the closure would stay unrouted); hard-code the preload path in ops/test_affected.mjs (rejected: it drifts from the real suite command, and adopters have their own).
Agent decision (2026-12-04, yolo): a malformed package.json makes selection exit 2. Why: it matches the malformed-map rule and never drops bootstrap routes silently. Alternatives: ignore it and carry on (rejected: a silent loss of routes); warn on stderr only (rejected: the CLI's other unreadable inputs fail visibly).

## Tests that prove it

Add named real-selector regressions in tests/test-affected.test.mjs and scratch-command tests in tests/ops-test-affected.test.mjs using ops-fixture.mjs and withoutOrbitEnv. Assert printed selected paths, including an unrelated-change negative case; malformed maps must still fail with exit 2. Preserve the current baseline tests.

## Related work

T-MVTP1SFJ014Q is WONTFIX and concerned direct experimental imports; it does not cover these runtime transitive and bootstrap misses. T-MW1GF6V6T2MA supplies measurement evidence only; repair belongs here.
