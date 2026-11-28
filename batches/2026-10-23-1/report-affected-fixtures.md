# Program 2026-10-23-1, stage `affected-fixtures`: end-stage report

Stage outcome asked for: fifteen units land across two Codex lanes. Each affected-selection gap is either a row
the installed reader selects from the unit's merge on, or a reader rule that acts after the next `orbit update`,
and the pull request says which. Each fixture flake has its cause named and fixed, or ends routed with the
evidence. The report restates the rolling attempts-per-PR window.

Result: **fifteen of fifteen units accepted.** Fourteen tasks closed and one fixture flake ended routed with its
evidence (T-MVG44YQFNNVZ, as the plan allows). The work took three runs on Codex (`gpt-6.1-sol`):
- **Lane 0, first run:** units 1-4, ended `launch-failed` (GitHub unreachable).
- **Lane 1:** units 1-8, ended `plan-complete`.
- **Lane 0, retry run:** units 5-7, ended `plan-complete`.

The lane limit was 1, so no two runs overlapped and there were no conflicts. The stage is `clean: false`.

## Units

| Lane | Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Row or rule |
|---|---|---|---|---|---|---|---|
| 0 | 1 | BF-MVIV6WALSD7E | #623 | cd194da | 39949838903, 08d6152, success | 1 | row (extra map), acts from merge |
| 0 | 2 | BF-MVK4JI81658D | #624 | a1c8fdc | 39952173996, fb8fd5f, success | 2 | row (extra map), acts from merge |
| 0 | 3 | T-MVI0VH8PMW1S | #625 | 75db7d1 | 39956266771, e9630dd, success | 1 | reader rule, after `orbit update` |
| 0 | 4 | T-MVI0VHGSIXUN | #626 | 1f518ee | 39958585405, ba5ed48, success | 1 | reader rule, after `orbit update` |
| 0 | 5 | T-MVI3JWQZ7FET | #635 | b36f4c9 | 39990937506, 5547091, success | 1 | reader rule, after `orbit update` |
| 0 | 6 | T-MVIH59CAZTX8 | #636 | 5001cd0 | 39993889932, 27cec2c, success | 1 | reader rule, after `orbit update` |
| 0 | 7 | T-MVIHGGWJV3OV | #637 | d8f60aa | 39996035226, 0fea3f2, success | 1 | row (mapping), acts from merge |
| 1 | 1 | T-MVG3L1RLO06J | #627 | 4fe5b85 | 39964074295, 7e2cc4c, success | 1 | fixed: byte-locale ASCII process probes |
| 1 | 2 | T-MVG44YQFNNVZ | #628 | 22806ec | 39968325541, 4750e3b, success | 1 | routed ops with evidence: 280 load runs, no reproduction |
| 1 | 3 | T-MVG44YUNBBCO | #629 | 0394018 | 39971193567, dfc2629, success | 1 | fixed: Codex rollout fixture's osascript double started Node during the title wait |
| 1 | 4 | T-MVG580GJALGW | #630 | e689f9e | 39974226243, cae0e58, success | 1 | fixed: persistent-viewer fixture lifetime across parent pauses |
| 1 | 5 | T-MVI1H7UM0BMM | #631 | c2095ab | 39977011932, 3ee7614, success | 1 | fixed: PTY teardown sessions identified by command marker |
| 1 | 6 | T-MVI2SJI3UX20 | #632 | 866b326 | 39980065898, 06a4f7b, success | 1 | fixed: agent holds stubbed in the Ops UI fixture |
| 1 | 7 | T-MVI5X8OOE3AN | #633 | 61186e8 | 39985156992, bf2a913, success | 1 | fixed: descendant liveness checked before startup |
| 1 | 8 | T-MVI8KFKHNEDC | #634 | 8f4a8ce | 39988224226, 281cff4, success | 1 | fixed: worktree claim after failed tool calls |

