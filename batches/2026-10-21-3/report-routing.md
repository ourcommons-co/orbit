# Program 2026-10-21-3, stage `routing`: end-stage report

Stage outcome asked for: four units land in order on Fable. Actuals carry the harness and the routing reason, the
harness registry replaces the Codex branches, the open-weight door is open, and the ledger export and gate runner
are ready for the operator's trial.

Result: **four of four units accepted, in plan order**, in one run, `2026-10-21-3-routing-0-1`. It started at
16:34:36Z and ended `plan-complete` at 18:56:51Z. There were six CI publications for four pull requests: two fix
rounds (#554, #556), no flaky retry. There was no health episode, hold, freeze, re-plan, route or skip. The stage
ends `clean: true`. All four tasks are closed, with actuals filled at this stage end.

## Units

| Unit | Id | Task | PR | Merge | Final ci-ok run, head | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | actuals-harness | EN-MVHPYYXR8AG7 | #552 | 8e7ec86 | 39638658245, 3fb4e96, success | 1 | 23 min 35 s | accepted, task closed |
| 2 | harness-registry | EN-MVHPYZ2OF657 | #554 | aec03e1 | 39645390346, 17d0880, success | 2 | 44 min 50 s | accepted, task closed |
| 3 | open-weight-door | EN-MVHRENGU7JFE | #555 | 3e40067 | 39650442835, cde0f5f, success | 1 | 34 min 49 s | accepted, task closed |
| 4 | ledger-gate | NF-MVHPYZ7FAHYF | #556 | a964603 | 39655846107, 35bb45d, success | 2 | 31 min 10 s | accepted, task closed |

Skipped, superseded or unfinished units: none. Each `unit-accepted` was logged mechanically by `program next`,
with `ci: success`, the merge SHA above and `ci_attempts` equal to the Publications column. Each `surface-check`
has `outside: []`, and each pull request body carries the final-ci marker. Three agent launches ran four units, all
on `claude-fable-5-1[1m]`. Unit 3 ended with nothing found, so its agent continued into unit 4 without a new
launch. One supervisor.

Non-unit pull requests merged during the stage: #551 (throughput stage end) and #553 (this program's unit 1 mint),
both from this program's boundary.

## CI publications per pull request, by cause

| PR | Publications | Causes (from the body's CI attempts list) |
|---|---|---|
| #552 | 1 | first 39638658245 (green) |
| #554 | 2 | first 39644169816 (red, Ubuntu shard 1 and macOS: tests/chain-env-isolation.test.mjs, because the new tests/harnesses.test.mjs imported chain/run.mjs before helpers/no-chain-env.mjs); fix round 39645390346 (green) |
| #555 | 1 | first 39650442835 (green) |
| #556 | 2 | first 39654423656 (red: tests/static-safety.test.mjs, two regex `exec` calls in the new ledger module without a safety-allow comment); fix round 39655846107 (green). The run for e460862 was cancelled by the next push and is not an attempt |

That is 6 publications over 4 PRs, 1.50, with no flake publications, so the count without them is the same.
**Both fix rounds have one cause.** A test that scans the whole tree was not in the local affected list for a new
file. In #554 it was chain-env-isolation, which reads every test's imports. In #556 it was static-safety, which
reads every tracked source. #556's is minted as T-MVIH59CAZTX8. #554's was not reported as found work, but it is
the same class. T-MVIH59CAZTX8's AC2 asks for the rule's reach, and whoever plans that task should treat
chain-env-isolation as a second instance. **Standing decision 1 was not invoked:** no rerun, and neither
named flake signature appeared.

`first_pass_share` in `metrics.stages.routing` reads 1 because it counts `test-failure` health episodes, and there
were none. The task actuals record `first_pass: false` for #554 and #556 (`ci_attempts` 2). The two measures
answer different questions. The ledger (#556) reads the actuals.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (settled invocations) | 45.79 (7.76 unit 1; 12.07 unit 2; 25.97 units 3 and 4 in one session, split by actuals as 16.22 and 9.75) |
| Supervisor | 0.72 |
| Run total (`run-ended.cost_usd`) | 46.51 |
| Unit-end boundaries during the stage (after units 1 and 2) | 0.77 (0.62, 0.15) |
| **Stage, known** | **47.28** |
| This stage-end boundary | unknown when written; capped at 8 |
| Appetite share (400 × 4 / 24) | 66.67 |
| Variance, known | **−19.39 (−29 %)**, or at most −11.39 with this session at its cap |

The throughput stage-end session (USD 2.66), which also started this stage, is counted in the throughput stage. Wall
clock from `stage-start` (16:34:02Z) to the run's end was 2 h 23 min. The program has now settled USD 127.07 of 400.
The forecast at this boundary is USD 13.00 per accepted unit (interval 9.75 to 16.22, 9 samples), USD 78.01 for the 6
open units it counts, with no breach.

## Section 11 metrics

From `metrics.stages.routing`, read with the dev copy's code at a964603 (`./bin/orbit chain program status
2026-10-21-3 --json`). The installed copy predates the goodput fields.

| Metric | Value |
|---|---|
| accepted_units | 4 |
| cost_per_accepted_unit | USD 11.63 |
| window | 16:34:02Z to 18:58:28Z, 2.41 h |
| **accepted_units_per_hour** | **1.662** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 3, ended 2, cost_unknown 0, and this stage-end session is still live. The two ended boundaries give USD 0.77 / 4 = 0.19 before this session |
| first_pass_share (episodes) | 1; actuals first-pass is 2 of 4 |
| retries, skipped_units, surface_mismatches, conflicts | 0, 0, 0, 0 |
| escalations | none |
| plan_churn | 0 attempted |
| cache_rate | 0.984 |
| usage_coverage | runs 1/1, launches 3/3 |

Against the comparison set (report-throughput.md): 1.66 accepted units per hour sits inside its 0.68 to 2.63 range,
above this program's throughput stage (1.47). Only two of four unit ends needed a mid-stage boundary (units 1 and 2).
Unit 3 ended with nothing found, and unit 4 was the last.

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-21-3-routing-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at a964603.

| Transition | PR | A | A baseline | B | B baseline | C | C baseline | D | D baseline | total | total baseline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #552 | 59 | 107 | 38 | 56 | 24 | 25 | 47 | 58 | 168 | 246 |
| 2 to 3 | #554 | 108 | 107 | 34 | 56 | 21 | 25 | 114 | 58 | 277 | 246 |
| 3 to 4 | #555 | 76 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 131 | 246 |
| 4, last | #556 | 44 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 3 transitions | | 81 | 107 | 36 | 56 | 23 | 25 | 81 | 58 | 192 | 246 |

The handover sub-phases (means of 3) were: end_to_handover 1 (baseline 23), handover_to_usage 11 (11),
usage_to_accepted 20 (9), accepted_to_launch 6 (13), start_to_ack 48 (5), ack_to_backlog 33 (53), backlog_to_unit 0
(0) and end_to_run_ended 29 (57, last row only). The 3 to 4 row has no launch because unit 4 ran in unit 3's session.
That is why its total, 131 s, is the shortest.

Reading: the mean total is −54 s against the baseline. D is +23 s on the mean, all of it in 2 to 3 (+56 s). That
successor waited at its gate for the unit 2 ruling (`boundary-pending` 17:47:07.919Z, `boundary-considered`
17:47:33.426Z), and its first turn ran the worktree-claim recovery (below). 1 to 2's D (47 s) is under the
baseline even with a pending boundary, ruled in 36 s. Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-21-3-routing-0-1 --unit <n>`, each now carrying `pr`, `cost_usd`, `ci_attempts`, `first_pass` and
  `outcome`: EN-MVHPYYXR8AG7 (1), EN-MVHPYZ2OF657 (2), EN-MVHRENGU7JFE (3), NF-MVHPYZ7FAHYF (4).
- **Routed, transferred, superseded:** none.
- **Minted from this stage's found lists, intake, none admitted:**
  - T-MVICZO3ZWZCK: actualsOf clears first_pass for the unit a test-failure health line was about (unit 1, slot 6, #553).
  - T-MVIH59CAZTX8: orbit test affected selects tests/static-safety.test.mjs for an added runtime file (unit 4, slot 7, this PR).
- **Found, not minted, with the ruling:**
  - Unit 2's unclaimed worktree after the brief's `git worktree add` is covered by T-MVHZZWBQU840 (stage affected-loop-2, unit 5) and T-MVI8KFKHNEDC. It is the program's third report.
  - Unit 4's "actuals miss pr, ci_attempts, first_pass, outcome": the stage-end re-close fills them, verified on all four tasks.

## Decisions, alternatives and rulings

- **Unit 1 boundary:** no freeze. The first_pass match defect is minted. Unit 4 builds its ledger over actuals as
  specified and names T-MVICZO3ZWZCK beside its first-pass share. Rejected: widening unit 4's scope, and freezing
  the lane.
- **Unit 2 boundary:** no freeze, no mint (duplicate of planned work). Rejected: an AGENT.md note documenting a
  workaround the planned fix removes, and a re-plan to move T-MVHZZWBQU840 earlier (`next` asked for none).
- **This stage end:** no mint for unit 4's first item (the brief's re-close fills the fields). Mint the second.

## Risks and questions

- **Whole-tree tests missing from the affected list** cost both of this stage's fix rounds. The next stage,
  affected-loop-2, fixes four other selection gaps. T-MVIH59CAZTX8 is intake, not admitted.
- **The unclaimed unit worktree** recurs at about one unit in three, at a few minutes each, until T-MVHZZWBQU840
  lands as the last unit of the next stage.
- **The brief pin** is unchanged at 16398 of 16400. No routing unit touched the brief.
- No question for the operator from this stage. EN-MVI04POXB495's grant line (throughput) is still routed to you.

## Dependencies, surfaces, reasons

- All four units stayed inside the lane's predicted surfaces. No sibling lane, nothing to freeze or notify.
- Interfaces later stages may read are all chain runtime and backlog CLI, acting on programs initialised after the
  next `orbit update`:
  - the actuals fields `harness`, `reason`, `outcome`, `refusals` (#552)
  - the harness registry in metering, headroom and plan limits (#554)
  - the per-plan Codex model provider and the model allow-list (#555)
  - `backlog_cli.mjs ledger` and `ledger --gate` (#556)
  The affected-loop-2 stage runs on Codex `gpt-6.1-sol` through the installed copy, so #554's and #555's
  harness changes do not reach its launches in this program.
- No later stage depends on this stage's tasks.

## Next

`program next` decides the next stage, `affected-loop-2` (5 units, Codex `gpt-6.1-sol`, share USD 83.33). Its plan
is batches/p11-affected-loop/PLAN.md and is unchanged. No exception plan.
