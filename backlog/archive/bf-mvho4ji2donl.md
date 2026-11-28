---
id: BF-MVHO4JI2DONL
title: orbit test affected selects only tests/run.test.mjs for chain/run.mjs, chain/launch-agent.sh and chain/dry-agent.mjs, missing the program and launch tests that exercise them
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
    text: "tests/fixtures/review-coverage-extra.json lists, for chain/run.mjs, chain/launch-agent.sh and chain/dry-agent.mjs, the test files that execute each (spawn it or import it and run its code), not only tests/run.test.mjs: at least tests/program-dry-launch.test.mjs for all three, tests/launch-agent.test.mjs for chain/launch-agent.sh, and whichever of tests/program-boundary.test.mjs, tests/start.test.mjs, tests/program.test.mjs and tests/chain-usage.test.mjs run chain/run.mjs, as the implementer finds by reading them (a file that only names the path in text, such as a docs or template test, is left out). A test in tests/ops-test-affected.test.mjs asserts that a change to each of the three files selects tests/program-dry-launch.test.mjs; it is red before the rows are added."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the managing session reviewing program 2026-10-21-1's stage report (2026-10-21). Unit 5, #504
(EN-MVHE44OFXYJS), changed chain/run.mjs, chain/dry-agent.mjs and chain/launch-agent.sh. At its first head, d213e5c,
all three mapped only to tests/run.test.mjs (tests/fixtures/review-coverage.json) and the extra map had no row for
them, so its affected-test run passed. CI then failed tests/program-dry-launch.test.mjs on macOS and Ubuntu shard 1
(run 39545500290): the new boundary subprocess broke that file's process-count assertion. The fix round added a new
file, chain/launch.mjs, mapped to tests/program-dry-launch.test.mjs, which is why the final head's selection
included it; the stage report's claim that the selection covered the failing file is true only of that final head.

**Cause.** The coverage map names one test per runtime file. chain/run.mjs is run by about fifteen test files,
chain/launch-agent.sh by about ten and chain/dry-agent.mjs by three (`git grep` over tests/*.test.mjs; some of those
only name the path). The extra map BF-MVGQ727RULME added (#490) takes lists for exactly this, but holds rows only for
the gate study's claim checks.

**Cost while open.** One CI fix round each time a unit changes the chain runtime in a way only a program or launch
test sees; in program 2026-10-21-1 it was one of the two real fix rounds in the rolling ten-unit window.

## Tests that prove it

- A change to each of the three files selects tests/program-dry-launch.test.mjs; R16 still holds.

## Investigation and implementation

Parent: `13d125f04f2c4d7632de7cd11e726328495113c8`.
Before changing either coverage map, added three isolated CLI cases and ran
`node --test --test-name-pattern='^R16: a chain/' tests/ops-test-affected.test.mjs`.
Exit 1: all three cases failed, each reporting only `["tests/run.test.mjs"]`.

Hypothesis before the fix: the missing rows in `tests/fixtures/review-coverage-extra.json` cause the
omission. The primary map at lines 17, 22 and 42 names only `tests/run.test.mjs`, while
`ops/test_affected.mjs:24-25` already unions all named extra tests. Adding only the three extra rows
should make all three cases pass without selector changes; continued omissions would refute this.

Plan: keep the isolated regression cases, trace executable test callers (including fixture helpers),
add the three extra rows, run AC1 and the affected selection, then propose closure conditional on CI.

Agent decision (2026-10-21, yolo): extend the existing extra map with execution callers, plus the explicitly required launch-agent test. Why: the selector already supports these lists and AC1 requires that source-check test; operator-docs and templates also execute run functions, so their run mappings qualify. Alternatives: change the primary map to arrays (rejected: breaks older selectors); include every textual mention (rejected: adds unrelated tests that never execute the runtime).

Confirmed: the same regression cases pass after adding only the three map rows. The selector and
primary map are unchanged. AC1's command passed 39/39 tests, including malformed-map refusal,
missing/empty inventory targets, and R16. The affected selection passed 72/72 tests.

Execution audit:

- `run.mjs`: direct function calls in chain-usage, operator-docs, ops-chain-watch, program-boundary,
  program-state, program, review-chain and templates; real initialization in start and program fixtures;
  the program fixtures also cover program-runtime, program-brief and ops-program-watch. The dry-launch,
  ready and design-map-study tests spawn it. Ops tooling/UI and their chain-env wrapper execute the
  watcher, which calls `runIsLive`/`unitsEnded`; load-forecast calls `readLoadState`, which reads run logs.
- `launch-agent.sh`: chain-usage and design-map-study spawn it; program-dry-launch, program and ready
  exercise dry launches. `launch-agent.test.mjs` is the explicit AC1 source-check exception.
- `dry-agent.mjs`: program-dry-launch, program, ready and design-map-study exercise dry launches.
- `chain-isolation.test.mjs` runs the run/start tests in a fresh runner, so it executes all three.
  `tests/run.test.mjs` remains selected through each primary map row. Source-only program-spec,
  program-pm-practice and resume-research mentions are excluded.

## Found work

- BF-MVHQWA9652XJ: orbit test affected misses run and readiness execution tests for chain/launch.mjs.
- Related text-only gaps were already tracked by T-MVHB6MHIH3OW (operator-docs runtime inputs) and
  BF-MVHPZWXCYKXP (docs/brief inputs); no duplicate tasks minted.

AC2 remains pending the final PR head's required `ci-ok`; proposed closure is conditional on that
result and merge. The full suite is not run locally, per AGENTS.md.

Lesson: none; the violated selection invariant is captured in the regression tests.
