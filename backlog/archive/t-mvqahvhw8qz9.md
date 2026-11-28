---
id: T-MVQAHVHW8QZ9
title: REFRESH must refuse unreadable batch claims before offering writable piles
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
    text: With an otherwise closable or unblockable task and a batch directory whose run.json or complete log record is malformed, REFRESH refuses summary and explicit picks, names the unreadable run, produces no writable piles and leaves task files and publication untouched. The named regression fails on the parent and passes after the fix.
    check:
      command: "grep -q 'REFRESH refuses unreadable batch claims' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: Missing batch roots remain empty, readable stopped runs release their tasks, and valid live batch holds, program holds and the existing launch.lock convention retain their behavior. Fixture writes stay under temporary HOME and scratch roots.
    check: { command: node --test tests/backlog-refresh.test.mjs tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: The final PR head ci-ok passes, with its run id, head SHA and result recorded in the PR body.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a17c1b-eb4d-70d3-863f-5f8f5a0c4c6c, usage: { input: 82853, cache_read: 1425792, output: 9207 } }
---

Found during T-MVQ5MDSUCZAU's sibling review. `ops/backlog_refresh.mjs`'s `scanLive`
destructures only `claims` from `scanBatchClaims`; `ops/batch_claims.mjs:readBatchRuns`
catches malformed run state/logs into `errors`, omits those runs, and returns successful
partial claims. REFRESH consequently treats an unknown batch hold as absent and may
close or unblock the affected task. Program-reader errors are handled by T-MVQ5MDSUCZAU;
this task owns the separate batch error path. Backlog/archive searches found no duplicate.

## Tests that prove it

Extend the scratch-project fixture in tests/backlog-refresh.test.mjs. Write a run.json
and log.jsonl under CHAIN_RUNS_DIR, then supply malformed run JSON and a malformed complete
log line. Add the named regression before implementation and record its parent failure.
Assert exit 1, diagnostic run identity, no piles, no changed backlog, no refresh worktree
and no gh calls. Include healthy live/stopped cases and absence of the runs root.

## Hypothesis to confirm

REFRESH drops scanBatchClaims.errors, so corrupt run metadata removes evidence of a hold
without refusing mutation. Reproduce before choosing a fix, consult the routed design map,
and record root-cause evidence. Inspect the launch.lock directory convention before treating
every reported batch directory as a broken run (recordOutsideDispatch already distinguishes
that sentinel). Keep program start-time admission and program reservation semantics unchanged.

## Reproduction and root cause

Before changing runtime code, added `REFRESH refuses unreadable batch claims` and ran
`node --test --test-name-pattern='REFRESH refuses unreadable batch claims' tests/backlog-refresh.test.mjs`
against parent `19845ecb2d993153fc81112630091184972b7765`. Exit 1: all four cases
(malformed run.json and complete log.jsonl record, each with --summary and --pick)
failed because REFRESH exited 0 instead of 1 and printed closable/unblockable piles.

Hypothesis before the fix: `scanLive` discards `scanBatchClaims.errors`, so an unreadable
run becomes an absent hold. Confirmed by `ops/backlog_refresh.mjs:143` taking only claims,
`ops/batch_claims.mjs:48-51` catching parse failures and omitting the run, and the four
regression failures. It would be refuted if the command already refused those inputs
or another layer preserved their holds; neither occurred.

`plugin/lib/launch-lock.mjs:9` and `plugin/lib/state.mjs:24` confirm that launch.lock
is a directory sentinel, not a run. `recordOutsideDispatch` and `checkProgramClaims`
already exclude its reader error. The fix will enforce the same exclusion locally
in REFRESH before returning live facts, leaving shared readers and program admission unchanged.

The fix now checks reported batch errors before assigning live claims. The same
four-case regression passes (exit 0), including a launch.lock beside the corrupt
run. Healthy live/stopped runs are also exercised with that sentinel present;
an absent root and a sentinel-only root produce identical summary piles.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations

Queries, in order (project first, then one per routed domain; --hybrid --rerank):
- Project: What broke when REFRESH or batch claims treated unreadable run metadata as absent holds?
- testing-and-verification: Prefer command-level malformed-input regressions that assert refusal and no side effects when claim scans return partial results
- code-design-and-refactoring: Prefer enforcing error handling at the mutation boundary over changing shared claim-reader semantics when one caller discards reported errors
- reliability-and-operations: Prefer refusing mutation on unreadable ownership evidence over treating failed reads as absent holds, while distinguishing lock sentinels

All four queries were unavailable: the configured embedding interpreter at
`~/orbit-design-map/.venv-embeddings/bin/python` does not exist. Each exited 1;
no results or gets, no rephrased searches. Used the brief's designated session for
every search. Consultation was attempted after reproduction/hypothesis and before the fix.

## Agent decisions

Agent decision (2026-10-27, yolo): refuse reported batch errors in REFRESH, excluding only launch.lock. Why: this fixes the demonstrated mutation boundary while preserving shared-reader and program semantics. Alternatives: throw from the shared batch reader (rejected: changes other callers' contracts); ignore all unreadable directories (rejected: retains the demonstrated unsafe behavior).

## Found work

Checked scanBatchClaims/readBatchRuns callers and nearby live/guard paths. Program
admission and recordOutsideDispatch already inspect reported errors and exclude
launch.lock. BACKLOG preserves errors but ignores them in dispatch/ready decisions;
the shared reader also hides non-ENOENT root enumeration errors. Captured separately:
- T-MVQBS23CM2DU — Refuse BACKLOG dispatch when batch claim errors leave holds unknown.
- T-MVQBS29NWSAF — Report batch runs-root read failures instead of returning empty claims.

Lesson: none. The invariant belongs in the regression and refusal guard.

## Validation and proposed closure

AC1's exact check passed (38 tests); AC2's exact check passed (102 tests). Both
local criteria are marked. Found-work lint and pre-implementation check audits
passed without already-passing warnings. Closure is proposed conditional on the
final PR head's ci-ok and merge; AC3 stays unset locally and its evidence belongs
in the PR body. No local full-suite run.
