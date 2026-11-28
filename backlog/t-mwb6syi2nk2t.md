---
id: T-MWB6SYI2NK2T
title: Judge a pull request's ci-ok by its newest run, not every run on the head
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`ciState` in lib/status.mjs returns `success` for a head whose `statusCheckRollup` holds a `ci-ok` CheckRun with conclusion FAILURE from an older workflow run and a `ci-ok` CheckRun with conclusion SUCCESS from a newer run on the same head (the shape of #1233, #1239 and #1243 on 2026-11-10). Before the fix it returns `failure`."
    check: { command: "node --test tests/orbit-status.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: regression-test
    text: "A newer run that is still in progress, failed or was cancelled still decides the state, whatever the older runs concluded. The existing case of SUCCESS plus QUEUED (pr 9 in tests/orbit-status.test.mjs) still reads `pending`, and duplicate `ci-ok` checks within one run still fail on any failure."
    check: { command: "node --test tests/orbit-status.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: regression-test
    text: "`triage` in ops/land.mjs, given the AC1 rollup with a pin matching the head, puts the pull request in `ready`, not in `skipped` with `ci-ok failure`."
    check: { command: "node --test tests/land-shadow.test.mjs", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/status.mjs }
    - { kind: path, ref: ops/land.mjs }
  outputs:
    - { kind: interface, ref: "lib/status.mjs ciState", ac: [AC1, AC2] }
    - { kind: interface, ref: "ops/land.mjs triage", ac: [AC3] }
  effects:
    writes: [lib/status.mjs, tests/orbit-status.test.mjs, tests/land-shadow.test.mjs]
  consequence: high
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 2.918544, session: 48617d9e-9c02-45d8-8a60-31ef58cf99b3, usage: { input: 484, cache_creation: 86431, cache_read: 1562136, output: 15891 }, context_pct: 11.9 }
---

The lander never lands a pull request whose head has a failed `ci-ok` from an earlier workflow run, even after a later
run on the same head passes. Observed 2026-11-10 against the queue: running the installed `triage` on live
`gh pr list` rows skipped #1233, #1239 and #1243 as `ci-ok failure`. `gh pr checks` and the GitHub UI show all three
green. For #1233, run 42764789781 (attempt 2, `scope` failed on "lint design-map PR record") failed `ci-ok` at
10:04 UTC, and run 42798261611 on the same head `3b967f79` passed at 10:33 UTC. #1239 (runs 42804454773 then
42804614372) and #1243 (42899133696 then 42899310435) have the same shape.

Cause, from the code: `ciState` (lib/status.mjs:3) takes every `ci-ok` entry in `statusCheckRollup` and returns
`failure` if any one failed ("One successful duplicate must not hide a failure or outstanding job"). GitHub keeps
the check runs of superseded workflow runs in the rollup, so a re-run that passes can never clear an old failure.
Re-running the failed run, or pushing a new head and re-pinning, are the only ways out today.

Fix direction: group the `ci-ok` CheckRuns by workflow run (the run id in `detailsUrl`, or `startedAt` when no URL
is present) and judge only the newest run. Keep today's rule within that run, and for StatusContext entries, which
have no run. Other callers get the same reading: ops/drain.mjs:609, `pullRequests` in lib/status.mjs (orbit status),
and ops/durable_plan_view.mjs:227. Check that none of them depends on the stricter reading.

The pre-fix check can pass today. AC1 and AC3 name test files that will hold the new cases, so their check
commands can pass before the regression tests exist. AC2 guards behaviour that already exists.

## Cause (2026-11-11)

Reproduced before the fix with the regression tests added to tests/orbit-status.test.mjs ("ci-ok is judged by the
newest workflow run on the head ...") and tests/land-shadow.test.mjs ("triage reads a head whose newest ci-ok run
passed as ready ..."): `node --test tests/orbit-status.test.mjs tests/land-shadow.test.mjs` on the parent commit
(94c44c38) failed both, `ciState` returning `failure` where `success` was expected and `triage` putting the pull
request in `skipped` with `ci-ok failure` instead of `ready`.

Hypothesis, confirmed: `ciState` (lib/status.mjs:3 before the fix) mapped every `ci-ok` entry of `statusCheckRollup`
to a state and returned the worst one, with no regard to which workflow run produced each entry. The live rollup of
#1233 (`gh pr view 1233 --json statusCheckRollup`) holds three `ci-ok` CheckRuns on head 3b967f79: run 42764789781
FAILURE (started 10:04:19Z), run 42764925460 SUCCESS (06:07:40Z) and run 42798261611 SUCCESS (10:33:20Z), each with
its run id in `detailsUrl`. The worst-of-all reading is `failure`; the newest run's reading is `success`.

Fix: `newestRun` in lib/status.mjs groups the `ci-ok` entries by the run id in `detailsUrl` (or by `startedAt` when
there is no run id), takes the newest run by start time, then by run id, and `ciState` judges only that run's entries
with the rule it had before (any failure, cancellation or outstanding job in it decides). An entry with neither a
run id nor a start, such as a StatusContext or a malformed CheckRun, belongs to no run and is always judged, so a
failure never disappears because it could not be placed. The newest run is taken by start time rather than by run id
because a re-run attempt keeps its run id: attempt 2 of an older run is the newest verdict on the head when it started
last. The other callers (`triage` in ops/land.mjs, `ciNotice` in ops/drain.mjs, `pullRequests` in lib/status.mjs for
`orbit status`, ops/durable_plan_view.mjs) all want the head's current verdict, and none depended on the stricter
reading: drain and the durable view wait for a finished verdict on the head, which the newest run gives.

Sibling found and minted: T-MWC079SDZBEV (`prState` in ops/clean_view.mjs counts failures across every run).

## Audit evidence (2026-11-11)

What it cost on 2026-11-10, from the lander's journal: #1233, #1239 and #1243 were three of the 18 pull requests
pinned that day and could not land at any point. They were among the eight merged by hand, at a median of 459 minutes
from their pin. Two of those hand merges were of members of the batch then under test, which made its green run
unlandable (T-MWBJ84XK43LQ). This task is first in the lander's chain for that reason: T-MWBJ84XK43LQ,
T-MWBJ858KUJXC, T-MWBJ85R4J7EA, T-MWBJ865HC7E2 and T-MWBJ86O7B52P follow it, in that order, since each changes
ops/land.mjs or ops/land_path.mjs.

## Agent decisions

Agent decision (2026-11-11, yolo): mint this as a task instead of patching the lander from the session that found it. Why: the operator asked to confirm the lander works, the fix touches the CI verdict shared by drain and status, and it needs its own review. Alternatives: patch lib/status.mjs here (rejected: high-consequence change outside the question asked); re-run the three old failed runs so the rollup clears (rejected: spends Actions minutes the budget does not have, and leaves the bug for the next PR).
