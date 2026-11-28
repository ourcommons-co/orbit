---
id: T-MVHZZW3LYFCV
title: orbit test affected misses tests/operator-docs.test.mjs for a chain module its readdirSync walk reads
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to only a chain/**/*.mjs file that no map row routes to tests/operator-docs.test.mjs (for example chain/turnaround.mjs, or a new chain module) selects tests/operator-docs.test.mjs. A named CLI case in tests/ops-test-affected.test.mjs fails before the fix and passes after it; the R16 and malformed-extra-map refusal cases still pass."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-affected-loop-2-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, pr: 559, cycle_minutes: 12, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 2 of run 2026-10-21-2-affected-loop-0-1 (T-MVHB6MHIH3OW, PR #530), recorded in its unit-end:
"tests/operator-docs.test.mjs's \"nothing under chain/ styles it\" test walks every chain/**/*.mjs with
readdirSync, a path the literal guard cannot see, so an escape added to an unrowed chain module fails it first in
CI."

Verified at the program boundary on 75407c1: the test at tests/operator-docs.test.mjs:797-801 builds its sources
with `readdirSync('chain', { recursive: true })`, and the comment at :205 says the `unattributedSourcePaths` guard
does not see a path built at run time. A chain module without a row naming operator-docs therefore passes the
affected selection.

A row per module goes stale with the next new module, so prefer a prefix rule (chain/**/*.mjs selects
operator-docs) in ops/test_affected.mjs, or the extra map's form if it gains prefixes. If CH-MVHVEQ9A9D2D (the
merge-friendly extra map) has landed, use its form. Related: T-MVHZZVVCI9F5 (the same test's test-file reads).

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs with only an unrowed chain module changed, asserting
  tests/operator-docs.test.mjs is selected; run it red before the fix.
- The malformed extra-map cases (exit 2, a diagnostic, no selection) and the R16 inventory cases still pass.

## Investigation

Root-cause hypothesis: `tests/operator-docs.test.mjs:806` recursively reads every `chain/**/*.mjs`, but
`selectAffected` in `ops/test_affected.mjs` unions only exact map keys. The extra-map directory still accepts
only exact tracked paths, so rows cannot cover a new module. A CLI regression with only an unrowed chain module
changed should omit the docs test before a chain-module rule and select it afterwards; non-module chain files
and modules outside chain must retain their existing selection and unmapped diagnostics.

Confirmed: `node --test --test-name-pattern='docs walk|docs walk reader' tests/ops-test-affected.test.mjs`
failed before the fix in all three chain-module cases: turnaround selected only its own test, and the new
top-level and nested modules selected nothing. Both negative controls passed. A chain-module selection rule
addresses the recursive reader without changing exact-map parsing, inventory requirements or unmapped reporting.

Agent decision (2026-10-22, yolo): use the plan's permitted chain-module rule in ops/test_affected.mjs. Why: exact-path extra rows cannot represent a recursive walk or future modules; this part reaches installed selectors after the next orbit update. Alternatives: enumerate current modules in an extra map (rejected: the next new module recreates the gap); add glob syntax to extra maps (rejected: expands parser and inventory scope and still requires an update).
