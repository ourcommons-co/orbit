---
id: T-MVQBS23CM2DU
title: Refuse BACKLOG dispatch when batch claim errors leave holds unknown
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A malformed batch run.json or complete log record leaves an otherwise ready task out of Ready to dispatch and makes the guard refuse with the unreadable run identity, including with outside-program enabled. The named regression fails on the parent and passes after the fix.
    check:
      command: "grep -q 'BACKLOG refuses unreadable batch claims' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: Healthy live and stopped runs, absent runs roots, launch.lock, program reservations and the live collector without a ledger retain their behavior. Fixtures stay under temporary HOME and scratch roots; the unreadable-claims refusal makes no launch or publication calls.
    check:
      command: "grep -q 'BACKLOG refuses unreadable batch claims' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head ci-ok passes with its run id, head SHA and result recorded in the PR body.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a17c35-3519-7c71-8c45-81770d334dc0, usage: { input: 82964, cache_read: 1838592, output: 9714 } }
---

Found during T-MVQAHVHW8QZ9's sibling review. `ops/backlog_view.mjs:736` stores
`live.batchErrors`, but `guard` at line 599 and `lensMembers` at line 304 only
refuse unknown program holds. An unreadable batch disappears from claims and its
task can dispatch twice. A direct probe with a TODO agent row, `parseLive('')` and
`batchErrors: { 'broken-run': 'invalid run log JSON at line 1' }` returned
`{ action: 'dispatch', why: '', where: '' }`. Backlog/archive and relevant git-log
searches found no duplicate. T-MVQAHVHW8QZ9 owns REFRESH; this task owns BACKLOG.

## Tests that prove it

Add `BACKLOG refuses unreadable batch claims` beside the batch claim cases in
tests/ops-backlog.test.mjs. Reuse repoFixture and runDir, corrupt run.json and a
complete newline-terminated log record, scan live, and assert guard refusal,
diagnostic identity and no ready rows or dispatch side effects. Cover both normal
and outside-program guard requests. Record the parent failure before implementing.
Keep healthy/stopped cases separate from corrupt fixtures: the current combined
batch test expects a stopped task to dispatch even while other runs are unreadable.

## Hypothesis to confirm

The scan preserves batchErrors but decision paths never consume them. Confirm the
named test fails on the parent, then consult the routed design map before fixing.
Inspect launch.lock's directory sentinel and existing filters in
recordOutsideDispatch and REFRESH; exclude only that sentinel. Keep program start
admission and reservation semantics unchanged. This is a violated invariant to
encode as a guard/test, not a memory lesson.

## Reproduction and root-cause hypothesis

Parent: `9fbe4cd8df361b1ff95ebb52be56028409c47a04` (production code unchanged).
`node --test --test-name-pattern='BACKLOG refuses unreadable batch claims' tests/ops-backlog.test.mjs`
exited 1: malformed run.json, a complete invalid log record, and a directory with
no plan each returned `dispatch` instead of `refuse`; the dispatch-path case also
failed to report unknown holds. The scanner assertions passed first: each error
was preserved under its run identity and its claims were empty.

Hypothesis before implementation: `ops/backlog_view.mjs:736` preserves batch scan
errors, but `lensMembers` at line 304, `guard` at line 601 and `draw` at line 677
consume only program errors. This turns unknown batch holds into apparent freedom.
Consuming batch errors at these decisions should make the named test pass without
changing claim collection or reservation semantics; continued dispatch after that
change would refute this hypothesis. `plugin/lib/launch-lock.mjs` uses the
`launch.lock` directory sentinel; REFRESH and `recordOutsideDispatch` exclude only
that exact name from batch errors.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
All searches used the assigned session and `--hybrid --rerank`.
Queries, project first:
- project: "What broke when BACKLOG batch claim scan errors were treated as no holds?"
- testing-and-verification: "Prefer regression tests that reproduce unreadable claim state and assert refusal before dispatch side effects"
- code-design-and-refactoring: "Prefer one shared unknown-holds diagnostic for guard, ready filtering and headers when claim scans return errors"
- reliability-and-operations: "Prefer refusing dispatch when batch holds are unknown, excluding only an explicit launch lock sentinel"

Unavailable: all four searches exited 1 because the configured embedding Python
executable does not exist. No results were returned and no entries were read.

## Agent decisions

Agent decision (2026-10-27, yolo): Share the unreadable-holds diagnostic across BACKLOG's guard, Ready lens and headers, excluding only launch.lock. Why: keeps refusal and its explanation consistent while preserving raw scan errors and program admission. Alternatives: filter scanner errors globally (rejected: changes other callers and loses diagnostic evidence); throw from live collection (rejected: would prevent WORKTREES from publishing facts without a ledger).

## Cause and verification

The hypothesis was confirmed: the shared `holdsUnavailable` check makes the
regression pass and preserves scanner output. The guard checks unknown holds before
the outside-program override; the same check removes Ready rows and identifies the
unreadable run in every lens header. Healthy/stopped fixtures are separate from
corrupt fixtures, and only the exact launch.lock sentinel is ignored.

The named regression and adjacent batch/program tests passed (10 tests, exit 0),
including the real dispatch path stopping before agent selection, launch or program
handoff, and the collector retaining worktree/program facts without a ledger.

## Found work

Reviewed `readBatchRuns`/`scanBatchClaims` consumers, the BACKLOG guard and lenses,
REFRESH, `recordOutsideDispatch` and program start admission. REFRESH and program
admission already reject per-run errors. The runs-root catch that hides enumeration
failures is already tracked as T-MVQBS29NWSAF, "Report batch runs-root read failures
instead of returning empty claims"; no duplicate minted. Program reservations and
admission remain unchanged.

CI found work: T-MVQDHN20F4NJ, "Wait for complete PTY registry publication in the
ownership race test" (2 points, no dependencies). Run 40466907309 failed only the
macOS owned-fork fixture's registry-read assertion; its isolated local rerun
passed. The new task records the publication-window hypothesis and deterministic
regression to write; this change does not modify that fixture.

Lesson: none. The violated invariant is now covered by the guard and regression.
