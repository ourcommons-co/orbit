# Program 2026-10-21-3, stage `legibility`: end-stage report

Stage outcome asked for: six units land in order on Opus 5.5. The PROGRAMS header counts holds, status commands
stop deleting holds, Program status carries the legibility facts, PROGRAMS rows say working, parked, held or
stalled, docs/PROGRAM.md names the four seats, and the supervisor's permission mode is fixed.

Result: **six of six units accepted, in plan order**, in one run, `2026-10-21-3-legibility-0-1`. It started at
20:56:35Z and ended `plan-complete` at 23:01:59Z. **One agent session ran all six units**: no unit ended with found
work, and context stayed low, so the agent continued without a new launch. Every pull request went green on its
first CI publication. There was no health episode, hold, freeze, re-plan, route, skip or mid-stage boundary. The
stage ends `clean: true`. All six tasks are closed, with actuals filled at this stage end.

## Units

| Unit | Id | Task | PR | Merge | Final ci-ok run, head | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | header-holds | T-MV96CYLRJKBE | #564 | 1737e12 | 39675689055, 9c0b0d3, success | 1 | 25 min 8 s | accepted, task closed |
| 2 | status-read-only-holds | BF-MVHR4ZHST9PG | #565 | 13f0731 | 39680422543, 8361062, success | 1 | 15 min 31 s | accepted, task closed |
| 3 | status-legibility | EN-MVHR832WI81B | #566 | dbc095c | 39683151210, f79a4b4, success | 1 | 21 min 12 s | accepted, task closed |
| 4 | programs-states | EN-MVHR837F612R | #567 | 8b69a15 | 39686077118, 92d1555, success | 1 | 21 min 30 s | accepted, task closed |
| 5 | four-seats | DO-MVHR83BVCWY8 | #568 | a73f4f1 | 39687865472, 37a303c, success | 1 | 14 min 1 s | accepted, task closed |
| 6 | supervisor-permission-mode | BF-MVHRAIPG6W8N | #569 | 30b1a58 | 39689632531, 1ce4851, success | 1 | 13 min 56 s | accepted, task closed |

Skipped, superseded or unfinished units: none. Each `unit-accepted` carries `ci: success`, the merge SHA above and
`ci_attempts` 1. Units 1 to 4 were accepted mechanically by `program next`, and units 5 and 6 by the run-end
reconciliation. Each `surface-check` has `outside: []`, and each pull request body carries the final-ci marker.
There was one agent launch (`claude-opus-5-5[1m]`, 20:56:35Z) and one supervisor.

Non-unit pull requests merged during the stage: #563 (affected-loop-2 stage end), from this program's boundary.

## CI publications

| PR | Publications | Causes |
|---|---|---|
| #564 to #569 | 1 each | first (green) |

That is 6 publications over 6 PRs, 1.00, with no flake and no fix round. **Standing decision 1 was not invoked.**

## Cost and time against the appetite share

| Item | USD |
|---|---|
| The one Opus agent session, six units (settled invocation) | 21.11 |
| per unit, split by actuals | 2.12, 2.67, 3.59, 5.37, 3.27, 3.86 |
| Supervisor | 0.70 |
| Run total (`run-ended.cost_usd`) | 21.81 |
| Unit-end boundaries during the stage | none |
| **Stage, known** | **21.81** |
| This stage-end boundary | unknown when written; capped at 8 |
| Appetite share (400 × 6 / 24) | 100.00 |
| Variance, known | **−78.19 (−78 %)**, or at most −70.19 with this session at its cap |

The affected-loop-2 stage-end session (USD 3.28), which also started this stage, is counted in that stage. The
program file's forecast for Opus units was USD 3 to 9. The units came in at 2.12 to 5.37, all inside it. Wall clock
from `stage-start` (20:55:59Z) to the run's end was 2 h 6 min. The program has settled USD 156.90 of 400. The
forecast now counts no open dollar units, since the last stage, runtime-fixes, is Codex and token-metered. There is
no breach.

## Section 11 metrics

From `metrics.stages.legibility`, read with the dev copy's code at 30b1a58.

