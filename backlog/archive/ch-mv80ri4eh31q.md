---
id: CH-MV80RI4EH31Q
title: "Rebalance the two ubuntu CI shards from the measured per-file timings so their durations sit within thirty percent of each other"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The ubuntu shard assignment in .github/workflows/test.yml (or the helper it reads, tests/helpers/ci-timings.mjs) is recomputed from the recorded per-file timings so the two shards' predicted durations differ by less than thirty percent, and tests/ci-workflow.test.mjs pins the assignment rule (a deterministic split from the timings file, not a hand list) and fails on the parent commit's split."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "Review item: the first main run after landing has its two shard durations recorded in this task's body, within thirty percent of each other; docs/BATCH.md's concurrency budget states the shard count and the split rule. The substance is reviewed in the pull request; the check proves the docs line."
    check:
      command: grep -q 'shard' docs/BATCH.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Follow-up of CH-MV7I005ZYOSR. Its first main run after landing (38554941472 on ae0802c, 2026-10-14) took 8.0
minutes end to end, with the ubuntu shards at 4.8 and 7.7 minutes: the second is 60 percent longer, so the ubuntu
wall is the slower shard and the split leaves about a minute and a half on the table. The unit recorded per-file
timings in tests/helpers/ci-timings.mjs before choosing the split; a split computed from those timings (greedy by
descending duration into the lighter shard, or a fixed partition the timings justify) should bring the two within
thirty percent. If the per-file timings are stale, record a fresh timed run first.

Agent decision (2026-10-14, yolo): a computed split from the timings file rather than a third shard. Why: the ubuntu jobs already cost two runners per run and the imbalance is a partition problem, not a capacity one. Alternatives: three shards (rejected: more runner minutes and the concurrency budget in docs/BATCH.md counted two); hand-move files between shards (rejected: the next timing change undoes it).


## Implementation and investigation

The preceding task's first main run (38554941472) took 267/453 seconds for the Ubuntu functional steps,
a 69.7% spread; the final PR run (38553856264) took 385/447 seconds. Both covered the same 96 files.
The median per-file main/PR duration ratio was 0.664 on shard 1 and 1.000 on shard 2. This suggests broad
runner variation as well as imperfect placement; the logs do not isolate CPU type, frequency or host contention.
Increasing native round-robin shard counts to three through six predicts worse balance in all four retained
baseline/PR/first-main timing sets. A balanced prediction therefore needs measured placement, and still needs
validation on real hosted runners.

Agent decision (2026-10-14, yolo): assign current test files longest-first to the lighter of two shards using a committed duration snapshot, with lexical filename ties and lower-index shard ties. Why: this is deterministic, uses the measured workload and keeps the two-runner budget. Alternatives: retain alphabetical round-robin (rejected: measured imbalance); add a third runner (rejected: higher concurrency and poor predicted round-robin balance).

Agent decision (2026-10-14, yolo): estimate unmeasured files with the median duration of measured current files, or one second if none are measured. Why: new files remain included automatically and deleted files cannot distort the estimate. Alternatives: omit unmeasured files (rejected: loses coverage); refuse every run until the snapshot covers each new file (rejected: a new test cannot establish its own first timing).

The workflow passes its complete current glob to `tests/helpers/ci-shard.mjs`; the timing JSON controls only
placement. The helper runs the selected files through the normal Node test runner with TAP and the existing
per-file reporter, logs the prediction and file list, and fails on invalid inputs or any child failure.
The new workflow/partition/command assertions produced five failures against the parent implementation.
Read-only review found no actionable selection or failure-propagation issue. No suite concurrency, test
assertions, timeouts or macOS selection were changed.

## Fresh timing snapshot and verification

Successful main run 38556100187 (`gh run view 38556100187 --log`), at b45e1a02cdb1a0e3576c187c3379c551a4bd772b,
covered all 98 current files on 2026-10-14. Its Ubuntu functional steps took 366/291 seconds; macOS took 329 seconds.
Every successful Ubuntu `CI_TIMING` row is transcribed in `tests/fixtures/ci-timings.json`, rounded to 0.001 ms;
its source metadata records the run and commit. No test files are missing or duplicated in that snapshot.
The greedy partition predicts **324.798459 / 324.791340 seconds**, 49 files per shard and a **0.0022%** spread.
This is a prediction using wall durations measured on separate hosted runners, not a claimed observed speedup.

AC1: `node --test tests/ci-workflow.test.mjs` passes **15/15**. The command fixture runs actual child tests in a
scratch directory with a temporary HOME and an environment containing only PATH/HOME; one shard deliberately
fails and propagates exit 1, the other succeeds, and their markers prove that each file runs exactly once.
The docs check passes. Hosted PR run 38557320188 passed all suites and ci-ok; its Ubuntu functional steps took 353/424 seconds (20.1% spread), and macOS took 352 seconds.

## First main run: observed balance and suite result

The first main run after PR #307, **38558275774** (`gh run view 38558275774 --log`), tested merge commit
fb2162010934f3b738e09751a46d7424f4cf3e13 on 2026-10-14 and passed every selected check, including `ci-ok`.

| Matrix entry | Complete job | Functional step |
|---|---:|---:|
| Ubuntu shard 1 | 385 s (6m25s) | 351 s |
| Ubuntu shard 2 | 484 s (8m04s) | 477 s |
| macOS, unsharded | 366 s (6m06s) | 332 s |

AC2's **whole-job** spread is **25.7%** (`484 / 385 - 1`), within thirty percent. This uses the metric in this
task's original 4.8/7.7-minute comparison, which described complete Ubuntu jobs. The functional-only spread is
**35.9%** (`477 / 351 - 1`) and exceeds thirty percent: it is recorded explicitly, not claimed balanced.
The once-per-OS acceptance/performance steps add work to shard 1; runner variation also remains a limitation.
The result meets the job-duration criterion, but does not establish a guaranteed functional speedup over the
prior split. No measurement was rerun or substituted for this first main run.

AC3 is verified by main's complete macOS suite: **1867 tests, 1863 passed, 4 platform/availability skips,
zero failures**, plus both successful Ubuntu shards. Local `env -u NO_COLOR npm test` exited 1 after 1193.43 seconds: 1612 passed, three failed, and three cancelled. It reported three failures
in unchanged Ops UI fixtures: reopened result header, cached-preview elapsed time, and idle-mint status.
The header and preview cases are already tracked by BF-MV7TIKEZ7VEE and T-MV7ZKADK45GL. The idle-mint case
passed unchanged on an immediate isolated rerun (1/1, 13.1 seconds including runner overhead); its evidence
is added to the existing scheduler-sensitive Ops task. No assertion, timeout or test-concurrency setting
was changed to obtain a green result. Local failure evidence remains distinct from the complete hosted pass.
The three cancellations in program-check.test.mjs, program.test.mjs and run.test.mjs reported unresolved
promises after the event loop ended under Node 26.3.0. New found-work task **T-MV81V4NRQY3M — Eliminate
pending-promise cancellations in local chain suites** records those diagnostics and the required controlled
reproduction. The local run was allowed to finish, not terminated to produce this result.

Lesson: none.
