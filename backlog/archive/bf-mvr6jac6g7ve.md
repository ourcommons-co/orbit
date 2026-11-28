---
id: BF-MVR6JAC6G7VE
title: Select tests/design-map-dev.test.mjs for the ops modules its evaluator imports
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-affected-loop-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to any one of ops/design_map_embeddings.mjs, ops/design_map_vectors.mjs, ops/design_map_resident.mjs and ops/design_map_rerank.mjs makes `orbit test affected` list tests/design-map-dev.test.mjs. A named test in tests/test-affected.test.mjs, 'CLI selects the dev-set test for a change to a module its evaluator imports', commits a change to each in a fixture checkout (the shape of 'CLI: design_map.mjs selects the dev-set test for an ops/design_map.mjs-only change') and asserts the selection; it fails on the parent commit."
    check:
      command: "grep -q 'selects the dev-set test for a change to a module its evaluator imports' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Each of the four modules names tests/design-map-dev.test.mjs in a row under tests/fixtures/review-coverage-extra/."
    check:
      command: "node -e \"const fs=require('fs'),d='tests/fixtures/review-coverage-extra/';const rows=fs.readdirSync(d).filter(f=>f.endsWith('.json')).flatMap(f=>Object.entries(JSON.parse(fs.readFileSync(d+f,'utf8'))));const has=k=>rows.some(([p,t])=>p===k&&[].concat(t).includes('tests/design-map-dev.test.mjs'));process.exit(['embeddings','vectors','resident','rerank'].every(m=>has('ops/design_map_'+m+'.mjs'))?0:1)\""
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** tests/design-map-dev.test.mjs imports docs/research/design-map-dev/evaluate.mjs, which imports
ops/design_map_embeddings.mjs, ops/design_map_vectors.mjs, ops/design_map_resident.mjs and
ops/design_map_rerank.mjs (evaluate.mjs:9-12). A change to any of the four does not select the dev-set test: only
ops/design_map.mjs and lib/design-map-search-row.mjs have rows for it. At this boundary the maps route the four to
tests/design-map.test.mjs (and embeddings also to tests/program-brief.test.mjs), never to the dev-set test.

Found by run 2026-10-27-1-affected-loop-0-1, unit 3 (T-MVNF9LEZUQLE, which added the ops/design_map.mjs row). Minted
at the affected-loop stage-end boundary of program 2026-10-27-1 (mint slot 11).

**Root-cause hypothesis.** The selection follows coverage rows, not the test's import graph, and nobody added rows for
the evaluator's transitive imports. Confirm with AC1's test on the parent commit.

**Fix shape (the implementer confirms).** Add the four rows to the extra-maps directory, beside T-MVNF9LEZUQLE's row.
Bugfix step 7: check other docs/research/** scripts that tests import for the same transitive gap, and list any as
found work.

## Tests that prove it

- The reported input as its own named case in tests/test-affected.test.mjs: one fixture commit per module, each
  selecting tests/design-map-dev.test.mjs (red on the parent commit).
- A failure mode: the existing 'CLI does not select the dev-set test for an unrelated change' still holds.

## Cause (confirmed 2026-10-28)

`selectAffected` (ops/test_affected.mjs:54-56) selects only through exact-path rows in the primary, extra and
extra-dir maps; it does not follow imports. tests/design-map-dev.test.mjs reaches the four modules only through
docs/research/design-map-dev/evaluate.mjs:9-12, and no row paired them with it. Reproduced before the fix with
`node --test --test-name-pattern='evaluator imports' tests/test-affected.test.mjs`: it failed on the first module with
`ops/design_map_embeddings.mjs: ["tests/design-map.test.mjs","tests/program-brief.test.mjs","tests/static-safety.test.mjs"]`.
The fix adds the four rows to tests/fixtures/review-coverage-extra/design-map-routing.json beside T-MVNF9LEZUQLE's
ops/design_map.mjs row, which is the input the selector reads; with them, all 16 tests in tests/test-affected.test.mjs
pass, including the unrelated-change case. Sibling scan (one level of each imported research script's relative
imports) found the same gap for eight more tests: minted as BF-MVRYN3BUB0W5.

Agent decision (2026-10-28, yolo): minted BF-MVRYN3BUB0W5 with origin { by: operator }, the CLI's default. Why: lint requires run and unit for an agent origin and this session is not a BATCH unit; the body names this task as its source. Alternatives: origin { by: agent } with invented run/unit (rejected: false provenance); a new origin field (rejected: lint refuses it and it would widen this bugfix's scope).
