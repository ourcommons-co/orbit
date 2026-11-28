---
id: CH-MVF6ODMFXRV3
title: Refresh CI timings after the ceiling guard adds a test file
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on:
  - CH-MVEMUCMEA09S
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "Refresh tests/fixtures/ci-timings.json from all three Ubuntu shards of one ordinary successful hosted run including CH-MVEMUCMEA09S. Record the run, PR head, tested merge, date, platform and unit; copy each current tests/*.test.mjs measurement exactly once without rounding, including ci-timings-budget.test.mjs. Keep the runner, workflow and covering test assertions unchanged. Add the new file's ceiling and record any revised ceiling's measured snapshot and fresh reason in the fixture and PR, following docs/BATCH.md. Publish the source log provenance and predicted-versus-observed shard totals in the task and PR."
    check:
      command: >-
        git diff --quiet origin/main -- tests/helpers/ci-shard.mjs tests/helpers/ci-timings-budget.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs .github/workflows/test.yml package.json && node -e 'const fs=require("fs");const s=JSON.parse(fs.readFileSync("tests/fixtures/ci-timings.json"));const k=Object.keys(s.duration_ms).sort();const f=fs.readdirSync("tests").filter(x=>x.endsWith(".test.mjs")).map(x=>"tests/"+x).sort();process.exit(s.source.run_id!==39198651263&&JSON.stringify(k)===JSON.stringify(f)&&k.every(x=>Number.isFinite(s.duration_ms[x])&&s.duration_ms[x]>0)?0:1)' && node --test tests/ci-timings-budget.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while implementing CH-MVEMUCMEA09S. Its new tests/ci-timings-budget.test.mjs triggers the added-file refresh
rule in docs/BATCH.md. The current 105-file snapshot is deliberately retained from run 39198651263 to establish
the initial budget; inventing a local measurement or inserting an extra hosted run would undermine its provenance.

After the guard lands, use an existing ordinary successful run that includes it. Read CI_TIMING rows from all
three Ubuntu functional shards, check success and uniqueness against the current file glob, and preserve exact
milliseconds. Identify the source run's tested tree, then compare the new partition's predicted totals with the
source jobs' functional step durations. Do not claim a runtime saving from a snapshot-only refresh.

Adding a measured file also adds a ceiling record. Follow the ceiling check's recorded-reason contract and
review any revised budgets explicitly, including the measured source and the cost of the new file in the PR.

## Tests that prove it

- Existing tests/ci-timings-budget.test.mjs and tests/ci-workflow.test.mjs pass without edits to their assertions.
- AC1 checks exact current file coverage and positive finite measurements from a newer source; compare the
  retained source rows separately to verify that no value was rounded or copied from another run.
- Run the whole suite once through the side load slot at the end.

**Also gates RS-MVEMUCQO4FEG** (docs/plans/validation-delivery/next-steps/PLAN.md, "Progress after steps 1 to 3").
EN-MVEUZHA0NGL4 (#431) cut tests/program.test.mjs from 202.4 to 108.4 s and tests/program-check.test.mjs from 111.9
to 22.1 s on Ubuntu, which the retained snapshot still weighs at their old durations; in #431's run the shards'
functional steps were 270, 265 and 374 s. Any source run that includes CH-MVEMUCMEA09S includes #431 as well, so
this one refresh also rebalances for #431, and the gate measurement waits for it. In the pull request, name #431
beside the new file as a cause of the changed partition.

## Refresh evidence

Validation configuration: `post-F-timings-39255978401`, effective on this refresh's merge. The source is PR #436's
first ordinary successful run, **39255978401**, attempt 1, event pull_request, 2026-10-19. Its PR head is
`49c67d25a3fd86a856a2f18fc75044ade77135e4`; all three Ubuntu checkout logs name tested merge
`52ae26fd5c08c39cba27c9e0775c4c8ad042b7e1` (the head merged into `9042fa1`), whose tree includes CH-MVEMUCMEA09S
(#435) and EN-MVEUZHA0NGL4 (#431). No run was requested for measurement.

The three successful Ubuntu jobs, **118071346263**, **118071346371** and **118071346181**, supplied 35, 36 and 36
successful `CI_TIMING` rows: exactly the current 107-file glob, without duplicates or nonpositive values, each
copied without rounding. New rows: tests/ci-timings-budget.test.mjs (593.2 ms, this task's trigger) and
tests/program-dry-launch.test.mjs (13,871.0 ms, from #431, also missing from the retained snapshot).

| Ubuntu shard | Source predicted s (old snapshot) | Source rows s | Source observed functional s | Refreshed predicted s | Files |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 373.539 | 206.783 | 209 | 284.675 | 36 |
| 2 | 373.529 | 282.904 | 286 | 284.670 | 35 |
| 3 | 373.529 | 364.334 | 367 | 284.675 | 36 |

Serial total 854.020 s, from 1,116.978 s. tests/program.test.mjs 213.8 to 80.5 s and tests/program-check.test.mjs
109.4 to 22.2 s, #431's effect: the old partition weighed them at their old durations, so shard 3 carried the
imbalance. The refreshed predictions are estimates from one run on shared runners, not a measured saving; the
gate measurement (RS-MVEMUCQO4FEG) measures the reshaped floor from ordinary runs after this lands.

**Ceilings.** A new measured file needs its own record, and the checker requires a changed record to be
recomputed from this snapshot (every `snapshot_ms` the measured value, `measured_source` this source, a fresh
reason). So every ceiling is recomputed by docs/BATCH.md's derivation with the unchanged landed-C3 calibration
(margin = ceil(measured x 0.3768)). No measurement exceeded its previous ceiling. Every ceiling moves with its
file's new measurement: 49 fall (program.test 294.3 to 110.8 s) and 56 rise with this run's small per-file
slowdowns on shared runners (largest: ops-ui 108.7 to 114.8 s, ops-tooling 54.1 to 59.2 s, ci-workflow 33.1 to
36.7 s, ops-load 26.2 to 29.3 s, base-verdict 4.0 to 6.3 s); two are new. The serial-total ceiling falls 1,537.8
to 1,175.8 s. The rises are what the checker's full recompute requires, not a judgement that those files may grow;
they are the reviewed ceiling-raise diff docs/BATCH.md asks for. `node tests/helpers/ci-timings-budget.mjs
check`: pass.

Agent decision (2026-10-19, yolo): take #436's run 39255978401 as the source. Why: it is the first ordinary successful run whose tested tree includes both F and #431, with all three shards' rows complete. Alternatives: wait for a later main-side run (rejected: main pushes reuse verified results and run no functional files, so none would come); use F's own PR run (rejected: its tree predates #436's test changes now on main, and a later run is available).
Agent decision (2026-10-19, yolo): recompute every ceiling from this snapshot rather than add only the new file's record. Why: the checker rejects a changed ceiling record unless every per-file snapshot equals this measurement and the source is this run. Alternatives: add one record and keep the rest (rejected: fails tests/ci-timings-budget.test.mjs by design); keep the old snapshot and only add rows (rejected: a refresh takes all shards of one run).

## Validation

- AC1: the task's check (protected files untouched, source no longer 39198651263, one positive row per current
  file, `node --test tests/ci-timings-budget.test.mjs tests/ci-workflow.test.mjs`): exit 0, 84/84.
- AC2: `orbit load run --priority side -- env -u NO_COLOR npm test` on 42d0c51: exit 0, 2,481/2,481 passed,
  0 skipped, 536.2 s.
- `node tests/helpers/ci-timings-budget.mjs check`: Timing ceilings pass.

Lesson: none.
