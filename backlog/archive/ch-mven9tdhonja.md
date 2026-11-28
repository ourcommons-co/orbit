---
id: CH-MVEN9TDHONJA
title: Refresh the CI timing snapshot from a run that includes the in-process program tests
type: CH
status: DONE
owner: operator
stream: needs_operator
kind: refactor
points: 1
depends_on:
  - CH-MVEMUCE0J54R
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "tests/fixtures/ci-timings.json is refreshed by docs/BATCH.md's procedure from both Ubuntu shards' CI_TIMING rows of one successful run whose tested tree includes CH-MVEMUCE0J54R's change: `source` names that run id, its PR head and tested merge commits, the date, platform and unit, and `duration_ms` holds exactly one positive row per current tests/*.test.mjs, copied without rounding. tests/helpers/ci-shard.mjs, the workflow and package.json are unchanged, and tests/ci-workflow.test.mjs passes without edits to its assertions (its balance test included)."
    check:
      command: "git diff --quiet origin/main -- tests/helpers/ci-shard.mjs .github/workflows/test.yml package.json && node -e 'const fs=require(\"fs\");const d=JSON.parse(fs.readFileSync(\"tests/fixtures/ci-timings.json\",\"utf8\"));const k=Object.keys(d.duration_ms).sort();const c=fs.readdirSync(\"tests\").filter(f=>f.endsWith(\".test.mjs\")).map(f=>\"tests/\"+f).sort();process.exit(d.source.run_id!==39014715660&&JSON.stringify(k)===JSON.stringify(c)&&k.every(f=>d.duration_ms[f]>0)?0:1)' && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Split from option F by docs/plans/validation-delivery/next-steps/PLAN.md after its Socrates critique, so that what
the later steps wait on is a refresh, not F's ceiling design (CH-MVEMUCMEA09S).

**Why.** The two Ubuntu shards are balanced from the recorded durations in tests/fixtures/ci-timings.json (docs/BATCH.md,
"sort current files by descending recorded duration ... then put each on the lighter shard"). The snapshot comes
from run 39014715660 (#402, 17 October), where tests/program-check.test.mjs and tests/program.test.mjs are the two
heaviest files and each anchors a shard. CH-MVEMUCE0J54R is expected to shorten exactly those files, so with the old
snapshot the shards would be balanced on durations that no longer hold, and part of A1's effect on `ci-ok` would be
hidden by the imbalance. The fixture-reliability program (RS-MVEMUCUXKJ21) and the gate measurement
(RS-MVEMUCQO4FEG) need their runs on one balanced configuration.

**What changes.** Only the snapshot's data. The pull request names the refresh as a new validation configuration,
with the source run and both shards' predicted totals beside their observed functional seconds, as
CH-MVC5HJ6ROB1P's record did. Source run: the first ordinary successful run that includes A1's change, with no run
made to measure.

## Tests that prove it

- tests/ci-workflow.test.mjs unchanged: its partition and balance cases pass on the refreshed snapshot.
- AC1's source check: every current test file has exactly one positive row, and the source is no longer the
  17 October run.

Agent decision (2026-10-19, yolo): a separate one-point refresh task rather than a step inside F. Why: the Socrates critique showed that hanging the program and the gate measurement on F's ceiling design lengthens the chain for a guard nothing needs yet, while the refresh is what keeps their runs balanced. Alternatives: keep the refresh inside CH-MVEMUCMEA09S (rejected: the chain would wait on an open design question); refresh inside A1's own pull request (rejected: it needs A1's hosted run first, so it would add the evidence-after-CI publication the plan found inflating attempts).

## Refresh evidence

Validation configuration: `post-A1-timings-39198651263`, effective on this refresh's merge. The source is PR #418's
first ordinary successful run, **39198651263**, attempt 1, 2026-10-19. Its PR head is
`dcb9e48120517cd5122ddd33a3715f0b5c43b77c`; both Ubuntu checkout logs name tested merge
`927b90bd562abfbbccdaa0b8ae18eb44115391f4`. The merge's second parent is that head, which contains A1 commit
`24f7a235f24216733f14ec67badb6b23f4fc12cc`. The earlier A1 run 39196077979 failed and is not a snapshot source.

The two successful Ubuntu jobs, **117886834292** and **117886834326**, supplied 53 and 52 successful `CI_TIMING`
rows respectively: exactly the current 105-file glob, without duplicates or nonpositive values. Every decimal
token is copied without rounding. Run/job API responses confirm success; checkout logs and the merge's actual
parents establish provenance independently of the old tested-tree record's stale base field.

| Ubuntu shard | Source predicted seconds | Source observed functional seconds | Refreshed predicted seconds |
| --- | ---: | ---: | ---: |
| 1 | 548.953028628 | 474 | 558.489733295 |
| 2 | 548.946289498 | 652 | 558.488228335 |

The refreshed partition has 52 and 53 files; source observations above belong to the old partition. Predictions
use the unchanged partition function; the table displays seconds while the fixture retains exact milliseconds.
Observed functional seconds use the job API's whole-second step timestamps. These shared-runner measurements
do not establish a runtime saving. No run was requested for measurement.

A1's earlier reassessment remains relevant: program-check shortened, program.test did not materially shorten,
and the gate did not improve. This task only refreshes the balancing inputs; it does not approve the later
program or establish that its latency target is reachable.

Agent decision (2026-10-19, yolo): proceed with the explicitly dispatched snapshot-only refresh and clear its earlier product route, retaining A1's finding above. Why: the operator dispatched this exact task after the route, and its acceptance criteria can be met without changing the broader plan. Alternatives: stop again on the earlier route (rejected: the current dispatch authorizes this bounded work); proceed with the later program and gate measurement too (rejected: they are outside this task and A1's finding still requires reassessment).

## Validation

- AC1's exact check passed, including all 41 tests in the unchanged CI workflow suite.
- AC2: one `orbit load run --priority side -- npm test` invocation, exit 0; 2,398 passed, no failures or skips,
  runner duration 748.911 seconds. All 105 file timing rows reported success. No assertions were edited.
- Independent read-only review checked every source decimal token, provenance, coverage and partition totals;
  no findings requiring changes.

Lesson: none.