Each "row or rule" entry is the PR body's own statement: three rows and four reader rules. The four reader rules
in #625, #626, #635 and #636 reach the installed `orbit test affected` only after the operator's next `orbit
update`. For the fixture lane, each cause is the one its PR and archived task record.

Skipped, superseded or unfinished units: none. `program next` logged `unit-accepted` mechanically for 14 units.
#627 (lane 1 unit 1) had one file outside its lane's surfaces (`docs/BATCH.md`, which is in lane 0's
surfaces), so the boundary session ruled on it and accepted it (see Surfaces).

## The rolling attempts-per-PR window

- **This stage:** 16 publications over 15 PRs, **1.07**. The one extra is #624's second run. Every final head is
  green, with no flaky reruns.
- **Rolling window, the last ten accepted units** (#628-#637 in merge order): 10 publications over 10 PRs,
  **1.00**. By comparison, program 2026-10-21-1's turnaround report recorded 1.50 for its rolling window.
- **Program so far** (35 accepted units across three stages): 39 publications, 1.11. The extras are #605, #615,
  #619 and #624, and each final run is green.

## Surfaces and clean

| PR | Lane | Outside files | Ruling |
|---|---|---|---|
| #627 | 1 | docs/BATCH.md (two lines in section 9: guard matchers use a byte locale; an unreadable process list fails the launcher) | inside lane 0's surfaces. Lane 0 was not live when it merged, and its retry started from green main 8f4a8ce, which contains it. No freeze; a `decision` names the section for lane 0's gate |

All other surface checks are empty. `clean` is false for three reasons:
- the #627 surface check;
- the `admission` holds (code `lanes`) for whichever lane waited;
- the `health` retry after lane 0's `launch-failed`.

The lane limit stays at 1.

## Health

Lane 0's first run ended `launch-failed` at 13:22:31Z: `git` could not reach github.com (`Failed to connect to
github.com port 443 after 75016 ms`). `next` returned `retry` (count 1, cap 1, until 13:24:41Z). The boundary
logged `health` and probed GitHub (`git ls-remote` and `gh api` both answered). `next` then admitted lane 1 into
the free lane slot, and lane 0's retry ran after lane 1 ended, as `2026-10-23-1-affected-fixtures-0-2` from unit 5.
No unit was lost or re-run. The cost was ordering: lane 0's last three units finished about three and a half
hours later than they would have.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Codex, token-metered) | 0 against budget_usd |
| Supervisors (`run-ended.cost_usd`) | 2.62 (0.82 lane 0 first run, 1.22 lane 1, 0.59 lane 0 retry) |
| Boundaries during the stage (leases 9-13) | 5.45 (0.21, 0.20, 0.40, 2.11, 2.53) |
| **Stage, known** | **8.07** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 15 / 83) | 216.87 |
| Variance, known | **−208.80 (−96 %)**, at most −198.80 with this session at its cap |

The bf-seedling-chain stage-end session (USD 2.91), which also started this stage, is counted there. Wall clock
from `stage-start` (11:51:25Z) to lane 0's retry `run-ended` (17:41:48Z) was 5 h 50 min.

## Section 11 metrics

From `metrics.stages["affected-fixtures"]`.

| Metric | Value |
|---|---|
| accepted_units | 15 |
| cost_per_accepted_unit | USD 0.17 (supervisors only) |
| window | 11:51:25Z to 17:42:57Z, 5.86 h |
| **accepted_units_per_hour** | **2.560** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 6, ended 5, cost_unknown 0, and this session is live. The ended five give USD 5.45 / 15 = 0.36 |
| first_pass_share (episodes) | 1 |
| retries | 1 (the launch-failed episode) |
| skipped_units, conflicts | 0, 0 |
| surface_mismatches | 1 (#627) |
| escalations | ops 1 (T-MVG44YQFNNVZ, open) |
| plan_churn | 0 attempted |
| cache_rate | 0.982 |
| usage_coverage | runs 3/3, launches 15/15 |

At 2.56 accepted units per hour, this is the program's fastest stage so far, ahead of bf-ops (2.03) and
bf-seedling-chain (1.90).

## The turnaround reading per unit, by phase

Commands: `node chain/turnaround.mjs <run> --baseline tests/fixtures/turnaround-baseline-2026-10-20-2.json` for
`2026-10-23-1-affected-fixtures-0-1`, `-0-2` and `-1-1`, run from the boundary worktree at d8f60aa. Baselines: A
107, B 56, C 25, D 58, total 246.

| Run | Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| lane 0, first | 1 to 2 | #623 | 52 | 31 | 27 | 48 | 158 |
| lane 0, first | 2 to 3 | #624 | 128 | 42 | 36 | 52 | 258 |
| lane 0, first | 3 to 4 | #625 | 101 | 37 | 34 | 53 | 225 |
| lane 0, first | Mean of 3 | | 94 | 37 | 32 | 51 | 214 |
| lane 0, retry | 5 to 6 | #635 | 141 | 34 | 21 | 52 | 248 |
| lane 0, retry | 6 to 7 | #636 | 44 | 47 | 20 | 38 | 149 |
| lane 0, retry | Mean of 2 | | 93 | 41 | 21 | 45 | 199 |
| lane 1 | 1 to 2 | #627 | 266 | 56 | 26 | 36 | 384 |
| lane 1 | 2 to 3 | #628 | 89 | 39 | 28 | 49 | 205 |
| lane 1 | 3 to 4 | #629 | 132 | 33 | 26 | 43 | 234 |
| lane 1 | 4 to 5 | #630 | 64 | 39 | 22 | 53 | 178 |
| lane 1 | 5 to 6 | #631 | 154 | 35 | 29 | 50 | 268 |
| lane 1 | 6 to 7 | #632 | 129 | 30 | 30 | 37 | 226 |
| lane 1 | 7 to 8 | #633 | 105 | 36 | 25 | 45 | 211 |
| lane 1 | Mean of 7 | | 134 | 38 | 27 | 45 | 244 |

Reading: every run's mean total is at or under the 246 s baseline, and D sits under its baseline in every row.
The slow `ack_to_backlog` refresh seen in the first two stages did not recur. The 4 to 5 hand-off in lane 0 is
absent because the run ended `launch-failed` there. Lane 1's 1 to 2 (A 266 s) is the slowest A, at #627's
ci-ok-to-unit-end. Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run <run> --unit <n>`:
  lane 0: BF-MVIV6WALSD7E (1), BF-MVK4JI81658D (2), T-MVI0VH8PMW1S (3), T-MVI0VHGSIXUN (4), T-MVI3JWQZ7FET (5),
  T-MVIH59CAZTX8 (6), T-MVIHGGWJV3OV (7); lane 1: T-MVG3L1RLO06J (1), T-MVG44YUNBBCO (3), T-MVG580GJALGW (4),
  T-MVI1H7UM0BMM (5), T-MVI2SJI3UX20 (6), T-MVI5X8OOE3AN (7), T-MVI8KFKHNEDC (8).
