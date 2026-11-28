---
id: T-MVTFEG4ITQBP
title: Select the tests that reach kind template content through a runtime module
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [T-MVT4QUJM23C0]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A templates/kinds/ops-view.md-only change makes `orbit test affected` list tests/ops-backlog.test.mjs, whose draft-tag cases pin that template's required tags through ops/readiness.mjs; so does every other template whose required tags a test reaches through a runtime module (ops/readiness.mjs, ops/backlog_cli.mjs lint, ops/kind-gaps.mjs, ops/brainstorm_brief.mjs, ops/stranded_resume.mjs, chain/program_brief.mjs, chain/run.mjs), measured as below. A named test in tests/test-affected.test.mjs, 'CLI selects every test that reaches a kind template through a runtime module', commits each template change in a fixture checkout and asserts the measured readers; it fails on the parent commit."
    check:
      command: "grep -q 'CLI selects every test that reaches a kind template through a runtime module' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A failure mode beside it, 'CLI selects no transitive kind-template reader for an unrelated change': a notes.txt-only commit, with every measured reader present in the fixture, selects none of them."
    check:
      command: "grep -q 'CLI selects no transitive kind-template reader for an unrelated change' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18ac1-f226-7892-8e6a-c6b223b13b33, usage: { input: 288470, cache_read: 19886464, output: 78991 } }
---

**What is wrong.** T-MVT4QUJM23C0 routed each templates/kinds/<kind>.md to the tests that import ops/templates.mjs and
read a template's text (tests/fixtures/review-coverage-extra/templates-module-readers.json). Tests also reach a
template's content one module away: ops/readiness.mjs, ops/backlog_cli.mjs (lint), ops/kind-gaps.mjs,
ops/brainstorm_brief.mjs, ops/stranded_resume.mjs, chain/program_brief.mjs and chain/run.mjs import ops/templates.mjs,
so a test whose fixture depends on a kind's `required` tags breaks on a template-only change that selects none of it.

Observed (T-MVT4QUJM23C0, bugfix step 7): adding a fourth required tag to templates/kinds/ops-view.md fails three
cases in tests/ops-backlog.test.mjs ('draft tag: draftTag names each code ...', 'draft tag: the Ready lens shows
draft ...', 'draft tag: the view judges readiness on Orbit's built-in backlog only ...'). Its SPECIFIED criteria
(tests/ops-backlog.test.mjs, the `draft tag` block) cover view-test, docs-updated and suite-green, the template's
required tags, and a templates/kinds/ops-view.md-only change does not select tests/ops-backlog.test.mjs.

**Measure the set** rather than guess it: for each kind, add a probe required tag to its template on a scratch branch
and run the candidate tests (those importing or spawning the modules above, and those spawning ops/backlog_cli.mjs
lint over fixture tasks with criteria); record the failing files per kind. Route only those, in a dedicated extra map
(the primary map and the selector stay unchanged). Do not add a transitive import walker to the selector.

**Root-cause hypothesis.** Selection reads exact-path rows only (ops/test_affected.mjs), and the template rows name
direct readers; the transitive content readers were never measured. Confirm with AC1's test on the parent commit.

Related: BF-MVTB82SU8F8Y routes direct ops/plugin imports, not template content reached through them.

## Tests that prove it

- The reported input (templates/kinds/ops-view.md -> tests/ops-backlog.test.mjs) and every other measured pair as one
  named case in tests/test-affected.test.mjs, looping over the templates, red on the parent commit; ground each reader
  with an `assert.match` on the read or fixture that pins the template's tags.
- A failure mode: AC2's unrelated change, with every reader present in the fixture so the assertion is not vacuous.

## Investigation

Before the fix, `node --test --test-name-pattern='CLI selects every test that reaches a kind template through a runtime module' tests/test-affected.test.mjs`
exited 1 on parent dfbba20f1f0a640ff3ddfc405d1010488cfd8d0c: the ops-view-only commit selected backlog-cli, orbit-skills, readiness, templates and yolo-briefs,
but omitted ops-backlog. The test pins ops-backlog's SPECIFIED fixture (view-test, docs-updated, suite-green).

