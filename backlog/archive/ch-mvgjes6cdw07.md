---
id: CH-MVGJES6CDW07
title: Map the CI workflow and the test helpers in the review-coverage map, so orbit test affected selects their tests
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "`orbit test affected` selects a test for a change to each of `.github/workflows/test.yml` (tests/ci-workflow.test.mjs), `tests/helpers/ci-shard.mjs` (tests/ci-workflow.test.mjs), `tests/helpers/ci-timings.mjs` (tests/ci-workflow.test.mjs), `tests/helpers/ci-timings-budget.mjs` (tests/ci-timings-budget.test.mjs), `tests/helpers/ci-evidence.mjs` (tests/ci-evidence.test.mjs) and `tests/fixtures/ci-timings.json` (tests/ci-workflow.test.mjs). tests/review-inventory.test.mjs (R16) still requires every tracked runtime file to be mapped, and now also accepts non-runtime keys that name an existing tracked file and an existing test, failing on a stale non-runtime key; or the extra paths live in a second map that `orbit test affected` merges, with the same stale-key check. A case in tests/ops-test-affected.test.mjs proves a workflow-only diff selects tests/ci-workflow.test.mjs."
    check:
      command: node --test tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-unchanged
    text: "Every existing runtime-file entry keeps its test, and `orbit test affected` selects the same tests as before for a diff of runtime and test files only; the existing tests/ops-test-affected.test.mjs cases pass unchanged."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-2-ci-levers-0-1, unit: 1, model: gpt-6.1-sol, pr: 477, cycle_minutes: 14, ci_attempts: 1, first_pass: true }
---

Found reviewing EN-MV9GSKJYWB8L's pull request #470 (2026-10-20). `orbit test affected` reads
tests/fixtures/review-coverage.json, whose keys R16 pins to exactly the tracked runtime files (bin/, ops/, chain/,
lib/, plugin/, claude/, codex/, zsh/, .githooks/, install.sh). A change to the CI workflow, the shard helper, the
timing snapshot or the CI evidence helpers therefore selects no test, so a unit editing them runs nothing locally
and learns of a failure only from CI. The next program, the five CI-lever units (CH-MVFUHYDFAKQ8, CH-MVFUHYHNNFCR,
CH-MVFUHYUBL1CI, CH-MVFUHYQ30XDT and a timing refresh), edits exactly those files, so this runs first in it.

The map holds one test per path. Pick the test that pins the path most directly; CI runs the rest.

## Tests that prove it

- A workflow-only diff in a scratch repository selects tests/ci-workflow.test.mjs.
- A stale non-runtime key (a removed helper) fails the inventory test.
