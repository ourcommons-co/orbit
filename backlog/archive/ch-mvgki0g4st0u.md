---
id: CH-MVGKI0G4ST0U
title: Refresh the CI timing snapshot from the program.test split's own run, so the split files stop taking the median fallback weight
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on:
  - CH-MVFUHYQ30XDT
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "tests/fixtures/ci-timings.json is refreshed by docs/BATCH.md's procedure from the `CI_TIMING` rows of all three Ubuntu shards of CH-MVFUHYQ30XDT's own first successful ordinary pull request run (the run whose tested merge holds the split; no run is made to measure). `source` names that run id, its PR head and tested merge commits, the date, platform and unit, and `duration_ms` holds exactly one positive row per current tests/*.test.mjs, copied without rounding; a file that run measured on no Ubuntu shard (one CH-MVFUHYDFAKQ8 left as a named step only) keeps its current row and is named in the pull request. Because the split adds measured files, every ceiling is recomputed from the refreshed snapshot with the unchanged calibration, with `measured_source` set to the same run and a fresh `reason`. Any other record in the snapshot (the shard-1 overhead CH-MVFUHYHNNFCR records, if it lives there) is unchanged. tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs, the workflow and package.json are unchanged, and tests/ci-workflow.test.mjs and tests/ci-timings-budget.test.mjs pass without edits to their assertions."
    check:
      command: >-
        git diff --quiet origin/main -- tests/helpers/ci-shard.mjs tests/helpers/ci-timings.mjs tests/helpers/ci-timings-budget.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs .github/workflows/test.yml package.json && node -e 'const fs=require("fs");const cp=require("child_process");const p="tests/fixtures/ci-timings.json";const s=JSON.parse(fs.readFileSync(p,"utf8"));const o=JSON.parse(cp.execFileSync("git",["show","origin/main:"+p],{encoding:"utf8"}));const k=Object.keys(s.duration_ms).sort();const f=fs.readdirSync("tests").filter(x=>x.endsWith(".test.mjs")).map(x=>"tests/"+x).sort();const same=Object.keys(s).filter(x=>!["source","duration_ms","ceilings"].includes(x)).every(x=>JSON.stringify(s[x])===JSON.stringify(o[x]));process.exit(s.source.run_id!==o.source.run_id&&s.ceilings.measured_source.run_id===s.source.run_id&&s.ceilings.reason!==o.ceilings.reason&&JSON.stringify(k)===JSON.stringify(f)&&k.every(x=>Number.isFinite(s.duration_ms[x])&&s.duration_ms[x]>0)&&same?0:1)' && node --test tests/ci-timings-budget.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-2-ci-levers-0-1, unit: 6, model: gpt-6.1-sol, pr: 482, cycle_minutes: 24, ci_attempts: 2, first_pass: false }
---

Minted by RS-MVGJYZIKS0QZ as the sixth unit of the CI-lever program (batches/2026-10-20-2/PROGRAM.md), as
CH-MVFUHYQ30XDT's task asks ("mint it as found work").

**Why.** CH-MVFUHYQ30XDT splits tests/program.test.mjs into two or three files. Until the snapshot measures them,
the new files take the shard runner's median fallback weight (a few seconds each), so the greedy placement can put
two halves of about 50 s each on one shard and worsen the balance the split was for. docs/BATCH.md makes a refresh
due whenever a test file is added or removed, and a new measured file needs its own ceiling record. Two files are
already unmeasured at minting (tests/ci-evidence.test.mjs and tests/ops-test-affected.test.mjs); the refresh covers
them too.

**Source.** The split's own pull request run: the first successful ordinary `pull_request` run of
CH-MVFUHYQ30XDT's pull request, attempt 1 if it passed, whose three Ubuntu shard jobs printed `CI_TIMING` rows for
every file they ran. If that pull request needed a fix round, the source is its last successful run, and the pull
request says why. Its tested tree also holds the program's earlier levers (CH-MVFUHYDFAKQ8, CH-MVFUHYHNNFCR,
CH-MVFUHYUBL1CI), so the snapshot is measured on the configuration it will balance. Never make a run to measure.

**What changes.** Only the snapshot's data and its ceilings, as CH-MVF6ODMFXRV3 (#438) did after a file was added.
The pull request names the refresh as a new validation configuration and records, as CH-MVEN9TDHONJA's evidence
did: the source run's job ids, the checkout logs' tested merge, the row counts per shard, and per shard the source
partition's predicted seconds, the source job's observed functional-step seconds, and the refreshed partition's
predicted seconds. Shard 1's row also states its fixed overhead in the source run beside the value
CH-MVFUHYHNNFCR recorded, as an observation. These are shared-runner measurements: claim no runtime saving from a
snapshot-only refresh.

## Tests that prove it

- tests/ci-workflow.test.mjs and tests/ci-timings-budget.test.mjs unchanged: their partition, balance and ceiling
  cases pass on the refreshed snapshot.
- AC1's source check: every current test file has exactly one positive row, the source and the ceilings'
  measured source are the new run, the ceilings carry a fresh reason, and no other snapshot record changed.
- Review compares the copied rows with the source run's logs, so no value was rounded or carried from another run.

Agent decision (2026-10-21, yolo): Pin the gate study's historical snapshot-source claim check to #438's snapshot revision. Why: the timing refresh replaces the live source, but the study's figures still describe that historical partition; CI reproduced the stale live-file check. Alternatives: replace the study's expected source with unit 5's run (rejected: its historical figures were not measured on that configuration); retain the old run id in the refreshed snapshot (rejected: false source provenance and unrelated snapshot data).
