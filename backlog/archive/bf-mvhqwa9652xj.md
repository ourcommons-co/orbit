---
id: BF-MVHQWA9652XJ
title: orbit test affected misses run and readiness execution tests for chain/launch.mjs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A chain/launch.mjs-only change selects the tests that execute its launch wrapper, including tests/run.test.mjs and tests/ready.test.mjs as well as tests/program-dry-launch.test.mjs. An isolated CLI regression in tests/ops-test-affected.test.mjs fails before the coverage rows are added and passes afterward; R16 and malformed-extra-map refusal still pass."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-2-affected-loop-0-1, unit: 1, model: "claude-opus-5-5[1m]", pr: 527, cost_usd: 2.28, cycle_minutes: 20, ci_attempts: 1, first_pass: true }
---

Found while tracing execution callers for BF-MVHO4JI2DONL. `chain/launch.mjs` has only
`tests/program-dry-launch.test.mjs` in the primary coverage map and no extra row. The launcher's
normal and dry paths invoke that wrapper; `tests/run.test.mjs` exercises them, and
`tests/ready.test.mjs:411` runs `dryRunPlan` with the real `spawnRunner`. A launch-wrapper change
can therefore pass the affected selection while breaking a run or readiness test in CI.

Read the callers and extend the existing extra map only for tests that execute the wrapper.
Keep the single-test primary map compatible with older selectors. This follow-up is outside the
three runtime files assigned to BF-MVHO4JI2DONL.

## Tests that prove it

- A named CLI case using Orbit's actual maps, with only `chain/launch.mjs` changed, asserts the
  run, readiness and dry-launch tests are selected; run it red before adding rows.
- Preserve the malformed extra-map cases that assert exit 2 with a diagnostic and no selection,
  and the R16 inventory cases rejecting missing tests or empty lists.

## Cause and fix

Cause: `chain/launch-agent.sh` without `--locked` execs `node chain/launch.mjs`, so every test that launches a
unit unlocked, runs `run.mjs`/`program.mjs supervise --dry-run`, or calls `dryRunPlan` with the real runner
executes the wrapper, but the maps named only `tests/program-dry-launch.test.mjs` for it. Evidence: a
temporary probe line in `chain/launch.mjs` counted executions per test file run alone: program 44, run 26,
chain-isolation 26 (it re-runs run.test.mjs), program-dry-launch 15, design-map-study 11, ready 2,
chain-usage 1; launch-agent, start and ops-ui 0 (they read the launcher's text or never reach it). Fix: an
extra-map row for `chain/launch.mjs` naming the six beyond the primary row, and an R16 CLI case in
tests/ops-test-affected.test.mjs (red before the row: only program-dry-launch was selected).
