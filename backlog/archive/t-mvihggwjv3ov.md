---
id: T-MVIHGGWJV3OV
title: orbit test affected misses launcher execution tests for chain/launch.mjs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-affected-loop-2-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A chain/launch.mjs-only change selects tests/launch-agent.test.mjs, tests/program-check.test.mjs and tests/program-state.test.mjs as well as the seven tests its current maps select. Extend the named wrapper CLI case in tests/ops-test-affected.test.mjs using the actual maps; it fails before the extra row and passes afterward. Preserve the malformed-extra-map refusal cases and R16 inventory rejection cases."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-0-2, unit: 7, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 637, cycle_minutes: 12, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while measuring launch-lock execution for T-MVHYZZDWNKQQ. At base a964603,
`tests/launch-agent.test.mjs` invokes the real launcher through
`tests/helpers/provider-launch.mjs:31`, and its model-provider cases plus its dry-run case
execute `chain/launch.mjs`. A temporary JSON-lines probe at launch-lock module load,
`lockedCommand` and lock acquisition, with `node --test tests/launch-agent.test.mjs`
run alone, recorded three module loads, three command calls and three acquisitions;
every command probe's argv named `chain/launch.mjs` (two provider-run, one door-dry).
The test passed. Separately running tests/program-check.test.mjs measured eight
wrapper command executions and tests/program-state.test.mjs measured sixteen; both
passed. The probe was removed after measurement.

The primary coverage map names only `tests/program-dry-launch.test.mjs` for
`chain/launch.mjs`; the directory's `chain.json` adds six other tests, omitting
`tests/launch-agent.test.mjs`, `tests/program-check.test.mjs` and
`tests/program-state.test.mjs`. BF-MVHQWA9652XJ fixed the earlier wrapper selection,
but its measurements predated the launcher's new execution tests. Add a dedicated
extra-map file under `tests/fixtures/review-coverage-extra/`; preserve the primary
map's single-test form and the existing selections. This is independent of the
launch-lock row in T-MVHYZZDWNKQQ and has no prerequisite dependency.

## Tests that prove it

- Extend the existing named chain/launch.mjs-only CLI regression beside the launch-lock
  case in tests/ops-test-affected.test.mjs. Run it red before adding the row: the missing
  selections are tests/launch-agent.test.mjs, tests/program-check.test.mjs and
  tests/program-state.test.mjs; run it green afterward.
- Keep malformed-extra-map exit-2/no-selection cases and R16 missing-test/empty-list
  rejection cases passing. Run the launch-agent execution tests to confirm the caller
  evidence, and discharge suite-green through the final PR head's ci-ok run.

## Investigation

Root-cause hypothesis: the primary map and `review-coverage-extra/chain.json` omit
the launch-agent, program-check and program-state execution tests for `chain/launch.mjs`.
The wrapper CLI fixture already reads the actual maps and creates their covering tests;
extending its expected selection should fail on precisely those three missing tests.
A dedicated extra-map row should make that case pass without changing the reader or primary map.

Confirmed before the fix: `node --test --test-name-pattern='R16: a chain/launch.mjs-only change' tests/ops-test-affected.test.mjs`
failed with exactly those three missing selections. The wrapper fixture preserved all eight
existing selections (the seven mapped tests plus the operator-docs reader rule).

The dedicated `review-coverage-extra/launch-execution.json` row fixes those omissions
without changing either existing map. The installed reader reads it from each worktree
at merge. The regression now passes; the full AC1 command passed 100/100, including
malformed-extra-map refusals and missing-test/empty-list inventory rejections.
Closure remains conditional on green final-head ci-ok and merge; AC2 stays locally unmarked.