- **Routed:** T-MVG44YQFNNVZ, ops (`access`), by lane 1 unit 2. Its plan (batches/p12-fixtures/PLAN.md:56) allows
  this ending when the failure does not reproduce in the unit. #628 lands the sharper save/copy assertions and the
  evidence: 280 complete runs at seven-way concurrency, and a forced four-second helper delay that confirms
  ETIMEDOUT only as a possible mechanism. The route waits for the next hosted failure's subprocess outcome.
- **Transferred, superseded:** none.

## Found work and mints

| Slot | Task | Title | Source |
|---|---|---|---|
| 8 | T-MVKXJZQ2138Y | orbit test affected misses tests/batch-briefs.test.mjs for a standing grant change | lane 0 unit 2, in #624 |
| 9 | T-MVKYS8COSVC5 | orbit test affected misses chain/.mjs read by the operator-docs walk | lane 0 unit 3, in #625 |

Lane 1 unit 1's found item, deferred to this session, is BF-MVKGNJKJHR6O (slot 4, still TODO), so there was no new
mint. It is `boundary-considered`. Nine of 50 slots are used, and no discovery is unreconciled. All are agent
mints, held in intake.

## Decisions

- Agent decision (2026-10-23, yolo): keep T-MVG44YQFNNVZ's ops route without a lane hold. Why: the plan names the routed end, the evidence landed, and no remaining lane 1 task depended on it. Alternatives: hold lane 1 (rejected: six independent units would stall); send the unit back for another reproduction attempt (rejected: 280 runs is the plan's investigation, and the route asks for hosted evidence).
- Agent decision (2026-10-23, yolo): start lane 1 while lane 0 waited on its launch-failed retry, as `next` returned. Why: GitHub answered again, and the lanes' surfaces are independent. Alternatives: wait for lane 0's retry first (rejected: `next` gave start, and holding would idle the slot); start both (rejected: the lane limit is 1).
- Agent decision (2026-10-23, yolo): accept #627 with its `docs/BATCH.md` lines and freeze nothing. Why: lane 0 was not live, and its retry started from a green base that contains the change. Alternatives: freeze lane 0 (rejected: there was no unstarted base to protect); route the unit (rejected: the merged change is correct and documented).

## Risks and questions

- Four reader rules (#625, #626, #635, #636) act only after `orbit update`. The installed copy is 81 commits
  behind, so local affected selection still misses those tests until the update.
- BF-MVKGNJKJHR6O has now been worked around by four units. It is the cheapest unowned fix with the most
  local-run savings.
- The lane limit has been 1 for three stages. program-runtime and the later stages are single-lane, so the cap
  costs nothing until a two-lane stage returns.

## Dependencies and surfaces

No task dependency changed. There was one surface mismatch (#627) and no conflicts.

## Next

`program next` gives `stage-end`, then `stage-start` for `program-runtime` (eight units, one Codex lane).
