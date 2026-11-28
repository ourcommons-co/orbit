---
id: BF-MVTHB3NU2BYH
title: Select tests that import ops modules inside spawned node eval programs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named CLI case commits one changed module at a time in fixture checkouts: ops/backlog_cli.mjs selects tests/ops-brainstorm.test.mjs and ops/stranded_tasks.mjs selects tests/backlog-cli.test.mjs. Both tests execute imports inside spawned node -e programs. Demonstrate failure on parent maps, then add only missing readers to a dedicated extra map without changing the primary map or selector."
    check:
      command: "grep -q 'CLI selects tests importing ops modules inside node eval programs' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A named unrelated-change case commits notes.txt with both eval-import readers present and asserts neither is selected; keep the one-module diff and read-only selection assertions in AC1."
    check:
      command: "grep -q 'CLI excludes node eval import readers for an unrelated change' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a8c-6153-7b23-a22e-c961f86bb0c4, usage: { input: 76547, cache_read: 1041792, output: 7733 } }
---

Found during T-MVT4QUB1K34K on parent 2128311ad6ec9d80e8ba7c50b1b2bcfb81b950e0: two tests run ops
modules through generated imports inside spawned node --input-type=module -e programs, but no coverage map
routes those modules to the tests:

- tests/ops-brainstorm.test.mjs:1112-1118 spawns a program importing ops/backlog_cli.mjs via
  JSON.stringify(new URL('../ops/backlog_cli.mjs', import.meta.url).href).
- tests/backlog-cli.test.mjs:1390-1391 spawns a program importing ops/stranded_tasks.mjs via
  JSON.stringify(join(OPS, 'stranded_tasks.mjs')).

Hypothesis: explicit maps lack these execution readers; the ops spawner guard excludes embedded program strings
because they are imports rather than literal script argv paths. Verify both call sites still execute the imports,
subtract current primary and extra routes, and reproduce the two one-file-change CLI failures before adding rows.
No general JavaScript dataflow analysis or eval-program parser is required. Keep scope to these two verified pairs.

Related: BF-MVTB82SU8F8Y covers direct literal relative imports, not generated import expressions;
T-MVT4QUB1K34K covers literal ops script paths inside spawn/cli calls. Neither is a prerequisite for these rows.

## Tests that prove it

- AC1: named committed-change fixture regression in tests/test-affected.test.mjs, with both reader files present
  before the change and an assertion that only the named module changed. Red on parent maps, green with rows.
- AC2: named unrelated notes.txt commit selects neither reader, guarding against unconditional selection.

Agent decision (2026-10-29, yolo): capture the two generated eval-import routes as an independent two-point bugfix. Why: their executed modules are verified but outside literal spawn and direct-import guards. Alternatives: expand the current spawner guard to parse embedded programs (rejected: changes its explicit scope); fold into BF-MVTB82SU8F8Y (rejected: generated import expressions are outside its direct literal-import criteria).

## Reproduction and root cause (2026-10-30)

On dispatch parent `1485336fac16bfda2201dd189bab6637b8b61ffb`, added the two named CLI regressions before
changing any map. Ran:

```sh
node --test --test-name-pattern='CLI (selects tests importing ops modules inside node eval programs|excludes node eval import readers for an unrelated change)' tests/test-affected.test.mjs
```

Exit 1: both module-only subtests failed with the expected missing reader; the unrelated notes.txt case passed.
Both readers existed at the fixture base, and each committed diff contained only the named module.
Auditing the primary map and every extra map confirmed neither requested pair was already routed.

Root-cause hypothesis, recorded before the fix: `ops/test_affected.mjs:55-57` unions explicit rows, but no row
names these two execution readers. `tests/ops-brainstorm.test.mjs:1112-1116` imports backlog_cli.mjs inside its
spawned eval program; `tests/backlog-cli.test.mjs:1392-1394` imports stranded_tasks.mjs inside its spawned eval
program. The inventory fixtures at `tests/review-inventory.test.mjs:354-357,395-396` deliberately exclude
generated imports and embedded programs from the direct-import and literal-spawner guards. Two extra rows
should make both module-only cases pass while leaving the unrelated case green. Failure after those rows, or
an existing route found in the audit, would refute this hypothesis.

Agent decision (2026-10-30, yolo): add only the two missing pairs in a dedicated ops-node-eval-importers extra map and reuse committed-change fixtures. Why: the union audit and two red CLI subtests isolate absent rows. Alternatives: extend the selector or parse eval programs (rejected: outside the verified two-pair scope); edit the primary map (rejected: would replace existing primary readers).

Confirmed: adding just those rows makes all four focused tests pass (exit 0); the primary map and selector are
unchanged. The existing execution cases also passed:

```sh
node --test --test-name-pattern='seedling backlog mint and status writes pass both sandboxes|mint cuts chore/mint-' tests/ops-brainstorm.test.mjs tests/backlog-cli.test.mjs
```

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries, in consultation order (all used this dispatch's design-map session):

- Project: "why were explicit extra coverage maps chosen for test affected execution readers"
- testing-and-verification: "Prefer committed one-module CLI regressions and unrelated-change controls when verifying affected-test coverage rows"
- code-design-and-refactoring: "Prefer explicit missing dependency rows over expanding a parser when fixing two verified eval-import routes"
- reliability-and-operations: "Prefer read-only test selection and fail-loud malformed-map checks when extending coverage maps"

- PH923AF062EE8329C45C6B-S1-EXTRA_MAP_ROWS_LIST_BEYOND_PRIMARY: applied: the dedicated extra map adds only readers absent from the primary and existing extra maps.
- PH359B1E2AFA16A4083279-S1-EXTRA_MAP_MALFORMED_REFUSAL: applied: retain and run malformed-map refusal and inventory checks in ops-test-affected and review-inventory.
- SEAG-09-CODE_IS_A_LIABILITY: applied: reuse project/commitOnly fixtures and existing map union; no parser or selector changes.
- none found (reliability-and-operations): no returned applies_when matched this two-row fixture change.

Read three entries total: two testing-and-verification project entries and one code-design-and-refactoring entry.

## Found work

Searched generated imports in tests and checked nearby execution readers against the union. Existing routes cover
ops/seedling.mjs -> ops-brainstorm, ops/style.mjs -> brand and ops-ui, ops/einstein_schedule.mjs -> einstein-schedule,
and the ops-contrast generated module imports. No additional missing pair verified; no new task minted.

Lesson: none. The violated selection invariant is now covered by committed-change regressions.

## Acceptance evidence

AC1 and AC2: both exact criterion commands exited 0, with 33 tests passing on each run. The focused regression
failed before the rows and passed after them. AC3 stays unset locally: proposed closure is conditional on the
final PR head's required ci-ok check; its run ID, head SHA and result will be recorded in the PR body.