| Metric | Value |
|---|---|
| accepted_units | 6 |
| cost_per_accepted_unit | USD 3.63 |
| window | 20:55:59Z to 23:02:59Z, 2.12 h |
| **accepted_units_per_hour** | **2.835** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 1, ended 0, and the one boundary in the window is this live stage-end session. There were no mid-stage boundaries, so the figure will be this session's cost / 6 |
| first_pass_share | 1 (episodes); actuals first-pass 6 of 6 |
| retries, skipped_units, surface_mismatches, conflicts | 0, 0, 0, 0 |
| escalations, plan_churn | none, 0 |
| cache_rate | 0.994 |
| usage_coverage | runs 1/1, launches 1/1 |

Against the comparison set (report-throughput.md): 2.83 accepted units per hour is above its whole range (0.68 to
2.63), and the highest stage of this program. Small, independent Opus tasks ran in one continuing session, with no
boundary between units, and none of them needed a fix round.

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-21-3-legibility-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 30b1a58.

| Transition | PR | A | A baseline | B, C, D | total | total baseline |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #564 | 92 | 107 | unknown (no launch) | 591 | 246 |
| 2 to 3 | #565 | 52 | 107 | unknown | 168 | 246 |
| 3 to 4 | #566 | 50 | 107 | unknown | 91 | 246 |
| 4 to 5 | #567 | 44 | 107 | unknown | 90 | 246 |
| 5 to 6 | #568 | 73 | 107 | unknown | 140 | 246 |
| 6, last | #569 | 75 | 107 | unknown | unknown | 246 |
| Mean of 5 transitions | | 62 | 107 | unknown | 216 | 246 |

B, C and D need a launch, and there was none after unit 1, so the tool reports them unknown. The handover
sub-phases are unknown for the same reason, except usage_to_accepted 17 (baseline 9) and end_to_run_ended 31 (57).

Reading: without relaunches, the gap from ci-ok to the next unit-start is 90 to 168 s for four of five transitions.
**1 to 2 (591 s) is the exception.** The run log has unit 1's `context` at 21:22:30Z, then nothing until unit 2's
`backlog-refreshed` and `unit-start` at 21:30:48Z. The cursor names no cause, so the 8 minutes are agent time in
the start-of-unit turn, which the log cannot attribute. Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-21-3-legibility-0-1 --unit <n>`, each with `pr`, `cost_usd`, `ci_attempts: 1`, `first_pass: true`,
  `outcome: accepted`:
  - T-MV96CYLRJKBE (1), BF-MVHR4ZHST9PG (2), EN-MVHR832WI81B (3), EN-MVHR837F612R (4), DO-MVHR83BVCWY8 (5),
    BF-MVHRAIPG6W8N (6).
- **Routed, transferred, superseded, minted, found:** none.

## Decisions, alternatives and rulings

None needed. No unit-end carried found, routed or minted work, so no boundary ran between units. This stage end
has nothing to rule.

## Risks and questions

- All six changes are chain runtime or Ops view code:
  - the PROGRAMS header and rows, Program status's legibility facts, and the read-only status commands
    (#564 to #567)
  - the supervisor's `--permission-mode` (#569)
  - #568 is docs only
  They act on programs and sessions only after the next `orbit update`. This program's runtime-fixes stage still
  runs the old status code, so its holds behave as before. BF-MVHR4ZHST9PG's fix does not reach it, but no holds
  exist.
- No question for the operator from this stage. EN-MVI04POXB495's grant line (throughput) is still routed to you.

## Dependencies, surfaces, reasons

- All six units stayed inside the lane's predicted surfaces. No sibling lane, nothing to freeze or notify.
- EN-MVHR837F612R depended on EN-MVHR832WI81B and T-MV96CYLRJKBE, which landed first, as the plan ordered.
- No later stage depends on this stage's tasks.

## Next

`program next` decides the last stage, `runtime-fixes` (4 units, Codex `gpt-6.1-sol`, share USD 66.67). Its plan
is batches/p11-runtime-fixes/PLAN.md and is unchanged. No exception plan.
