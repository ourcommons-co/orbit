# Program 2026-10-23-1, stage `bf-ops`: end-stage report

Stage outcome asked for: ten units of batches/p12-bf-ops/PLAN.md land in order on Codex; nine BF tasks close and
BF-MVFC51PRDC2J closes or ends routed with its ruled-out causes recorded; the report says which, and whether the
stage ended clean so the second lane is earned.

Result: **ten of ten units accepted, in plan order**, in one run, `2026-10-23-1-bf-ops-0-1` on Codex
(`gpt-6.1-sol`). It ran from 01:19:22Z to 06:10:04Z. **Nine tasks closed and one was routed.** BF-MVFC51PRDC2J
**closed** with its cause reproduced (#609). BF-MV60OAWALZ9T's fix merged (#598), but the task is routed to the
operator as product because its AC1 check cannot pass on correct output. **The stage is not clean** (`clean:
false`), for two reasons below. So the second lane is not earned, and the lane limit stays at 1.

## Units

| Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Cycle | Disposition |
|---|---|---|---|---|---|---|---|
| 1 | BF-MV60OAWALZ9T | #598 | 0b90f4f | 39885563330, 377430e, success | 1 | 31 min 48 s | accepted; task routed product |
| 2 | BF-MV9K6KI91DJR | #602 | 8117272 | 39888176687, 6f2754f, success | 1 | 23 min 16 s | accepted, task closed |
| 3 | BF-MV5WC82KXAMK | #603 | daec0e6 | 39892840838, 6bbc25c, success | 1 | 41 min 46 s | accepted, task closed |
| 4 | BF-MVGBTJ7MX432 | #604 | 97eb008 | 39894981118, 14bb330, success | 1 | 21 min 21 s | accepted, task closed; minted T-MVKEMZVU3KWT |
| 5 | BF-MV5A62U4NP7V | #605 | e25ab3b | 39897487594, d42a312, success | 2 | 25 min 5 s | accepted, task closed; minted T-MVKFJWNQJ2H4 |
| 6 | BF-MV8PX8D3PZ8W | #606 | 16298fd | 39900180936, 727dd70, success | 1 | 27 min 14 s | accepted, task closed; minted BF-MVKGNJKJHR6O |
| 7 | BF-MV8R7PVW9E7U | #607 | 2c7dd99 | 39902074010, 7685d60, success | 1 | 20 min 41 s | accepted, task closed |
| 8 | BF-MVFY8EG09GCY | #608 | f600af3 | 39904431725, a538eeb, success | 1 | 24 min 34 s | accepted, task closed |
| 9 | BF-MVFC51PRDC2J | #609 | 76a1ce8 | 39906571514, 6d105a7, success | 1 | 20 min 27 s | accepted, task closed |
| 10 | BF-MV5XYPV4LOSM | #610 | fcb65c7 | 39909005652, b22c433, success | 1 | 23 min 24 s | accepted, task closed |

Skipped, superseded or unfinished units: none. `program next` logged `unit-accepted` mechanically for units 1-9.
Unit 10's was logged by this session from `gh pr view 610` (MERGED, ci-ok success), because the run ended before
`next` reconciled it. Every unit had its own Codex launch: ten launches, one supervisor. Unit 5's second CI run
re-ran on an evidence head, with both runs green, so it was not a fix round. That makes 11 publications over 10
PRs, 1.10, with no red run and no flake rerun.

Non-unit pull request merged during the stage: #599, the unit 1 boundary's mint of T-MVKBJ48KMOHE.

## Clean, and the second lane

The event writer derives `clean` from the stage's events. Two things make it false:

1. **Out-of-surface file.** #610 changed `lib/operator-help.mjs`, which is outside the lane's surfaces
   (`ops/**`, `plugin/**`, `docs/**`, `tests/**`, `bin/orbit`, `batches/p12-bf-ops/**`). The change is the help
   line for the new `orbit wt claim <path>` subcommand. It is logged as `surface-check` `outside:
   ["lib/operator-help.mjs"]`, plus a `decision` naming the file and the interface. No sibling lane was live, so
   nothing was frozen. Re-plan input: a lane that adds an `orbit` subcommand also touches lib/operator-help.mjs.
2. **Run ended `unit-cap`, not `plan-complete`.** The plan has ten units and the grant's `unit_cap` is 10. The run
   finished every unit, but `chain/run.mjs` checks the cap before the plan end, at :690 (boundary) and :747
   (`decide`'s launch). `stageClean` needs `plan-complete`. It is the only ten-unit run in any program log on this
   machine. **Minted as T-MVKKONFKTT2K** (slot 5) for the program-runtime lane, or the next plan that reads it.
   Even without reason 1, this would have kept a fully clean stage from being clean.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Codex, token-metered) | 0 against budget_usd |
| Supervisor (`run-ended.cost_usd`) | 1.73 |
| Unit-end boundaries during the stage (after units 1, 4, 5, 6) | 2.87 (1.70, 0.86, 0.12, 0.18) |
| **Stage, known** | **4.60** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 10 / 83) | 144.58 |
| Variance, known | **−139.98 (−97 %)**, at most −129.98 with this session at its cap |

