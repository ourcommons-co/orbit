---
id: BF-MVHPZWXCYKXP
title: orbit test affected selects no test for a docs/** or brief-text change, though suite tests assert that text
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
    text: "A docs-only change to a file that suite tests assert (for example docs/BATCH.md, read by tests/operator-docs.test.mjs, tests/plan-check.test.mjs, tests/ci-workflow.test.mjs and others) makes `orbit test affected` list at least one test that reads that file, by a map row or a rule in ops/test_affected.mjs, while R16's rule that the main coverage map's keys are tracked runtime files still holds. A test in tests/ops-test-affected.test.mjs covers it, red before the fix: a docs/BATCH.md-only diff printed nothing."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-2-affected-loop-0-1, unit: 3, model: "claude-opus-5-5[1m]", pr: 533, cost_usd: 5.05, cycle_minutes: 19, ci_attempts: 1, first_pass: true }
---

Found while fixing BF-MVHEJBKQ2JWQ (2026-10-21), the same class: a change outside the runtime roots selects nothing
locally, so a rule the suite enforces on it is first seen in CI. That task closed it for backlog/** (the backlog lint
test). Docs and brief text are the next case: `grep -l docs/BATCH.md tests/*.test.mjs` names eight test files
(acceptance-evidence, ci-workflow, operator-docs, ops-chain-watch, plan-check, program-spec, voyager-design and
ops-test-affected), and neither tests/fixtures/review-coverage.json nor review-coverage-extra.json has a docs/ key,
so editing a sentence those tests match fails only in CI. chain/briefs/*.md are under the chain/ runtime root and
mapped; check whether their rows name every test that asserts their text.

The extra map (docs/REVIEW.md) already allows non-runtime keys with a list of tests; one cheap shape is a row per
asserted doc, kept honest by a test that fails when a test file reads a docs/ file the maps do not route to it,
as tests/operator-docs.test.mjs does for claim-checked files.

## Tests that prove it

- A docs/BATCH.md-only diff in an ops-test-affected fixture using Orbit's coverage maps lists the tests that read it;
  red before the fix.
- A test file that starts reading a docs/ file with no map row fails the guard (the failure mode).

## Cause and fix (2026-10-21)

Cause: `selectAffected` selects a non-test path only through a map row or the backlog rule, and neither map had a
row for a doc a test reads, so a docs-only diff printed nothing (the new ops-test-affected case printed `[]` on the
base maps). Of the eight files the grep names, six read docs/BATCH.md; ci-workflow names it in a comment and
acceptance-evidence in a fixture command string. Fix: rows in tests/fixtures/review-coverage-extra.json, in its
current form, for every doc or brief (docs/**, chain/briefs/**, a top-level *.md) a suite test reads by path: a
quoted path, one relative to the test, or one joined from the repository root or the test's directory. The three
brief rows unit 2 added keep tests/operator-docs.test.mjs and gain yolo-briefs, voyager-design, backlog-cli and
ops-tooling where those read the brief. tests/review-inventory.test.mjs's new R16 guard fails on such a read no row
routes. Joins off another base (a temporary repository, a copy) name a fixture's file and are left out.

Agent decision (2026-10-21, yolo): map rows plus a guard in tests/review-inventory.test.mjs, no change to ops/test_affected.mjs. Why: the installed reader reads the rows from each worktree, so the selection is live in-stage, and the guard runs in every unit's plan checks. Alternatives: a docs/** rule in ops/test_affected.mjs (rejected: it names an Orbit test in the general reader and waits for `orbit update`); the guard in tests/ops-test-affected.test.mjs (rejected: review-inventory already owns the maps' R16 rules and the extra-row checks).
Agent decision (2026-10-21, yolo): leave tests/operator-docs.test.mjs's link walk over every docs/**/*.md unrouted and record it as found work. Why: a row per walked file would make every new doc fail the guard in CI unless it adds one, the same trap the task removes; unit 2 recorded the chain/** walk the same way. Alternatives: 128 rows plus a walk guard (rejected: new docs then fail first in CI); a reader rule for docs/**/*.md (rejected: waits for `orbit update` and names an Orbit test in the general reader).
