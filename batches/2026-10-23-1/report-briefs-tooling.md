# Program 2026-10-23-1, stage `briefs-tooling`: end-stage report

Stage outcome asked for: seven units land one lane, one at a time, each read live by the next. Lint keeps its
default output, the briefs and templates gain their rules additively, and tests/batch-briefs.test.mjs pins each.

Result: **seven of seven units accepted and six tasks closed**, in one run, `2026-10-23-1-briefs-tooling-0-1`, on
Codex (`gpt-6.1-sol`). It ran from 00:46:59Z to 03:38:54Z and ended `plan-complete`. The seventh task,
T-MVIBO5UDCNG2 (unit 5, base-verdict's exit agreement), was routed ops/`access` by its unit. The boundary undid
that route because its premise was false (#660), which left the task unfinished and triggered this stage's
**one re-plan**. The re-plan transferred the task to the inserted stage `briefs-tooling-2` (`replaces:
briefs-tooling`, #663, rebase `landed`). Every surface check is empty, the run ended `plan-complete`, and nothing
held or throttled, so the stage is `clean: true`. The lane limit is already at its ceiling of 2.

## Units

| Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Disposition |
|---|---|---|---|---|---|---|
| 1 | EN-MVIXIGRMYLHT | #655 | 45da6b0 | 40048498833, 6350808, success | 2 | accepted, task closed |
| 2 | EN-MV3XVRCS9H9H | #656 | 9e2e11f | 40050902209, 816887d, success | 1 | accepted, task closed |
| 3 | EN-MV6CIQJHURDS | #657 | f6cf2b3 | 40052242949, c6afedc, success | 1 | accepted, task closed |
| 4 | DO-MVFY8EB7VJZI | #658 | f69ef48 | 40053723956, c95cb36, success | 1 | accepted, task closed |
| 5 | T-MVIBO5UDCNG2 | #659 | 75725d1 | 40055425947, 22bc9b9, success | 1 | accepted; task routed by the unit, route undone by the boundary, task transferred to briefs-tooling-2 |
| 6 | EN-MVIXIGN5E16S | #661 | c3f031b | 40057189211, aa137a1, success | 1 | accepted, task closed |
| 7 | EN-MVIXIGITTPRC | #662 | de8b7f2 | 40058481066, 0a08070, success | 1 | accepted, task closed |

Skipped, superseded or unfinished units: none. `program next` logged every `unit-accepted` and `surface-check`
mechanically, each with `outside: []`.

## The route, the evidence and the re-plan

Unit 5 routed T-MVIBO5UDCNG2 ops/`access`: only the operator could supply the original failing base-verdict
invocation, its stderr and per-command exits from program 2026-10-21-3's throughput units 4 and 5. The unit had read
only the run directory's agent summaries. The boundary found both full session transcripts on the dev machine.
They hold:
- the failing one-shell start under `set -euo pipefail`;
- its combined output: a green verdict with about 30 KB of embedded Actions run JSON, a stream that ends inside it,
  and `Exit code 1`;
- the file-redirect rerun seconds later, which gave complete JSON and exit 0.

There are no per-command exits. The boundary undid the route, returned the task to agents with that evidence in its
body (#660), and logged a `decision`.

`next` then returned `replan` (`tasks-left`, row 16). The re-plan was a repair, cycle 1 of 2 (attempt
`05656efd-129c-42a3-83a1-07299e640931`): one inserted Codex stage, with every unstarted stage unchanged. The Socrates
review (Codex) accepted the repair and found three corrections. They were taken as follows; each disposition is a
decision line in PROGRAM.md:
- **Two completion paths:** reproduced and fixed, or not reproduced and routed product with no runtime change.
- **Capture before any change:** a bounded capture of each command's exit before any runtime change.
- **Wording:** the outcome says "failed start shell", not "nonzero verdict exit".

It also rejected one finding: the reviewed worktree predated #661 and #662. #663 landed the re-plan at 9812699 (ci-ok
40059600891). `program rebase` logged `task-transferred` (briefs-tooling → briefs-tooling-2) and `replan` `landed`
with `supersedes: {briefs-tooling: briefs-tooling-2}`.

## CI publications and the rolling window

- **This stage:** 8 publications over 7 PRs, **1.14**. #655 has one extra.
- **Rolling window, the last ten accepted units** (#651-#653, #655-#659, #661, #662): 11 publications, **1.10**.
- **Program so far** (56 accepted units): 63 publications, 1.13.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Codex, token-metered) | 0 against budget_usd |
| Supervisor (`run-ended.cost_usd`) | 1.20 |
| Boundary during the stage (unit 5's route review, #660) | 4.20 |
| **Stage, known** | **5.40** |
| This stage-end boundary (also the re-plan and #663) | unknown when written; capped at 10 |
| Appetite share (1200 × 7 / 83) | 101.20 |
| Variance, known | **−95.80 (−95 %)**, at most −85.80 with this session at its cap |

The ops-docs stage-end session (USD 3.43), which also started this stage, is counted there. briefs-tooling-2's
share (USD 14.46) comes from this stage's unspent share. Wall clock from `stage-start` (00:46:51Z) to `run-ended`
(03:38:54Z) was 2 h 52 min.

## Section 11 metrics

From `metrics.stages["briefs-tooling"]`.

| Metric | Value |
|---|---|
| accepted_units | 7 |
| cost_per_accepted_unit | USD 0.17 (supervisor only) |
| window | 00:46:51Z to 03:57:04Z, 3.17 h |
| **accepted_units_per_hour** | **2.208** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 2, ended 1, cost_unknown 0, and this session is live. The ended one gives USD 4.20 / 7 = 0.60 |
| first_pass_share (episodes) | 1 |
| retries, skipped_units, surface_mismatches, conflicts | 0, 0, 0, 0 |
| escalations | 1, read from unit 5's route event (reported as product, open); the route is undone and the task transferred |
| plan_churn | attempted 1, landed 1, failed 0 |
| cache_rate | 0.983 |
| usage_coverage | runs 1/1, launches 7/7 |

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-23-1-briefs-tooling-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 9812699. Baselines: A 107,
B 56, C 25, D 58, total 246.

| Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #655 | 58 | 42 | 16 | 33 | 149 |
| 2 to 3 | #656 | 78 | 36 | 24 | 36 | 174 |
| 3 to 4 | #657 | 63 | 36 | 23 | 43 | 165 |
| 4 to 5 | #658 | 37 | 36 | 22 | 43 | 138 |
| 5 to 6 | #659 | 87 | 38 | 21 | 200 | 346 |
| 6 to 7 | #661 | 83 | 35 | 27 | 43 | 188 |
| Mean of 6 transitions | | 68 | 37 | 22 | 66 | 193 |

Reading: five of six transitions are under the baseline. 5 to 6's D (200 s) is unit 6's gate waiting on the
boundary's ruling on unit 5's route (`boundary-pending` 02:56:38Z). That review read two historical transcripts
before logging `boundary-considered`. Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-23-1-briefs-tooling-0-1 --unit <n>`: EN-MVIXIGRMYLHT (1), EN-MV3XVRCS9H9H (2), EN-MV6CIQJHURDS (3),
  DO-MVFY8EB7VJZI (4), EN-MVIXIGN5E16S (6), EN-MVIXIGITTPRC (7).
- **Transferred:** T-MVIBO5UDCNG2 → briefs-tooling-2, by `program rebase`.
- **Routed, superseded:** none open. Unit 5's route was undone.

## Found work and mints

None in this stage. Twelve of 50 slots are used, and no discovery is unreconciled.

## Decisions

Recorded in the program log and in #660 and #663:
- the route ruling;
- the repair re-plan;
- the six Socrates dispositions in PROGRAM.md's Decisions.

- Agent decision (2026-10-24, yolo): record briefs-tooling as `clean: true`. Why: the controller's conditions hold on the stage's events; a re-plan and a task transfer are not among its signals. Alternatives: record false for the re-plan (rejected: it would misstate the events, and the writer derives the value); hold the next stage (rejected: no signal calls for it).

## Risks and questions

- NF-MV8S9J43MM98 was closed outside the program (55d2134), so project-map's first unit drops at fire time.
- The installed copy is 136 commits behind origin/main. The briefs and templates that this stage changes reach
  launched agents through the dev checkout's files, but supervisors and gates run the installed runtime.

## Dependencies and surfaces

No task dependency changed. Surface mismatches and conflicts: none.

## Next

`program next` gives `stage-end`, then `stage-start` for `briefs-tooling-2` (one Codex unit).
