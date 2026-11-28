---
id: T-MVSYFLD41C8R
title: Select the tests that import or read a chain module when no coverage row routes them
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A guard in tests/review-inventory.test.mjs, 'R16: every chain module a test imports or reads by path selects that test', fails while any tracked test imports, reads or spawns this repository's chain/**/*.mjs file and no coverage map routes that file to it; it is red on the parent commit (the pairs listed below) and green after the rows land."
    check:
      command: "grep -q 'R16: every chain module a test imports or reads by path selects that test' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A failure mode beside it, 'a chain module imported, read or spawned by path is reported until a row routes it; a fixture file is not': over a fixture tracked set, an unrouted `from '../chain/x.mjs'` import, `read('chain/x.mjs')` and `path.resolve('chain/x.mjs')` spawn are each reported, a routed one is not, and a `join(tmp, 'chain/x.mjs')` off a temporary repository is not."
    check:
      command: "grep -q 'a chain module imported, read or spawned by path is reported until a row routes it' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "A chain/program.mjs-only change makes `orbit test affected` list tests/program.test.mjs, tests/program-boundary.test.mjs, tests/program-check.test.mjs, tests/program-runtime.test.mjs, tests/ops-program-watch.test.mjs and tests/start.test.mjs: a named case in tests/test-affected.test.mjs, 'CLI selects every test that imports chain/program.mjs for a chain/program.mjs-only change', commits the change in a fixture checkout and asserts the selection; it fails on the parent commit."
    check:
      command: "grep -q 'selects every test that imports chain/program.mjs for a chain/program.mjs-only change' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a186db-621e-77e3-b4cd-adfae1163f60, usage: { input: 81356, cache_read: 1031680, output: 9368 } }
---

**What is wrong.** Many tests import, read or spawn a chain module by path, but no coverage row routes that module to
them, so `orbit test affected` skips them when the module changes and the failure first shows in CI. A chain/program.mjs
change selects only tests/program-state, orbit-status, operator-docs and static-safety, though tests/program.test.mjs,
program-boundary, program-check, program-runtime, ops-program-watch and start import it.

R16 in tests/review-inventory.test.mjs guards doc reads and config reads (BF-MVR6JA8UFKQ1), not runtime-module reads,
and BF-MVRYN3BUB0W5 covers only modules a docs/research script imports. The project map's
PH32C17AD74DE4DF695502-S1-RUNTIME_READS_NEED_MAP_ROWS states the convention this breaks.

Found by BF-MVR13ELFL3MI (bugfix step 7), which mapped chain/run.mjs and chain/start.mjs to
tests/program-pm-practice.test.mjs. A scan at its head (2026-10-29) found 57 unrouted test/module pairs. The form in
parentheses is how the test names the file: an `import`, a `read(...)`/`readFileSync(...)`, a join off the repository
root, or a `path.resolve('chain/...')` spawn run from the repository root. Re-derive them with the guard; do not trust
this list once main moves.

- chain/backlog_records.mjs: ready (import)
- chain/base-verdict.mjs: ci-workflow (import, root join)
- chain/claude-agent.mjs: resume-research (read)
- chain/context-pct.mjs: review-chain (import)
- chain/headroom.mjs: ops-load, program-state (import); program-spec (import, read)
- chain/held-process.mjs: program (import)
- chain/plan-check.mjs: harnesses, launch-agent, playbook, program-spec, ready, run, start, voyager-design (import);
  program-check (spawn)
- chain/program-check.mjs: program-state, program, voyager-design (import); program-brief (root join)
- chain/program-events.mjs: program-boundary, program (import)
- chain/program-model.mjs: chain-usage, program-boundary, program (import)
- chain/program-ready.mjs: program-check (import)
- chain/program-records.mjs: program (import)
- chain/program-runtime.mjs: chain-env-isolation, program-boundary, program-state, program, run, templates (import)
- chain/program-start.mjs: program-boundary (import)
- chain/program.mjs: ops-program-watch, program-runtime, start (import); program-boundary, program-check, program
  (import, spawn)
- chain/program_brief.mjs: design-map-brief, design-map-study, program (import)
- chain/ready.mjs: review-chain, start (import)
- chain/run.mjs: chain-env-isolation, harnesses, launch-agent (import); program-spec (import, read)
- chain/start.mjs: run (import); program-boundary (spawn)
- chain/transports/run-dir.mjs: harnesses, program-state, program (import)
- chain/usage-limit.mjs: program-spec (read)
- chain/usage.mjs: program-boundary (import)

**Root-cause hypothesis.** Rows were added per reported gap; no guard keeps chain-module readers routed, so each new
import or path read lands unmapped. Confirm with AC1's guard on the parent commit: it must list these pairs.

