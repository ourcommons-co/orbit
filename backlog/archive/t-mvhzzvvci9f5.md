---
id: T-MVHZZVVCI9F5
title: orbit test affected misses tests/operator-docs.test.mjs for a change to a test file whose text it asserts
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to only tests/program.test.mjs (and, case by case, tests/ready.test.mjs, tests/ops-chain-watch.test.mjs, tests/config.test.mjs or tests/scan.test.mjs) selects tests/operator-docs.test.mjs as well as the changed file. A named CLI case in tests/ops-test-affected.test.mjs, using Orbit's actual maps or rules, fails before the fix (only the changed test file selected) and passes after it; the R16 and malformed-extra-map refusal cases still pass."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A guard keeps the list complete: a test fails when tests/operator-docs.test.mjs reads a tracked tests/*.test.mjs file by literal path that a change to that file would not select it from. Check it red by removing one of the selections."
    check:
      command: node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-affected-loop-2-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, pr: 560, cycle_minutes: 16, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 2 of run 2026-10-21-2-affected-loop-0-1 (T-MVHB6MHIH3OW, PR #530), recorded in its unit-end:
"tests/operator-docs.test.mjs asserts the text of test files (tests/program.test.mjs, tests/ready.test.mjs,
tests/ops-chain-watch.test.mjs, tests/config.test.mjs, tests/scan.test.mjs), but a change to one selects only
itself, so renaming a pinned test name fails operator-docs first in CI."

Verified at the program boundary on 75407c1: tests/operator-docs.test.mjs reads tests/config.test.mjs (:703),
tests/scan.test.mjs (:707), tests/ready.test.mjs and tests/ops-chain-watch.test.mjs (:791-793) and
tests/program.test.mjs (:800) by literal path. PR #530's `unattributedSourcePaths` guard (:203-215) deliberately
skips tests/** (`notRuntime`), and both coverage maps key runtime paths, so nothing routes a test-file change to
operator-docs.

Decide the form from ops/test_affected.mjs and tests/review-inventory.test.mjs (whether a map may key a test
file, or a rule in ops/test_affected.mjs adds the reading test); prefer a form the installed reader already
reads. If CH-MVHVEQ9A9D2D (the merge-friendly extra map) has landed, use its form. Related: T-MVHZZW3LYFCV (the
same test's readdirSync walk of chain/), which can share the mechanism.

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs with only tests/program.test.mjs changed, asserting
  tests/operator-docs.test.mjs is selected; run it red before the fix.
- The guard of AC2 next to `unattributedSourcePaths` in tests/operator-docs.test.mjs, failing on a fixture source
  that reads an unselected test file.
- The malformed extra-map cases (exit 2, a diagnostic, no selection) and the R16 inventory cases still pass.

## Implementation evidence

Root-cause hypothesis: the selector already unions extra-map rows for test paths, but these five paths have no
row naming their text reader. The existing runtime guard deliberately excludes tests/**. A test-only CLI diff
selecting only itself, followed by the same diff selecting both tests after adding rows, confirms the hypothesis.

Agent decision (2026-10-22, yolo): add exact test-path rows in a dedicated extra-map file and guard literal test reads with the real selector. Why: the installed reader already supports these rows and the guard follows actual selection behavior. Alternatives: a hard-coded rule in ops/test_affected.mjs (rejected: exact rows express all five paths without waiting for an update); adding rows to the legacy single map (rejected: the merge-friendly directory is the current form and the legacy map only shrinks).

All five named CLI cases ran red before the rows (each selected only the changed test), then green. The source
guard reported all five missing rows before the fix; removing only the program-test row after the fix made it
report tests/program.test.mjs, and the row was restored. Its fixture also proves other-test-only rows, scalar and
list rows, the reader's automatic self-selection, untracked paths, helper paths and ./-prefixed literal reads.
The ./ case ran red during review, then green after path normalization. Existing malformed-map and
R16 refusals remain covered. The five literal reads and the already-mapped CI workflow test exhaust the tracked
test paths quoted by the live source; the chain-module walk remains unit 2's independent selector rule.

AC1: 61 tests passed. AC2: 37 tests passed. AC3 remains pending final-head ci-ok; its evidence belongs in the pull
request body, with no local suite-green mark or evidence-only commit.
