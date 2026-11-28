---
id: BF-MVK4JI81658D
title: orbit test affected misses tests/batch-briefs.test.mjs for a change to the program grant or .orbit/config.json
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit test affected` run on a diff that touches only batches/PROGRAM-GRANT.md or the `chain.programGrant` block of .orbit/config.json lists tests/batch-briefs.test.mjs (which pins the grant's terms and wording with deepEqual) among its files; a test in tests/test-affected.test.mjs proves it over a fixture diff and fails on the parent commit."
    check:
      command: node --test tests/test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 624, cycle_minutes: 28, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Widening the program grant on 2026-10-23 (budget 400 to 1200, wall clock 72 to 240) changed batches/PROGRAM-GRANT.md, .orbit/config.json and docs/PROGRAM.md. `orbit test affected` listed operator-docs, program-brief, program-check, program-spec and voyager-design, all green locally, and the pull request's CI then failed on tests/batch-briefs.test.mjs, whose "the program grant pins Orbit's appetite" test deep-equals the config's `chain.programGrant.terms` and greps the grant file for each value. The mapping that turns a changed path into test files does not know that batch-briefs reads the grant and the config block, so the one test that had to run was the one left out, at the cost of a full CI round.

Tests that prove it: tests/test-affected.test.mjs over a fixture diff naming each of the two paths, asserting tests/batch-briefs.test.mjs is listed; run against the parent commit first so the failure is seen.

Agent decision (2026-10-23, yolo): fix the mapping rather than add the file to every run. Why: the grant and config block have one reader test and the mapping is where such knowledge lives. Alternatives: run batch-briefs on every change (rejected: it is 30 tests the mapping can target); note it in docs only (rejected: the next grant change repeats the CI round).

Root-cause hypothesis: `tests/batch-briefs.test.mjs:123` reads the configured program grant and its terms, but neither `.orbit/config.json` nor `batches/PROGRAM-GRANT.md` has a coverage row selecting it. The exact-path lookup in `ops/test_affected.mjs:41` cannot infer that dependency. Independent CLI fixture diffs for those two inputs should omit batch-briefs before a mapping row is added and select it afterwards; an unrelated diff should keep omitting it.

Confirmed: with the regression file added on parent `cd194da`, `node --test tests/test-affected.test.mjs` failed both input-only cases because the CLI returned `[]`; the unrelated-change case passed. Adding the two rows in `tests/fixtures/review-coverage-extra/program-grant-batch-briefs.json` made all three cases pass, and `node --test tests/test-affected.test.mjs tests/batch-briefs.test.mjs` passed 33 tests. This is a mapping change read from each worktree by the installed reader, effective on merge without `orbit update`. AC2 remains locally unmarked; branch closure is conditional on green `ci-ok` on the final PR head, recorded in the PR body.
