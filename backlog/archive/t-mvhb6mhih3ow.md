---
id: T-MVHB6MHIH3OW
title: tests/operator-docs.test.mjs reads and imports runtime files whose coverage rows name another test, so orbit test affected misses it
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For a change to a runtime file that tests/operator-docs.test.mjs reads with readFileSync or imports (for example ops/acceptance_evidence.mjs, chain/launch-agent.sh or chain/run.mjs), `orbit test affected` lists tests/operator-docs.test.mjs as well as the file's mapped test. A test in tests/ops-test-affected.test.mjs covers one such file, red before the fix."
    check:
      command: node --test tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A test fails when tests/operator-docs.test.mjs gains a literal readFileSync path or a relative import of a tracked runtime file that selects it from neither coverage map, and a fixture case shows that failure."
    check:
      command: node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-2-affected-loop-0-1, unit: 2, model: "claude-opus-5-5[1m]", pr: 530, cost_usd: 4.98, cycle_minutes: 26, ci_attempts: 2, first_pass: false }
---

Found by BF-MVGQ727RULME (2026-10-21). That task added tests/fixtures/review-coverage-extra.json so the files a
study's executed claim-check block reads also select tests/operator-docs.test.mjs. The same test reads about 35
other runtime files directly (`readFileSync('.github/workflows/test.yml')`, `chain/launch-agent.sh`,
`ops/acceptance_evidence.mjs`, `chain/run.mjs`, `install.sh`, `bin/orbit` and more) and imports seven runtime
modules (chain/run.mjs, ops/tab_status.mjs, plugin/lib/autonomy.mjs, chain/base-verdict.mjs,
ops/acceptance_evidence.mjs, ops/load.mjs, ops/load_forecast.mjs). Each of those files' coverage rows names another
test, so a change that breaks one of the docs test's assertions about it passes `orbit test affected` locally and
fails first in CI, as BF-MVGQ727RULME's case did.

**Cost while open.** One CI fix round per occurrence; CI still catches it.

**Fix shape (the implementer chooses).** Add the files to tests/fixtures/review-coverage-extra.json and extend the
claim-check attribution test in tests/operator-docs.test.mjs to the test's own literal `readFileSync` paths and
`../` imports, so a new one cannot be added unrecorded. Study docs (docs/**) are not runtime paths and are out of
scope unless the implementer finds them cheap to include.

## Tests that prove it

- A change to ops/acceptance_evidence.mjs selects tests/operator-docs.test.mjs as well as its mapped test.
- A new literal readFileSync of an unattributed tracked file in the docs test fails a test.

## Decisions

Agent decision (2026-10-21, yolo): the guard reads every quoted whole tracked path in the test source plus its relative imports (a superset of literal readFileSync paths, so array-listed reads, spawned scripts and existsSync checks are covered), and treats a file as runtime unless it is under docs/, backlog/, tests/ or experiments/ or is a top-level .md (experiments/** after CI run 39585905179: tests/jev-retrieval.test.mjs forbids any other file to name the manual jev prototype). Why: the task asks for the test's own literal paths, and docs/** and brief text are BF-MVHPZWXCYKXP's, while the plan allows runtime files only. Alternatives: match only readFileSync(<literal>) and ../ imports (rejected: misses the paths read through a list or the read helper, such as ops/task_brief.mjs); use ops/test_affected.mjs's runtime roots alone (rejected: leaves .github/workflows/test.yml, package.json and .claude-plugin/marketplace.json, which the test asserts and the task names, out of the guard).
