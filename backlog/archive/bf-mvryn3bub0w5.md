---
id: BF-MVRYN3BUB0W5
title: Select each research-script test for the ops and lib modules its script imports
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test in tests/test-affected.test.mjs, 'every research script a test imports selects that test for the modules it imports', walks each tests/*.test.mjs, follows its imports of docs/research/**/*.mjs one level into their relative .mjs imports, and asserts a coverage row (primary, extra or extra-dir map) names the importing test for each. It fails on the parent commit with the gaps listed below and passes once their rows are added."
    check:
      command: "grep -q 'every research script a test imports selects that test for the modules it imports' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** `orbit test affected` selects by exact-path coverage rows (ops/test_affected.mjs `selectAffected`),
not by import graph. Several tests import a docs/research/** script that itself imports ops/, lib/, plugin/ or other
research modules, and no row routes those modules to the importing test, so an edit there skips it locally.
BF-MVR6JAC6G7VE fixed this for tests/design-map-dev.test.mjs (evaluate.mjs's four ops imports); its sibling scan
(one level: each research script's own relative imports) found these gaps on 2026-10-28:

- tests/design-map-brief-retrieval.test.mjs via design-map-brief-retrieval/measure.mjs: lib/design-map-brief.mjs,
  lib/design-map-routing.mjs, ops/backlog_cli.mjs, ops/design_map.mjs, plugin/lib/config.mjs
- tests/design-map-combined.test.mjs via design-map-combined/answers.mjs and measure.mjs: ops/design_map.mjs,
  ops/design_map_distill.mjs, ops/design_map_project.mjs, ops/design_map_confined.mjs, ops/design_map_embeddings.mjs,
  ops/design_map_rerank.mjs, ops/design_map_resident.mjs, ops/design_map_vectors.mjs, and the research modules
  design-map-dev/evaluate.mjs, compare-lexical.mjs, compare-models.mjs, compare-rerank-inputs.mjs
- tests/design-map-faithfulness.test.mjs and tests/project-map-faithfulness.test.mjs via the faithfulness audit.mjs
  scripts: ops/design_map.mjs, ops/design_map_segment.mjs (project: also ops/design_map_distill.mjs,
  ops/design_map_project.mjs)
- tests/design-map-retrieval.test.mjs via design-map-retrieval/evaluate.mjs: ops/design_map.mjs,
  ops/design_map_embeddings.mjs, ops/design_map_rerank.mjs, ops/design_map_vectors.mjs
- tests/design-map-rfc-citation-ranges.test.mjs and tests/design-map-rfc-procedure-repair.test.mjs:
  docs/research/design-map-rfc-value/freeze.mjs, ops/design_map_sources.mjs (citation ranges: also ops/design_map.mjs)
- tests/design-map-rfc-value.test.mjs and tests/design-map-ui-spec-intake.test.mjs via rfc-value/pilot.mjs:
  ops/brainstorm.mjs; ui-spec-coverage and ui-spec-intake also docs/research/design-map-rfc-value/freeze.mjs
- tests/operations-routing-stdin.test.mjs via operations-routing.run.mjs: lib/codex-agents.mjs, lib/is-main.mjs,
  plugin/lib/installed.mjs

Rerun the scan before fixing: some rows may have landed since, and each gap should be confirmed as a real import the
test exercises (a test that imports a script only for a constant may not need every module).

**Fix shape (the implementer confirms).** Add the missing rows to tests/fixtures/review-coverage-extra/, and keep the
AC1 test as a guard so the next research script that imports a module cannot reopen the gap. Full transitive
closure is out of scope: it reaches nearly every module through plugin/lib/config.mjs.

## Tests that prove it

- The reported input: the AC1 guard, red on the parent commit with the gaps above.
- A failure mode: 'CLI does not select the dev-set test for an unrelated change' and the batch-briefs unrelated-change
  test still hold, so the new rows do not widen selection for unrelated files.

## Cause

Reproduced 2026-10-28: `node --test --test-name-pattern='every research script' tests/test-affected.test.mjs` failed
on the parent tree with 62 unrouted (module, test, script) entries, 53 distinct (module, test) rows: every gap above, plus ones landed since the scan
(tests/design-map-retrieval-fresh.test.mjs through retrieval-fresh/rank.mjs, judge.mjs and design-map-combined/measure.mjs,
including ops/design_map_maps.mjs; tests/project-map-faithfulness.test.mjs also through design-map-faithfulness/audit.mjs;
tests/aristotle-session.test.mjs through aristotle-session-codex-probe.mjs to tests/helpers/ops-fixture.mjs).

Hypothesis: `selectAffected` (ops/test_affected.mjs) unions exact-path rows only, and no map named these modules for
the test that reaches them through a docs/research script. Confirmed: the guard reads the same maps the selector reads
(primary, review-coverage-extra.json and the extra-dir files through `extraMaps`) and found no such row; it passes once
the rows are added. A static import evaluates the whole imported script, so each listed module runs in the test even
when the test uses one constant: every pair was kept. Rows go in each test's own extra-dir file (three new files:
design-map-faithfulness, project-map-faithfulness, design-map-retrieval); the selector is unchanged.

Agent decision (2026-10-28, yolo): route every one-level import, including a tests/helpers module, rather than only ops/lib/plugin modules. Why: the guard stays one simple rule, and each pair is a real module evaluated by the test. Alternatives: exempt tests/helpers and docs/research targets (rejected: edits there skip the test just the same); an import-graph walker in the selector (rejected: the project map's affected-set decision chose rows over a walker, and the closure reaches nearly every module through plugin/lib/config.mjs).
