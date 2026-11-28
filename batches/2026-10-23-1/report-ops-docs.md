# Program 2026-10-23-1, stage `ops-docs`: end-stage report

Stage outcome asked for: six units land on Codex, the Ops docs stop offering what does not exist, every vared
prompt asks through `_ops_vared`, and the memory swap refuses while a lane is live.

Result: **six of six units accepted and six tasks closed**, in one run, `2026-10-23-1-ops-docs-0-1`, on Codex
(`gpt-6.1-sol`). It ran from 22:24:33Z to 00:34:42Z and ended `plan-complete`. **This is the program's first
clean stage** (`clean: true`), with all of the following:
- every surface check empty;
- one CI publication per PR;
- no admission hold, health episode, route or throttle.

The outcome holds:
- **The docs:** #648 rewrites the MINT docs to the shipped flow, and #649 documents sharing an outside design map
  across machines.
- **The prompts:** after #650, the only `vared` calls in ops/ are the two inside `_ops_vared` itself
  (ops/agents.zsh:383,386).
- **The memory swap:** #652 refuses while a lane is live, unless a quiet point is reached or a live override is
  typed.

## Units

| Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Cycle |
|---|---|---|---|---|---|---|
| 1 | DO-MV4DWZQNE2IM | #648 | 532c08d | 40034512047, 18cc844, success | 1 | 18 min 9 s |
| 2 | DO-MV8PXAKBYIK7 | #649 | 713c169 | 40036030592, c132639, success | 1 | 16 min 52 s |
| 3 | CH-MV9LQ8JDTX5F | #650 | aed9c41 | 40038153936, 6acda08, success | 1 | 18 min 31 s |
| 4 | EN-MV53FFUF5L20 | #651 | 6d0d4c8 | 40040696997, 6ebb876, success | 1 | 23 min 38 s |
| 5 | EN-MV8PX6ZORV5O | #652 | abc7ed5 | 40042885312, 05fef62, success | 1 | 23 min 41 s |
| 6 | EN-MV8PX9IN6RZI | #653 | 04dc61d | 40044721130, 5908d44, success | 1 | 20 min 19 s |

Skipped, superseded or unfinished units: none. `program next` logged every `unit-accepted` and `surface-check`
mechanically, each with `outside: []`.

## CI publications and the rolling window

- **This stage:** 6 publications over 6 PRs, **1.00**.
- **Rolling window, the last ten accepted units** (#643-#646, #648-#653): 11 publications, **1.10**.
- **Program so far** (49 accepted units): 55 publications, 1.12.

## Clean, and the lane limit

All of the controller's conditions hold:
- the lane's last run ended `plan-complete`;
- no `run-ended` was throttled;
- no `admission` held;
- every `surface-check` is empty;
- the stage's largest `occupied_after` (1) is at least half the limit in force (1).

So the `clean: true` stage-end raises the lane limit from 1 to 2 (`limits.lanes` is 2). The next stage,
briefs-tooling, is single-lane by design (run tooling gets its own stage), so the second lane is first usable at a
later two-lane stage.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Codex, token-metered) | 0 against budget_usd |
| Supervisor (`run-ended.cost_usd`) | 0.95 |
| Boundaries during the stage | 0 (the only unit-end with found work was deferred to this session) |
| **Stage, known** | **0.95** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 6 / 83) | 86.75 |
| Variance, known | **−85.80 (−99 %)**, at most −75.80 with this session at its cap |

The program-runtime stage-end session (USD 3.62), which also started this stage, is counted there. Wall clock
from `stage-start` (22:24:15Z) to `run-ended` (00:34:42Z) was 2 h 10 min.

## Section 11 metrics

From `metrics.stages["ops-docs"]`.

| Metric | Value |
|---|---|
| accepted_units | 6 |
| cost_per_accepted_unit | USD 0.16 (supervisor only) |
| window | 22:24:15Z to 00:35:24Z, 2.19 h |
| **accepted_units_per_hour** | **2.745** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 1, ended 0, cost_unknown 0. This stage-end session is the stage's only boundary and is still live |
| first_pass_share (episodes) | 1 |
| retries, skipped_units, surface_mismatches, conflicts | 0, 0, 0, 0 |
| escalations | none |
| plan_churn | 0 attempted |
| cache_rate | 0.983 |
| usage_coverage | runs 1/1, launches 6/6 |

At 2.75 accepted units per hour, this is the program's fastest stage. The previous fastest was affected-fixtures
at 2.56.

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-23-1-ops-docs-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 04dc61d. Baselines: A 107,
B 56, C 25, D 58, total 246.

| Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #648 | 51 | 37 | 15 | 40 | 143 |
| 2 to 3 | #649 | 49 | 31 | 18 | 41 | 139 |
| 3 to 4 | #650 | 99 | 34 | 19 | 33 | 185 |
| 4 to 5 | #651 | 49 | 40 | 16 | 28 | 133 |
| 5 to 6 | #652 | 64 | 30 | 18 | 37 | 149 |
| Mean of 5 transitions | | 62 | 34 | 17 | 36 | 150 |

Reading: the mean total is 150 s, −96 s against the baseline and the lowest of the program. Every phase is under
its baseline in every row. Unit 1's found item was `discovery-deferred`, so its successor did not wait at the gate.
Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-23-1-ops-docs-0-1 --unit <n>`: DO-MV4DWZQNE2IM (1), DO-MV8PXAKBYIK7 (2), CH-MV9LQ8JDTX5F (3),
  EN-MV53FFUF5L20 (4), EN-MV8PX6ZORV5O (5), EN-MV8PX9IN6RZI (6).
- **Routed, transferred, superseded:** none.

## Found work and mints

Unit 1's one found item, deferred to this session, is BF-MVKGNJKJHR6O (slot 4, still TODO): the stranded-task
fixture inherits a foreign ORBIT_MAIN. There was no new mint, and the unit is `boundary-considered`. That makes
five units across four stages that have worked around this task. Twelve of 50 slots are used, and no discovery
is unreconciled.

## Decisions

- Agent decision (2026-10-24, yolo): record ops-docs as `clean: true`. Why: every condition of the controller holds on the stage's own events, and the event writer derives the same value from them. Alternatives: record false to keep the limit at 1 (rejected: it would misstate the events, and the writer overrides it); hold the second lane by decision (rejected: no signal calls for it, and briefs-tooling is single-lane anyway).

## Risks and questions

- The installed copy is 116 commits behind origin/main. Supervisors and gates still run the old code, including
  the stages' runtime fixes.
- BF-MVKGNJKJHR6O keeps costing a workaround per stage. It is the most-cited unowned fix.

## Dependencies and surfaces

No task dependency changed. Surface mismatches and conflicts: none.

## Next

`program next` gives `stage-end`, then `stage-start` for `briefs-tooling`: seven units, one lane, each read live
by the next.
