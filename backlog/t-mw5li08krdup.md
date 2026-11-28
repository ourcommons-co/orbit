---
id: T-MW5LI08KRDUP
title: Refresh the CI timing snapshot automatically so the pre-screen's prediction stays current
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`node tests/helpers/ci-timings-budget.mjs refresh <run-id>` rewrites tests/fixtures/ci-timings.json from all three Ubuntu shards' CI_TIMING rows of that run, takes the named-only scan, adopt and propagation rows from that run's step timestamps, keeps `shard1_overhead`, and drops rows for deleted test files, and the result passes `ci-timings-budget.mjs check`. A test drives it over fixture logs."
    check:
      command: node --test --test-name-pattern='refresh rewrites the snapshot' tests/ci-timings-budget.test.mjs && grep -q 'refresh rewrites the snapshot' tests/ci-timings-budget.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The suite timing advisory reports when the snapshot's prediction for the shard is more than 25% under the shard's observed total, or more than 10% of the current test files have no row, and names the refresh command."
    check:
      command: node --test --test-name-pattern='advisory names the refresh command' tests/ci-timings-budget.test.mjs && grep -q 'advisory names the refresh command' tests/ci-timings-budget.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: docs/BATCH.md's timing section names the refresh command in place of the hand procedure.
    check:
      command: grep -q 'ci-timings-budget.mjs refresh' docs/BATCH.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 6.635095, session: 5974793a-2478-489b-a74a-89f63c0e8cb6, usage: { input: 900, cache_creation: 152289, cache_read: 4098460, output: 51114 }, context_pct: 18.2 }
---

The pull-request pre-screen now decides whether a selection fits its ten-minute bound from
`tests/fixtures/ci-timings.json` (`PRESCREEN_BUDGET_MS` in `ops/test_affected.mjs`). That snapshot is refreshed by hand
and drifted badly: by 2026-11-06 it held 111 of 277 test files and a 923 s serial sum against about 3150 s measured, and
nothing said so where anyone would act on it. A stale snapshot predicts low, so a wide selection is admitted again and
times out with no failing test, which is how pull requests #1157, #1159 and #1162 stuck in EN-MW4MLMBRI25Z.

Make the refresh one command, and make the existing advisory say when it is due. Keep the advisory non-gating: a stale
snapshot should not turn an unrelated pull request red. Whether CI opens the refresh pull request on a schedule is left
to this task; a command plus a clear advisory is the minimum.

## Tests

`tests/ci-timings-budget.test.mjs`: the refresh over fixture shard logs (rows replaced, named-only rows from step timestamps, deleted file
dropped, result passes `validateBudget`), and the advisory over a log whose total is far above the snapshot and a file
list with many unmeasured files.

## Agent decisions

Agent decision (2026-11-11, yolo): the refresh recomputes every ceiling from the new measurements with the unchanged calibration and writes a generated `reason` that names each file over its previous ceiling. Why: a refresh that keeps old ceilings fails `check` on any dropped, added or slower file, which is every real refresh; the review needs the list of raises, not a hand-written paragraph. Alternatives: keep existing ceilings and refuse when a measurement exceeds one (rejected: every refresh since 2026-10-20 raised something, so the command would nearly always refuse); recompute ceilings only for files that changed (rejected: `validateBudget` requires one measured source for the whole record).
Agent decision (2026-11-11, yolo): the refresh accepts `push` and `merge_group` runs only and refuses pull-request runs. Why: the snapshot records the tested merge commit, which is a main-side run's head; a pull-request run's API object carries only the PR head. Alternatives: accept pull-request runs and record the PR head as the tested commit (rejected: it would misstate provenance that `measured_source` exists to record); read the merge commit from the checkout step's log (rejected: log scraping for one field).
Agent decision (2026-11-11, yolo): the advisory's 25% rule compares the snapshot's prediction and the observed total over the shard's files that have a snapshot row, and the 10% rule reads the current `tests/*.test.mjs` list; no scheduled workflow opens the refresh pull request. Why: both inputs are available where the advisory already runs, and a scheduled PR-opening workflow needs a write token and a policy that is the operator's. Alternatives: compare the CI_SHARD line's predicted total with all rows (rejected: that total depends on the median fallback, so the comparison would move with coverage, which the 10% rule already covers); a scheduled workflow (rejected: token policy is outside the task's minimum, and the command plus advisory make the refresh a one-line follow-up).
Agent decision (2026-11-11, yolo): this pull request also carries the first run of the command, a refresh from main push run 43003215548. Why: the committed snapshot had no row for 46 of 321 files, so the advisory would name a refresh due on landing; running the command on real data is the proof the task asks for. Alternatives: a separate refresh pull request (rejected: a second CI run for a change this one already measured); leave the snapshot stale (rejected: it is the failure the task describes).
