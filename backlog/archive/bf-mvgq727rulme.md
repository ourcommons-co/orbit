---
id: BF-MVGQ727RULME
title: orbit test affected misses the docs test that runs a study's claim checks, so editing a file a claim greps passes locally and fails CI
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit test affected` lists tests/operator-docs.test.mjs when a change touches a file that an executed claim-check block in a research doc reads (today the gate study's block in docs/research/gate-reachability.md, run by tests/operator-docs.test.mjs:153, greps .github/workflows/test.yml, tests/helpers/ci-shard.mjs, chain/base-verdict.mjs and package.json). For a fixture change to .github/workflows/test.yml the list holds both tests/ci-workflow.test.mjs and tests/operator-docs.test.mjs; before the fix it held only the first. A test in the affected-tests test file covers it, red before the fix."
    check:
      command: node --test tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A claim-check block that names a runtime path the selection cannot attribute to its test fails a test, so a new study's claim checks cannot add an unrecorded dependency silently (whether through the coverage map, a second map, or reading the blocks, as the fix chooses)."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the managing session reviewing program 2026-10-20-2's stage report (2026-10-20). Unit 6 (CH-MVGKI0G4ST0U,
#482) refreshed tests/fixtures/ci-timings.json. Its affected-test run selected tests/ci-workflow.test.mjs, the file's
one mapped test, and passed; its first CI run (39427993749) then failed in tests/operator-docs.test.mjs on the gate
study's claim check `grep -o '"run_id": 39255978401' tests/fixtures/ci-timings.json`. That cost the unit one CI fix
round, the stage's only second publication.

**Cause.** tests/fixtures/review-coverage.json maps each runtime path to exactly one test (ops/test_affected.mjs
rejects any non-string value). tests/operator-docs.test.mjs runs every command in a study's "Repository claim checks"
block, and those commands grep live runtime files, so the docs test depends on files whose rows point elsewhere. #482
removed the one dependency it tripped by pinning that grep to #438's snapshot revision; the others remain:
.github/workflows/test.yml (mapped to tests/ci-workflow.test.mjs), tests/helpers/ci-shard.mjs (the same) and
chain/base-verdict.mjs (tests/base-verdict.test.mjs). A unit that renames a workflow step or the shard helper's
parallelism line passes locally and goes red in CI.

**Cost while open.** One CI fix round (about 7 min plus the agent's turn) each time it fires; CI still catches it,
so no defect reaches main. It counts against the 1.35 attempts-per-PR rule that guards the affected-test loop.

**Fix shape (the implementer chooses).** Let a map row name several tests; or add a reverse map from claim-checked
paths to the docs test; or have `orbit test affected` read the claim-check blocks and select tests/operator-docs.test.mjs
when a changed path appears in one. R16 (tests/review-inventory.test.mjs:9) requires one existing test path per
row, so a multi-test row changes R16 with it; a reverse map or reading the blocks leaves R16 as it is.

## Tests that prove it

- A change to .github/workflows/test.yml selects tests/operator-docs.test.mjs as well as tests/ci-workflow.test.mjs.
- A claim-check block naming an unattributed runtime path fails a test.

## Investigation and fix (2026-10-21)

**Reproduced.** On the parent commit, the CI-input table in tests/ops-test-affected.test.mjs, changed to expect
both tests for `.github/workflows/test.yml`, `tests/helpers/ci-shard.mjs`, `chain/base-verdict.mjs` and
`package.json`, failed four cases: a `.github/workflows/test.yml`-only diff printed `tests/ci-workflow.test.mjs\n`,
expected `tests/ci-workflow.test.mjs\ntests/operator-docs.test.mjs\n` (`node --test tests/ops-test-affected.test.mjs`).

**Hypothesis, confirmed.** `selectAffected` (ops/test_affected.mjs:14) adds `map[file]`, one test, and
`parseMap` rejects any other shape, so no map can say that tests/operator-docs.test.mjs also reads a file. The
same table passes once a second test can be named for the file and nothing else changes in selection.

**Fix.** A second map, tests/fixtures/review-coverage-extra.json (path to one test or a non-empty list), unioned
with the main map's selection, current and fork-point rows both, without changing what counts as unmapped.
It names tests/operator-docs.test.mjs for the five live files the gate study's claim block reads
(.github/workflows/test.yml, chain/base-verdict.mjs, package.json, tests/ci-workflow.test.mjs,
tests/helpers/ci-shard.mjs). tests/operator-docs.test.mjs now runs every executed claim block from one list and
fails when a tracked file the block names selects it from neither map (red with an empty extra map: it named
exactly those five). R16 gained a sibling check for the extra map's keys and tests.

Agent decision (2026-10-21, yolo): a separate extra map rather than list-valued rows in review-coverage.json. Why: the installed `orbit test affected` (from main) exits 2 on a non-string row, so list rows in the main map would break every session's affected-test run between the merge and each machine's `orbit update`; an older tool ignores a second file and degrades to today's selection. Alternatives: list-valued rows in review-coverage.json (rejected: breaks the installed tool until `orbit update`, verified by running it on this checkout); reading claim-check blocks inside `orbit test affected` (rejected: puts Orbit-specific doc knowledge into a tool every adopted project runs).

**Siblings (found work).** tests/operator-docs.test.mjs also reads about 35 runtime files directly and imports
seven modules whose rows name other tests: T-MVHB6MHIH3OW.
