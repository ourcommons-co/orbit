---
id: CH-MVEUZHEKMQSH
title: The Ubuntu suite runs on three shards
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: ".github/workflows/test.yml runs the Ubuntu `test` job as three shards (1/3, 2/3, 3/3) through tests/helpers/ci-shard.mjs, which partitions by the recorded timings as it does today; acceptance evidence and the isolated performance budgets still run once, on shard 1; `ci-ok`, the tested-tree proof and verified reuse treat the three shards as the Ubuntu platform exactly as they treated two. tests/ci-workflow.test.mjs pins three shards, every current test file assigned to exactly one of them, and predicted totals balanced within its existing tolerance on the committed snapshot."
    check:
      command: node --test tests/ci-workflow.test.mjs tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's CI concurrency budget and AGENTS.md's CI line say three Ubuntu shards, with the executed-job count and the at-most-at-once figure recomputed; nothing they say about two shards remains."
    check:
      command: "grep -q 'three Ubuntu shards' docs/BATCH.md && grep -q 'three Ubuntu shards' AGENTS.md && ! grep -q 'two Ubuntu shards' docs/BATCH.md AGENTS.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Option A5 of docs/research/validation-after-optimisation-options-comparison.md, minted by the reassessment in
docs/plans/validation-delivery/next-steps/PLAN.md after A1 (CH-MVEMUCE0J54R) and the snapshot refresh
(CH-MVEN9TDHONJA, #421).

**Why.** The Ubuntu shards run about one file at a time (per-file sums track functional time), so a shard's wall time
is roughly its share of the serial total. After A1 the two shards' per-file sums were 482 and 657 s (run
39196077979, CH-MVEMUCE0J54R's Measured section): about 1,140 s of serial Ubuntu work. Two balanced shards still
leave about 570 s each; three leave about 380 s. This is arithmetic on one run, not a measurement; the pull request's
own runs are.

**Cost.** One more Linux job per full run (the comparison estimates about USD 0.04). Test selection, coverage and
platform placement do not change. The snapshot stays as #421 left it; ci-shard.mjs already partitions any total.

**Order.** EN-MVEUZHA0NGL4 (cheaper dry runs) changes program.test's weight; whichever lands second keeps the
partition balanced, refreshing the snapshot only through the documented procedure if balance fails.

## Tests that prove it

- tests/ci-workflow.test.mjs: the three-shard matrix, one-assignment-per-file and balance pins, failing on the parent.
- tests/base-verdict.test.mjs unchanged: the proof and reuse cases still pass with three Ubuntu executions.
- Record in the pull request each shard's functional seconds and run-created to `ci-ok` beside the last two-shard run.

## Agent decisions

Agent decision (2026-10-19, yolo): extend the verifier's required jobs and the existing proof fixture to three Ubuntu executions, updating only cardinality-dependent expectations in tests/base-verdict.test.mjs. Why: the required job list is hardcoded to two, so a matrix-only change would leave shard 3 outside the tested-tree proof; the existing proof and reuse cases must continue to exercise every required job. Alternatives: leave the verifier unchanged (rejected: incomplete third-shard evidence could be reused); derive requirements from arbitrary observed jobs (rejected: a missing shard could silently weaken the proof).

## Validation

The new matrix, three-way partition and proof-execution pins all failed on the parent before implementation.
The committed timing snapshot predicts 372.330, 372.329 and 372.319 seconds over 34, 36 and 35 files;
its existing 1.3 max/min balance tolerance passes without a refresh. Hosted measurements are recorded in the PR.

AC1: 114 targeted tests passed. AC2: documentation grep check passed. AC3: the clean load-managed full suite passed all 2,411 tests (exit 0).