**Fix shape (the implementer confirms).** Add an R16 case built on `unroutedReads` and `namedPaths` in
tests/review-inventory.test.mjs, filtered to tracked `chain/**/*.mjs`. Count relative imports and root-joined paths.
Count a whole quoted path only in a bare read or a `path.resolve` spawn, since tests/test-affected.test.mjs and others
write 'chain/run.mjs' into fixture checkouts (the same split the config guard makes with `whole: false`). Add the rows
it reports to one small map under tests/fixtures/review-coverage-extra/, listing only tests beyond each file's primary
row (PH923AF062EE8329C45C6B-S1-EXTRA_MAP_ROWS_LIST_BEYOND_PRIMARY). Widening the guard to ops/ and plugin/ modules is a
candidate follow-up, not this task.

## Tests that prove it

- The reported input as its own named case: AC1's live guard over this repository, and AC3's fixture checkout with one
  commit changing chain/program.mjs (the shape of 'CLI selects program-pm-practice for a chain/run.mjs or
  chain/start.mjs change'), each red on the parent commit.
- A failure mode: AC2's fixture-set case, where an unrouted import, read and spawn are each reported and a fixture's
  join off a temporary repository is not, beside 'a doc read by a quoted, relative or root-joined path is reported
  until a row routes it; a fixture's file is not'.

## Investigation

Parent: `4791f63821987e63983452d5b7216f0d47d1fb9f`. Before changing any coverage map, ran
`node --test --test-name-pattern='R16: every chain module|a chain module imported|CLI selects every test that imports chain/program' tests/review-inventory.test.mjs tests/test-affected.test.mjs`.
The live guard and committed-change CLI regression failed; the fixture exclusion case passed (2 failures, 1 pass).
The guard reported all 57 pairs above plus `chain/plan-check.mjs: tests/batch-briefs.test.mjs` and
`chain/ready.mjs: tests/ops-backlog.test.mjs`, 59 in total. The CLI selected only operator-docs, orbit-status,
program-state and static-safety; all six specified importers were missing.

Hypothesis before the fix: selection unions exact-path map rows (`ops/test_affected.mjs:57-58`), but the primary
`chain/program.mjs` row (`tests/fixtures/review-coverage.json:42`) and extra row
(`tests/fixtures/review-coverage-extra/chain.json:12`) name only program-state and orbit-status. R16 had guards
for docs and config reads only. Missing reader rows, rather than CLI diff detection, cause these omissions.
The 59 guard diagnostics and the fixture's verified one-file commit confirm this; a complete map with missing CLI
selections would refute it. The fix will add only the reported reader rows and retain the guard to detect recurrence.

The fix adds `tests/fixtures/review-coverage-extra/chain-module-readers.json`: 59 missing readers across 22 modules,
without repeating primary or existing extra routes. The R16 case reuses namedPaths, rootBinding and unroutedReads;
whole paths count only in bare reads or path.resolve calls, keeping fixture writes and temporary-root joins out.
The same three named tests now pass. AC1 and AC2 each pass the complete review-inventory file (17 tests);
AC3 passes the complete test-affected file (22 tests). AC4 stays pending final-head ci-ok evidence in the PR body.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queried through MCP, project first:
- Project: "What broke when runtime module reads lacked review coverage rows for orbit test affected?"
- Project: "Why do runtime reads need map rows and extra coverage rows list only tests beyond the primary row?"
- testing-and-verification: "Prefer a failing regression and a live coverage invariant guard when missing test routing hides runtime module readers."
- code-design-and-refactoring: "Prefer reusing existing path readers and declarative coverage maps over adding dependency discovery to a test-selection CLI."
- reliability-and-operations: "Prefer an automated invariant check that reports missing coverage routes before CI failures over repeatedly repairing individual omissions."

- PH923AF062EE8329C45C6B-S1-EXTRA_MAP_ROWS_LIST_BEYOND_PRIMARY: applied: the new extra map contains only missing readers beyond the primary row.
- PH8D39452149CCEF28E69D-S1-EXTEND_EXTRA_MAP_EXECUTION_CALLERS: applied: add extra rows, preserving the selector and primary map; source-read assertions are explicitly in this task's scope.
- WELC-11-SIMPLIFY_SKETCHES_REMOVE_DUPLICATION: applied: fixture and live tests exercise unroutedReads with chainReads, reusing namedPaths and rootBinding.
- none found (reliability-and-operations): returned agent recovery/retrieval entries do not fit this coverage-map invariant.

## Agent decisions

Agent decision (2026-10-29, yolo): route the live guard's 59 pairs in one new extra map and keep the guard scoped to chain modules. Why: the current parent has two additional root-joined readers beyond the brief's 57, and the existing selector already unions the maps. Alternatives: add only the listed 57 (rejected: leaves verified readers unrouted); widen this fix to ops/plugin modules (rejected: separate scope, captured as found work).

## Found work

BF-MVTB82SU8F8Y — Select tests that import ops or plugin modules without coverage routes (3 points, depends on this task).
A sibling scan found 144 unrouted relative-import pairs; the task records repro examples and guard/CLI/failure-mode
criteria. Existing T-MVT4QUB1K34K covers ops spawns and T-MVT4QUJM23C0 covers template readers.

Lesson: none — the violated invariant is captured by the new R16 guard.
