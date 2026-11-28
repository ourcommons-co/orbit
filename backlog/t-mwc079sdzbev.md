---
id: T-MWC079SDZBEV
title: Show a pull request's checks in the Ops view from its newest run, not every run on the head
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`prState` in ops/clean_view.mjs, given a `statusCheckRollup` with a `ci-ok` CheckRun with conclusion FAILURE from an older workflow run (its run id in `detailsUrl`, its `startedAt` earlier) and a `ci-ok` CheckRun with conclusion SUCCESS from a newer run on the same head, says `checks green`, not `1 failing`. A newer run that is pending or failed still counts. Before the fix it says `1 failing`."
    check: { command: "node --test tests/ops-tooling.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/clean_view.mjs }
    - { kind: path, ref: lib/status.mjs }
  outputs:
    - { kind: interface, ref: "ops/clean_view.mjs prState", ac: [AC1] }
  effects:
    writes: [ops/clean_view.mjs, lib/status.mjs, tests/ops-tooling.test.mjs]
  consequence: low
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.284257, session: fba0c972-ac8d-46ad-85d1-0342031c027a, usage: { input: 57, cache_creation: 73538, cache_read: 2297025, output: 11816 }, context_pct: 10.4 }
---

Found work from T-MWB6SYI2NK2T (a sibling of its bug, found while fixing it). `prState` in ops/clean_view.mjs (the "in PR #n (checks green)"
text of the CLEAN UP view) counts a failure for every entry of `statusCheckRollup` whose conclusion failed. GitHub
keeps the check runs of every workflow run on a head, so a pull request whose first run failed and whose re-run on the
same head passed shows as `1 failing` for as long as that head lives, although `gh pr checks`, the GitHub UI and, since
T-MWB6SYI2NK2T, the lander and `orbit status` all read it green. The three pull requests of 2026-11-10 (#1233, #1239,
#1243) had this shape.

Fix direction: judge the rollup by its newest workflow run, as `ciState` in lib/status.mjs now does (group by the run
id in `detailsUrl`, newest by `startedAt`, then by run id; entries with neither always count). Reuse that grouping
rather than copying it: export it from lib/status.mjs, or let `prState` count over the entries it selects. `prState`
counts every check, not only `ci-ok`, so the grouping must take the whole rollup.

## Tests that prove it

- The reported input as its own named case next to the `prState` assertions in tests/ops-tooling.test.mjs: an older
  failed `ci-ok` and a newer passing one on the same head read `checks green`; an older passing one and a newer
  failing or pending one read `1 failing` or `1 pending`.
- A failure mode: an entry with a malformed `detailsUrl` and no `startedAt` still counts, so a failure never
  disappears because its run could not be placed.

## Cause

Reproduced on the parent commit: `node --test --test-name-pattern=prState tests/ops-tooling.test.mjs` failed with
actual `'1 failing'`, expected `'checks green'` for an older failed `ci-ok` (run 42764789781) and a newer passing one
(run 42798261611) on the same head.

Hypothesis (confirmed): ops/clean_view.mjs:332 looped over the whole `statusCheckRollup`, so a superseded run's
failure stayed counted. Would be refuted if the rollup alone held only the newest run; it holds both, as the test input
from #1233 shows. Fix: `prState` counts over `newestRuns` exported from lib/status.mjs (the grouping `ciState` already
used), now kept per workflow (workflowName, else context or name), so a newer run of one workflow cannot hide another
workflow's or another status context's failure. Entries with no run id and no start still always count.

Agent decision (2026-11-12, yolo): group each workflow's newest run separately in the shared helper. Why: prState counts every check, so a newest-run-overall pick would drop a red check of another workflow. Alternatives: keep one newest run over the whole rollup (rejected: hides a failing lint or status context); copy the grouping into clean_view.mjs (rejected: the task asks to reuse it, and two copies drift).