The dollar variance mostly reflects that Codex units are token-metered rather than a saving in work. Token usage is
in each unit-end's `usage`, with a cache rate of 0.984. Wall clock from `stage-start` (01:18:30Z) to `run-ended`
(06:10:04Z) was 4 h 52 min. The program has settled USD 13.05 of 1200. The forecast has no samples (`samples: 0`,
`forecast_usd: null`, no breach), because no accepted unit carries a dollar cost.

## Section 11 metrics

From `metrics.stages["bf-ops"]` (`orbit chain program status 2026-10-23-1 --json`).

| Metric | Value |
|---|---|
| accepted_units | 10 |
| cost_per_accepted_unit | USD 0.17 (the supervisor only) |
| window | 01:18:30Z to 06:13:30Z, 4.92 h |
| **accepted_units_per_hour** | **2.034** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 5, ended 4, cost_unknown 0, and this session is still live. The four ended boundaries give USD 2.87 / 10 = 0.29 before this session |
| first_pass_share (episodes) | 1 |
| retries, skipped_units, conflicts | 0, 0, 0 |
| surface_mismatches | 1 (#610) |
| escalations | product 1 (BF-MV60OAWALZ9T, open) |
| plan_churn | 0 attempted |
| cache_rate | 0.984 |
| usage_coverage | runs 1/1, launches 10/10 |

2.03 accepted units per hour is above program 2026-10-21-3's routing stage (1.66) and inside that report's
comparison range (0.68 to 2.63).

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-23-1-bf-ops-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at fcb65c7.

| Transition | PR | A | A baseline | B | B baseline | C | C baseline | D | D baseline | total | total baseline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #598 | 73 | 107 | 37 | 56 | 30 | 25 | 240 | 58 | 380 | 246 |
| 2 to 3 | #602 | 46 | 107 | 37 | 56 | 42 | 25 | 536 | 58 | 661 | 246 |
| 3 to 4 | #603 | 144 | 107 | 67 | 56 | 27 | 25 | 41 | 58 | 279 | 246 |
| 4 to 5 | #604 | 127 | 107 | 35 | 56 | 35 | 25 | 43 | 58 | 240 | 246 |
| 5 to 6 | #605 | 100 | 107 | 56 | 56 | 31 | 25 | 50 | 58 | 237 | 246 |
| 6 to 7 | #606 | 64 | 107 | 35 | 56 | 26 | 25 | 39 | 58 | 164 | 246 |
| 7 to 8 | #607 | 83 | 107 | 31 | 56 | 29 | 25 | 46 | 58 | 189 | 246 |
| 8 to 9 | #608 | 86 | 107 | 39 | 56 | 35 | 25 | 34 | 58 | 194 | 246 |
| 9 to 10 | #609 | 44 | 107 | 34 | 56 | 24 | 25 | 46 | 58 | 148 | 246 |
| 10, last | #610 | 35 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 9 transitions | | 85 | 107 | 41 | 56 | 31 | 25 | 119 | 58 | 277 | 246 |

Reading: the mean total is +31 s against the baseline, and all of it is D in the first two transitions. In both,
`ack_to_backlog` dominated: 234 s and 533 s, against a baseline of 53. From 3 to 4 on, every total is at or under
the baseline (mean 207 s over seven transitions). 1 to 2 also waited on unit 1's pending boundary (pending
01:53:25Z, considered 01:57:15Z). 2 to 3 had no pending boundary, so its 533 s backlog refresh is unexplained by
this log; it is an observation, not a measured effect. Handover sub-phases (means of 9): end_to_handover 1 (baseline
23), handover_to_usage 19 (11), usage_to_accepted 16 (9), accepted_to_launch 6 (13), start_to_ack 5 (5),
ack_to_backlog 114 (53), backlog_to_unit 0 (0), end_to_run_ended 36 (57, last row only).

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-23-1-bf-ops-0-1 --unit <n>` to fill actuals: BF-MV9K6KI91DJR (2), BF-MV5WC82KXAMK (3),
  BF-MVGBTJ7MX432 (4), BF-MV5A62U4NP7V (5), BF-MV8PX8D3PZ8W (6), BF-MV8R7PVW9E7U (7), BF-MVFY8EG09GCY (8),
  BF-MVFC51PRDC2J (9), BF-MV5XYPV4LOSM (10).
- **BF-MVFC51PRDC2J closed, not routed.** #609 reproduced the hosted digest change on Git 2.55.0, where
  `.git/objects/maintenance.lock` is removed during the view. It fixed the cause and records the
  reproduction in the archived task.
- **Routed:** BF-MV60OAWALZ9T, product (premise), by unit 1. The boundary verified the claim: under bash with
  the system grep, `… | od -An -c | grep -qv 033` exits 1 on the correct, empty output. The fix is merged and the
  route waits for the operator to correct AC1's check. The lane was not held, because no later unit depends on it.
- **Transferred, superseded:** none.

## Found work and mints

| Slot | Task | Title | By | PR |
|---|---|---|---|---|
| 1 | T-MVKBJ48KMOHE | ops/style.sh emits SGR escapes to piped stdout unless NO_COLOR is set | boundary, from unit 1's found | #599 |
| 2 | T-MVKEMZVU3KWT | Isolate ACTIVITY's streaming rows from fzf terminal modes | unit 4 | #604 |
| 3 | T-MVKFJWNQJ2H4 | UNBLOCK dry run retains a foreign ORBIT_WT for an explicit repository | unit 5 | #605 |
| 4 | BF-MVKGNJKJHR6O | NOT LANDED fixture inherits foreign ORBIT_MAIN and hides every stranded task | unit 6 | #606 |
| 5 | T-MVKKONFKTT2K | A run whose plan has exactly unit_cap units ends unit-cap instead of plan-complete | this boundary | this PR |

All five are agent mints. They stay in intake and none is admitted to this program. Every slot has its `minted`
event. Five of 50 slots are used, and no discovery is unreconciled. BF-MVKGNJKJHR6O's AC1 check runs one real
test that fails on main (an empty list against nine fixture tasks), which matters on any machine that exports
ORBIT_MAIN.

## Decisions

- Agent decision (2026-10-23, yolo): no lane hold for BF-MV60OAWALZ9T's product route. Why: the question is only about that task's own check, its fix is merged, and no later bf-ops unit depends on it. Alternatives: hold the lane (rejected: nine independent units would stall); correct the operator's AC1 here (rejected: the criteria are the operator's).
- Agent decision (2026-10-23, yolo): log unit 10's `unit-accepted` from `gh pr view 610` at stage end. Why: the run ended before `program next` reconciled it, and the merge and its green ci-ok are on GitHub. Alternatives: leave it to `next` (rejected: `next` returned stage-end without logging it); re-run the supervisor (rejected: the run has ended).
- Agent decision (2026-10-23, yolo): mint the unit-cap stop-order defect now. Why: it decides whether any ten-unit stage can earn a lane. Alternatives: note it only here (rejected: nothing would schedule it); treat the stage as clean (rejected: the writer derives `clean`, and #610 is a real surface mismatch).

## Risks and questions

- Every later stage is cut to the grant's ten-unit cap or fewer. Until T-MVKKONFKTT2K lands and the installed copy
  is updated, a stage whose lane plans exactly ten units cannot end clean. The lane limit then stays at 1, and the
  two-lane stages (bf-seedling-chain, affected-fixtures) run their lanes one at a time. Their plans have five,
  five, seven and eight units, so they can still earn the second lane.
- The installed copy is behind origin/main. Supervisors and gates run the installed code, so the fixes merged in
  this stage act after the next `orbit update`.
- Operator question: BF-MV60OAWALZ9T's AC1 check (route detail in the task).

## Dependencies and surfaces

No task dependency changed. The surface check is one mismatch, `lib/operator-help.mjs` (#610), and no conflicts.
Later lanes whose surfaces include `lib/**`, `bin/**` or `plugin/lib/**` start from a base with `orbit wt claim`
and its help line.

## Next

`program next` gives `stage-end`, then `stage-start` for `bf-seedling-chain` (two lanes, five units each, Codex).
Under a lane limit of 1, its lanes are admitted one at a time.
