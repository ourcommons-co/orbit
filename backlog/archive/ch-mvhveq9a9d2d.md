---
id: CH-MVHVEQ9A9D2D
title: "Make the coverage map's extra rows merge-friendly: concurrent pull requests that add rows should not conflict"
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "Two branches cut from the same base, each adding coverage-map extra rows (one adds a row for a new path, the other a row for a different new path that sorts next to it, and both add a test to the same existing path), merge with plain `git merge` and no conflict, and `orbit test affected` on the merged tree selects the union of both sides' tests for the shared path. A test in tests/ops-test-affected.test.mjs builds that case in a fixture repository and is red against today's single tests/fixtures/review-coverage-extra.json."
    check:
      command: node --test tests/ops-test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "`orbit test affected` selects the same tests for every path as before the change: the rows now in tests/fixtures/review-coverage-extra.json move to the new form unchanged in meaning, the fork-point reading that preserves a deleted row's dependents still works, and tests/ops-test-affected.test.mjs, tests/review-inventory.test.mjs and tests/operator-docs.test.mjs pass without edits to what they assert about selection (paths to the extra rows may change)."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-2-affected-loop-0-1, unit: 7, model: "claude-opus-5-5[1m]", pr: 541, cost_usd: 4.38, cycle_minutes: 19, ci_attempts: 1, first_pass: true }
---

Found by the managing session on 2026-10-21. tests/fixtures/review-coverage-extra.json, added by BF-MVGQ727RULME
(#490), is one JSON object that every pull request adding a claim check or a cross-file test edits. On 2026-10-21
eight pull requests edited it, and four merges of main into a branch had to resolve a conflict in it: ac332bb (#518),
bd8d33a (#516), c8e0662 and e25722b (#517, twice, the second because #516 landed three minutes after its first
resolution). One resolution needed care: #515 had turned `chain/launch-agent.sh` into a list and #517 added the same
key as a single test, which JSON cannot hold twice, so a careless resolution would have dropped one side's tests.
#516 also reformatted existing one-line rows into multi-line arrays, so today the file mixes 21 one-line rows with 4
multi-line ones, and that reformat is what made #517 conflict a second time. Each conflict costs the unit a merge, a
republication and a CI run, which counts against the 1.35 attempts-per-PR rule.

**What reads it:** ops/test_affected.mjs (`EXTRA`, `readExtra`, which also reads the file at the fork point so a
deleted row keeps its dependents), tests/review-inventory.test.mjs (R16's extra-row check), tests/operator-docs.test.mjs
(the gate study's claim-check rows and its messages), tests/ops-test-affected.test.mjs, and the prose in docs/REVIEW.md,
docs/BATCH.md and lib/operator-help.mjs (`orbit help test`).

**Fix shape (the implementer chooses, and says why in the pull request).**

- Recommended: **a directory of small files**, `tests/fixtures/review-coverage-extra/*.json`, each a map of path to
  tests, named for what its rows cover (`claim-checks.json`, `chain-runtime.json`, `operations-list.json`). The reader
  unions every file, and a path named in two files gets the union of their tests, deduplicated. A pull request adds
  its rows in a new file or the file for its area, so concurrent pull requests rarely touch the same file, and two that
  name the same path never conflict. The fork-point read lists the directory at the fork (`git ls-tree`) and reads
  each file.
- Weaker: keep one file but make it canonical (one row per line, keys sorted, arrays on one line), with a test that
  fails on any other layout. That stops reformatting churn and makes most conflicts trivial, but two pull requests that
  add neighbouring keys still conflict.
- Not recommended without checking first: a line-per-row file with `merge=union` in .gitattributes. A local
  `git merge` would union both sides, but GitHub's mergeability check and its merge may not apply the attribute.

Whatever the form, a test should fail on a layout the reader would accept but a later merge would fight (for the
directory: a file that is not valid JSON or names a row twice; for one file: a non-canonical layout), so the next
unit cannot quietly reintroduce the problem.

## Tests that prove it

- The merge test of AC1: two branches add rows, `git merge` succeeds, the union is selected.
- The existing selection tests unchanged (AC2).

Agent decision (2026-10-21, yolo): the extra rows move to tests/fixtures/review-coverage-extra/*.json (docs, chain, ops, plugin, repository; a change adds its own file and the reader unions them), and the single tests/fixtures/review-coverage-extra.json stays frozen beside it, every row of it also in the directory (checked by tests/review-inventory.test.mjs), so the installed reader at cc922c5 selects all 126 rows until the operator's orbit update. Why: only a directory keeps two pull requests that add a test to one path from conflicting, and a frozen single file keeps the installed reader's selection whole without being edited again. Alternatives: a generated single file that unions the directory (rejected: every pull request regenerates it, so they conflict again); one canonical single file (rejected: two pull requests adding to one path or neighbouring keys still conflict, failing AC1).