Hypothesis before changing the map: `selectAffected` unions only exact-path coverage rows; the template rows
cover direct readers but omit fixtures that reach required tags through runtime modules. The failing CLI case
confirms the missing selection. Per-kind required-tag probes should identify the dependent test files; unchanged
baseline failures would refute attributing a reader to that probe. A dedicated extra map should turn the regression
green without changing the selector or primary map.
The exact lookup is `ops/test_affected.mjs:55-56`; `ops/readiness.mjs:22-25` reports the missing tags produced by
`ops/kind-gaps.mjs:16-19`, and `ops/backlog_cli.mjs:398-402` reports the same gaps during lint.

## Sibling search

Searched all ops/chain imports of templates.mjs and the tests/helpers callers of the listed runtime modules.
brainstorm_brief, stranded_resume, program_brief and run consume TEMPLATE_POINTER, which contains paths and kind
names, not required-tag content. The additional chain/program-runtime consumer has the same pointer-only shape;
its candidates are included in the probes. task_brief's content readers already have dedicated dispatch routes.
No additional out-of-scope omission has been confirmed. The unmodified candidate baseline reproduced the
known ops-ui case "worktree picker refresh: controlled child scheduling preserves two real automatic generations"
with no WT_INITIAL publication before its PTY deadline. This is already tracked by BF-MVT5KLOACDTI; it is excluded
from required-tag attribution, and no duplicate task was minted.

## Measurement method

Used scratch branch `scratch/t-mvtfeg4itqbp-required-tag-probes`, starting at the parent above. Candidate discovery:
`rg -l '(readiness|kind-gaps|brainstorm_brief|stranded_resume|program_brief|backlog_cli|chain/run|backlog-fixture|latency-backlog-fixture)\.mjs' tests/*.test.mjs`,
excluding tests/test-affected.test.mjs (the selector regression, not a runtime consumer). This yielded 61 files,
including some conservative source-reference candidates and helper callers. Ran `node --test` with those explicit
files: baseline concurrency 4, bugfix concurrency 12, subsequent probes concurrency 8. The unchanged baseline
ran 2,446 cases: 2,445 passed and the known UI timing case above failed.

For each of the six kinds, inserted the following first item under `required:`, ran the candidates, and restored
the original bytes before the next kind:

```yaml
  - tag: probe-required
    text: Probe required-tag dependency.
    check_hint: node --test tests/probe.test.mjs
```

Agent decision (2026-10-30, yolo): after the full baseline and bugfix probe, run ops-ui's `NOT LANDED|BACKLOG|shared menu readers exit` cases and the other 60 candidate files in full for each remaining kind. Why: source inspection identifies NOT LANDED's actual stranded_resume import/spawns and BACKLOG's view path; the owner-exit case controls an unrelated loaded-run failure. Alternatives: repeat all unrelated UI timing cases for every kind (rejected: adds no coverage of these runtime readers); omit ops-ui entirely (rejected: loses real stranded_resume callers).

## Measured results

Names below mean `tests/<name>.test.mjs`. The table includes already-routed direct readers; the new map adds
only the missing pairs, not duplicates of the existing routes.

| Kind | Files failing because of the required-tag probe | New routes |
| --- | --- | --- |
| bugfix | backlog-cli, backlog-lint, backlog-refresh, readiness, templates | backlog-lint, backlog-refresh |
| docs | backlog-cli, backlog-lint, templates | backlog-lint |
| feature | acceptance-timeout, adopt, backlog-cli, backlog-lint, ops-test-affected, orbit-backlog, readiness, ready | acceptance-timeout, adopt, backlog-lint, ops-test-affected, orbit-backlog, ready |
| hook | none | none |
| ops-view | ops-backlog | ops-backlog |
| refactor | backlog-lint | backlog-lint |

18 measured pairs, 11 missing routes, eight additional readers. The ops-view probe reproduced exactly the three
reported draft-tag cases. backlog-lint reads this checkout's open tasks as well as its feature fixtures;
there were no open hook or ops-view tasks with criteria, so no corresponding backlog-lint failure. The copied
backlog-lint fixture explains ops-test-affected's feature dependency. Pointer-only consumers stayed green.

Non-tag failures, excluded from routing: the baseline's known worktree-picker PTY failure; a shared-menu
owner-exit timing assertion during bugfix; an EPERM timeout-control failure in the copied lint test during hook;
and the two 90-second leftover-trash timeouts during bugfix/ops-view/refactor. The repeated trash failures are
captured below as found work. The owner-exit and copied-lint cases passed separately with their respective bugfix/hook probes still present (one named test each, exits 0).

