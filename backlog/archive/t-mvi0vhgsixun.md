---
id: T-MVI0VHGSIXUN
title: orbit test affected misses tests/review-inventory.test.mjs for a test-file change its R16 doc guard checks
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to only a tests/*.test.mjs file (for example one that starts reading a doc by path) selects tests/review-inventory.test.mjs as well as the changed test, so a missing doc row fails locally. A named CLI case in tests/ops-test-affected.test.mjs fails before the fix (only the changed test selected) and passes after it; the R16 and malformed-extra-map refusal cases still pass."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 626, cycle_minutes: 19, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 3 of run 2026-10-21-2-affected-loop-0-1 (BF-MVHPZWXCYKXP, PR #533), recorded in its unit-end:
"the R16 doc guard lives in tests/review-inventory.test.mjs, which a changed test file does not select, so a test
that starts reading a doc without a row passes orbit test affected and fails first in CI unless the unit runs
review-inventory (every p10 unit's plan checks do)."

Verified at the program boundary on 3773f2c: `R16: every doc or brief a test reads by path selects that test`
(tests/review-inventory.test.mjs:74-80) reads the text of every tracked test, and a changed test file selects only
itself; the extra map's only review-inventory rows are docs/REVIEW.md and the extra map itself.

Selecting review-inventory for any tests/*.test.mjs change costs one fast test file; scope it to test files (not
fixtures or helpers) unless the guard reads those too. Related: T-MVHZZVVCI9F5 (a test-file change that must also
select tests/operator-docs.test.mjs), which needs the same test-file-to-test mechanism; if one lands first, the
other reuses it.

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs with only one tests/*.test.mjs changed, asserting
  tests/review-inventory.test.mjs is selected; run it red before the fix.
- The failure mode: a change to a non-test file selects review-inventory only through its existing rows.

## Root-cause hypothesis

`ops/test_affected.mjs:36` adds only the changed test itself, while the R16 doc-read guard in
`tests/review-inventory.test.mjs` reads every tracked path matching the same `testFile` pattern. Exact-path map
rows cannot cover the next changed test. A CLI fixture with the inventory guard present and only one test
changed should select only that test before the fix; selecting both after a shared-pattern reader rule confirms
the hypothesis. Helpers and fixture data should continue selecting the guard only through explicit rows.

Confirmed: all six named CLI cases failed without the rule (only the changed test selected, or no test for a
deletion), then passed with it. `node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs`
passes 86 tests, including the real guard's missing-doc-row rejection and malformed-extra-map refusals.

Agent decision (2026-10-24, yolo): select the inventory guard with the existing testFile reader pattern. Why: it matches the guard's input set and covers future tests. Alternatives: add a row per test (rejected: the next test has no row); select the guard for every change (rejected: unrelated helpers and fixture data do not feed the guard).
