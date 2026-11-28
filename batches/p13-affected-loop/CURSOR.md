# Cursor: p13-affected-loop

Run 2026-10-27-1-affected-loop-0-1 (program 2026-10-27-1, stage affected-loop). Last unit done: 4.

## Unit 1: t-mvkxjzq2138y

- T-MVKXJZQ2138Y: closed in PR #818 (merged as de7d0052). New extra map
  tests/fixtures/review-coverage-extra/standing-grant.json maps batches/STANDING-GRANT.md to
  tests/batch-briefs.test.mjs and tests/program-pm-practice.test.mjs (both read `config.chain.standingGrant.file`),
  plus a row naming itself. ops/test_affected.mjs is unchanged. Cause confirmed at 0aacf228 (the CLI returned `[]`).
- Tests: tests/test-affected.test.mjs 'CLI selects batch-briefs for a batches/STANDING-GRANT.md-only standing grant
  change'. Its `project(t)` fixture now also carries a `chain.standingGrant` and writes both reader stubs.

## Unit 2: t-mvkys8cosvc5

- T-MVKYS8COSVC5: closed in PR #819 (merged as 443a28c6; `ci-ok` run 40572761340 green on attempt 2). The chain rule in
  ops/test_affected.mjs:52 goes from `/^chain\/.+\.mjs$/` to `/^chain\/.*\.mjs$/`, the operator-docs walk's own filter
  (tests/operator-docs.test.mjs:1027), so a bare chain/.mjs selects that test. docs/BATCH.md says so. Red at 0d16f7ed.
- Tests: tests/ops-test-affected.test.mjs 'R16: docs walk selects operator-docs for an added|edited chain/.mjs without
  a row', 'R16: a malformed extra map still refuses a chain/.mjs change with no selection', and chain/.json and
  lib/.mjs rows in the 'docs walk selection for a new ...' table.

## Unit 3: t-mvnf9lezuqle

- T-MVNF9LEZUQLE: closed in PR #820 (merged as 8536240c). No selector or map change:
  the row in tests/fixtures/review-coverage-extra/design-map-routing.json landed in 1b1e18cc, after the task's mint
  (64a3291c), and already selects tests/design-map-dev.test.mjs for ops/design_map.mjs. Red with that row removed.
- Tests: tests/test-affected.test.mjs 'CLI: design_map.mjs selects the dev-set test for an ops/design_map.mjs-only
  change' and 'CLI does not select the dev-set test for an unrelated change'.

## Unit 4: t-mvnsuqs6jgv7

- T-MVNSUQS6JGV7: closed in the unit's PR, conditional on its final head's green `ci-ok`. New extra map
  tests/fixtures/review-coverage-extra/task-dispatch.json maps each templates/kinds/<kind>.md to tests/templates.test.mjs
  and tests/yolo-briefs.test.mjs, ops/task_brief.mjs to tests/dispatch-headless.test.mjs, plus a row naming itself.
  ops/test_affected.mjs is unchanged. Red at fd517ca5 (7 of 15 CLI cases).
- Tests: tests/test-affected.test.mjs 'CLI: a templates/kinds/<kind>.md-only change selects the kind-template readers'
  (one per shipped kind; 'the kind-template cases cover every shipped kind' fails on a new kind), 'CLI: an
  ops/task_brief.mjs-only change selects the headless-dispatch test' and 'CLI does not select the dispatch regressions
  for an unrelated change'.

## For the next units

- Unit 2's selector rule reaches the installed `orbit test affected` after the next `orbit update`; the CLI tests run
  the worktree's own reader, so use `./bin/orbit test affected` in a worktree until then.
- Left: none; the plan's four units are done. Dropped: none.
- Found: a .orbit/config.json-only change selects only tests/batch-briefs.test.mjs, though tests/program-pm-practice.test.mjs:42-44 also reads the repository's config (chain.standingGrant.file) and the grant it names; the other tests that read the repository's own config were not surveyed.
- Found: R16's doc-read guard (tests/review-inventory.test.mjs, unroutedDocReads) sees only quoted paths under docs/, chain/briefs/ or a top-level *.md, so a test that reads a file through a config key (chain.standingGrant.file, chain.programGrant.file under batches/) needs its row by hand; a guard resolving those keys would have caught T-MVKXJZQ2138Y and BF-MVK4JI81658D.
- Found: tests/design-map-dev.test.mjs imports docs/research/design-map-dev/evaluate.mjs, which imports ops/design_map_embeddings.mjs, ops/design_map_vectors.mjs, ops/design_map_resident.mjs and ops/design_map_rerank.mjs (evaluate.mjs:9-12); a change to any of the four does not select the dev-set test (only ops/design_map.mjs and lib/design-map-search-row.mjs have rows for it).
- Found: a templates/kinds/<kind>.md-only change does not select tests/orbit-skills.test.mjs, which mints a task of every kind with that kind's required tags (TEMPLATES[kind].required, tests/orbit-skills.test.mjs:104) and runs `orbit backlog lint` on it.
- Found: an ops/task_brief.mjs-only change selects none of the seven other tests that spawn it: tests/yolo-briefs.test.mjs:21, tests/batch-briefs.test.mjs:111, tests/design-map-brief.test.mjs:97, tests/design-map-study.test.mjs:669, tests/design-map.test.mjs:2516, tests/backlog-cli.test.mjs:1430 and tests/templates.test.mjs:162.