The complete named CLI regression was run with both new test names selected against the parent maps, before
adding any row: bugfix, docs, feature, ops-view and refactor failed with the 11 omitted readers; hook and the
notes-only control passed. Each kind has its own subtest and every reader is explicitly present on the fixture
base, including in the unrelated-change control. Source assertions ground each reader's tag fixture or real read.

## Found work

- T-MVUG0LYZ3O4B — Make the Voyager lint fixture exercise a discovered task (bugfix, 2 points, no dependencies).
  The feature probe stayed green in voyager-design despite its fixed feature tags. Its nf-fixture000001.md has
  a 13-character token, so readTasks returns zero tasks and lint returns []; a valid 12-character token returns
  one task. Minted with the repository's orbit-mint skill; correcting this fixture and adding its resulting
  template route is separate work. Do not route it here on an unmeasured assumption.
- T-MVUHIBY1GBD8 — Keep leftover-trash recovery tests bounded under host load (bugfix, 3 points, no dependencies).
  Repeated independent failures reached the 90-second subprocess timeout; the refactor probe recorded
  90,912.6625 ms and 91,977.441583 ms. Investigating the harness and preserving production priority policy is separate work.
- Existing BF-MVT5KLOACDTI covers the baseline worktree-picker PTY timing failure. No duplicate minted.
- The copied backlog-lint test already routes to ops-test-affected when its own source changes; only the
  measured feature-template route is missing and belongs in this task.

## Local verification

- The two named regressions passed after the map was added: 8 tests, 0 failures. The same command selecting
  both names failed on the parent maps as recorded above.
- Both isolated non-tag controls passed with their respective probe still present: shared-menu owner exit
  under bugfix, and the copied backlog-lint run under hook. The repeated 90-second trash failures are found work.
- `orbit backlog lint`, `orbit backlog lint --run-checks T-MVUG0LYZ3O4B` and
  `orbit backlog lint --run-checks T-MVUHIBY1GBD8` exited 0 with no already-passing check warnings.
  The found tasks' implementation checks remain unmet and their criteria are unmarked.
- `git diff --exit-code -- ops/test_affected.mjs tests/fixtures/review-coverage.json templates/kinds` exited 0.
- Final affected-file checks and suite-green evidence are recorded in the PR. AC3 remains unset locally;
  this task's closure is proposed conditional on final-head ci-ok and merge. No local full-suite run.

## Cause and fix

Confirmed cause: exact-path selection had no rows for 11 measured dependencies reached through readiness,
kind-gap validation and backlog lint. tests/fixtures/review-coverage-extra/templates-runtime-readers.json adds
only those missing pairs, plus its own map-reader row. The primary map, selector and templates are unchanged.
The regression tests all 18 measured pairs, asserts the exact per-kind set among additional readers, and keeps
all 11 distinct readers present for the notes-only negative control. Required-tag probes are fully restored.

Lesson: none. The violated selection invariant is captured by tests; the independent findings are backlog tasks.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted through MCP after the red regression and hypothesis; design retrieval reported degraded reranking
(missing credentials for the optional reranker, cross-encoder order used), not an unavailable map.
Queries, in order (project first, then one per routed domain):

- Project: "What broke when kind template required tags changed without selecting transitive readers in test_affected coverage maps?"
- testing-and-verification: "Prefer controlled mutation probes and a passing baseline over guessed dependencies when routing affected tests"
- code-design-and-refactoring: "Prefer explicit measured dependency rows over a transitive import walker when fixing missing affected-test selection"
- reliability-and-operations: "Prefer additive compatible coverage maps over changing a shared format when installed tools read repository data"

- PH359B1E2AFA16A4083279-S1-AFFECTED_LAUNCH_WRAPPER_MISSED_TESTS: applied: measure indirect readers and add explicit extra-map rows with committed-change CLI regression cases.
- PH9F01B7B59B67C088FCFE-S1-LIST_ROWS_BREAK_INSTALLED_AFFECTED_TOOL: applied: preserve the primary map and selector; add a dedicated extra map.
- SEAG-11-SIZE_AND_SCOPE_DISTINCT: applied: exercise the real selector in isolated git fixture checkouts, verifying selection rather than executing the selected suites in those fixtures.
- none found (code-design-and-refactoring and reliability-and-operations design queries): returned applicability conditions did not fit this map-only change.
