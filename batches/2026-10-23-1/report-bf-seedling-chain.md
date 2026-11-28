# Program 2026-10-23-1, stage `bf-seedling-chain`: end-stage report

Stage outcome asked for: ten BF tasks close across two Codex lanes whose surfaces do not overlap (the Ops side and
the chain side); the report records each lane's surface check, the pair's conflicts (none expected) and clean.

Result: **ten of ten units accepted and ten tasks closed**, across two runs on Codex (`gpt-6.1-sol`), both ending
`plan-complete`. The lane limit was 1, so the lanes ran **one after the other**: lane 0 from 06:25:09Z to about
09:07Z, then lane 1 from 09:07Z to 11:37:47Z. With no overlap in time, there were **no conflicts** between the
pair. **Neither lane's surface check is clean**, so the stage is `clean: false`.

## Units

| Lane | Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Cycle | Accepted by |
|---|---|---|---|---|---|---|---|---|
| 0 | 1 | BF-MV66MYOAB4XK | #612 | fd644c5 | 39913611542, f19febd, success | 1 | 29 min 24 s | `next`; minted BF-MVKLF9YBPIA4 |
| 0 | 2 | BF-MV66QPSC224T | #613 | df7d489 | 39916023323, eadc207, success | 1 | 25 min 19 s | boundary (outside file) |
| 0 | 3 | BF-MV8RZEJAD9HU | #614 | c5ba49d | 39920848749, ba43391, success | 1 | 29 min 42 s | `next` |
| 0 | 4 | BF-MV8UWCMR0QBK | #615 | 98c8a98 | 39924782689, 68d56db, success | 2 | 33 min 2 s | boundary (outside file) |
| 0 | 5 | BF-MVGK7CXMIM66 | #616 | 8ddcad5 | 39928043593, 5890f41, success | 1 | 26 min 17 s | `next` |
| 1 | 1 | BF-MV6EFCUNNS40 | #617 | 0e43194 | 39933040449, 1f353f0, success | 1 | 39 min 11 s | `next` |
| 1 | 2 | BF-MVG370I0IZ3D | #618 | 9c1372d | 39935769784, 05ebd21, success | 1 | 15 min 57 s | `next` |
| 1 | 3 | BF-MVFC51L7AQ49 | #619 | fdee432 | 39941538972, 9817f43, success | 2 | 49 min 14 s | boundary (outside files) |
| 1 | 4 | BF-MVHE11ZMV1D6 | #620 | 1146ab9 | 39943888375, 9713fbb, success | 1 | 15 min 32 s | `next` |
| 1 | 5 | BF-MV9K2JO7RYGX | #621 | 433c6da | 39946192127, 7d387e5, success | 1 | 19 min 8 s | boundary (outside file) |

Skipped, superseded or unfinished units: none. That is 12 publications over 10 PRs, 1.20, all green at their final
heads. For four PRs, `program next` correctly left `unit-accepted` to the boundary session, because their diffs
had files outside the lane surfaces (section 5, "reading: outside"). The session ruled on them and logged
acceptance and the surface checks from `gh pr view` (MERGED, ci-ok success).

## Surfaces and clean

| PR | Lane | Outside files | Ruling |
|---|---|---|---|
| #613 | 0 | plugin/skills/orbit-mint/SKILL.md | landing-text fix reached the mint skill; not in lane 1's surfaces |
| #615 | 0 | tests/templates.test.mjs | template pin for the brief change; not in lane 1's surfaces |
| #619 | 1 | package.json, tests/backlog-integrity.test.mjs, tests/helpers/backlog-read-audit.mjs, tests/helpers/ci-shard.mjs | the backlog-only CI path's integrity list and shard helper |
| #621 | 1 | package.json | the `test:memory-guard` script AC1 required |

No sibling was live when any of these was ruled, so nothing was frozen. Every outside file was already on main
when the next lane or stage started. `clean` is false for two reasons: these surface checks, and lane 1's
`admission` hold at the stage start (code `lanes`, limit 1). Both are signals the controller counts. The lane
limit stays at 1. Re-plan input: lanes that change test wiring should list `package.json` and the
backlog-integrity helpers, and mint or brief changes should list `plugin/skills/**` and `tests/templates.test.mjs`.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Codex, token-metered) | 0 against budget_usd |
| Supervisors (`run-ended.cost_usd`) | 1.94 (0.97 lane 0, 0.96 lane 1) |
| Boundaries during the stage (lane 0 unit 1; lane 0 end and lane 1 start) | 2.04 (0.19, 1.84) |
| **Stage, known** | **3.98** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 10 / 83) | 144.58 |
| Variance, known | **−140.60 (−97 %)**, at most −130.60 with this session at its cap |

The bf-ops stage-end session (USD 3.00), which also started lane 0, is counted in bf-ops. Wall clock from
`stage-start` (06:24:36Z) to lane 1's `run-ended` (11:37:47Z) was 5 h 13 min.

## Section 11 metrics

From `metrics.stages["bf-seedling-chain"]`.

| Metric | Value |
|---|---|
| accepted_units | 10 |
| cost_per_accepted_unit | USD 0.19 (supervisors only) |
| window | 06:24:36Z to 11:39:43Z, 5.25 h |
| **accepted_units_per_hour** | **1.904** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 3, ended 2, cost_unknown 0, and this session is live. The ended two give USD 2.04 / 10 = 0.20 |
| first_pass_share (episodes) | 1 |
| retries, skipped_units, conflicts | 0, 0, 0 |
| surface_mismatches | 4 |
| escalations | none |
| plan_churn | 0 attempted |
| cache_rate | 0.985 |
| usage_coverage | runs 2/2, launches 10/10 |

At 1.90 accepted units per hour, this stage was a little below bf-ops (2.03). The serial lanes cost nothing in
throughput per unit, but the stage took the wall clock of two lanes.

## The turnaround reading per unit, by phase

Commands: `node chain/turnaround.mjs 2026-10-23-1-bf-seedling-chain-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json` and the same for `-1-1`, run from the boundary worktree at
433c6da. Baselines: A 107, B 56, C 25, D 58, total 246.

| Run | Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| lane 0 | 1 to 2 | #612 | 91 | 44 | 31 | 50 | 216 |
| lane 0 | 2 to 3 | #613 | 290 | 34 | 26 | 531 | 881 |
| lane 0 | 3 to 4 | #614 | 44 | 39 | 27 | 77 | 187 |
| lane 0 | 4 to 5 | #615 | 110 | 42 | 26 | 47 | 225 |
| lane 0 | Mean of 4 | | 134 | 40 | 28 | 176 | 377 |
| lane 1 | 1 to 2 | #617 | 177 | 34 | 24 | 68 | 303 |
| lane 1 | 2 to 3 | #618 | 71 | 38 | 20 | 44 | 173 |
| lane 1 | 3 to 4 | #619 | 49 | 63 | 25 | 37 | 174 |
| lane 1 | 4 to 5 | #620 | 80 | 35 | 35 | 40 | 190 |
| lane 1 | Mean of 4 | | 94 | 43 | 26 | 47 | 210 |

Reading: lane 1's mean total, 210 s, is under the baseline. Lane 0's mean, 377 s, comes from one transition: 2 to
3 (#613), with A 290 s and D 531 s. That D is again `ack_to_backlog`, as in the first two bf-ops transitions.
Mean `usage_to_accepted` is 2028 s (lane 0) and 598 s (lane 1). These are not delays to the next unit: they
measure the four PRs whose acceptance waited for the boundary's surface ruling. The successors had already
launched. Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run <run> --unit <n>`:
  lane 0: BF-MV66MYOAB4XK (1), BF-MV66QPSC224T (2), BF-MV8RZEJAD9HU (3), BF-MV8UWCMR0QBK (4), BF-MVGK7CXMIM66 (5);
  lane 1: BF-MV6EFCUNNS40 (1), BF-MVG370I0IZ3D (2), BF-MVFC51L7AQ49 (3), BF-MVHE11ZMV1D6 (4), BF-MV9K2JO7RYGX (5).
- **Routed, transferred, superseded:** none in this stage. BF-MV60OAWALZ9T (bf-ops) is still routed product.

## Found work and mints

| Slot | Task | Title | Source |
|---|---|---|---|
| 6 | BF-MVKLF9YBPIA4 | Codex seedling has no topic identity in the live-agent probe, leaving its untouched backlog worktree eligible for cleanup | lane 0 unit 1, in #612 |
| 7 | T-MVKWCNE3KLOQ | A queue-ejected unit's repair that ends on a usage limit is read as second-crash | lane 1 unit 1, deferred; minted here |

Lane 1's plan had `mint: none`, so four of its unit-ends were `discovery-deferred` to this session. The session
reviewed each and logged `boundary-considered` for units 1, 2, 3 and 5. It minted one task. It minted nothing
for the rest, for these reasons:

- **Inherited ORBIT_MAIN in the ops-ui stranded-tasks fixture** (lane 0 unit 1, lane 1 units 1 and 3): this is
  BF-MVKGNJKJHR6O (slot 4), still TODO.
- **ops/load_state.mjs:20's root default**: no defect reproduced, because an explicit root wins.
- **operator-docs.test following an unnamed task link, and the static-safety and design-map-retrieval fixture
  paths**: covered by #619, which added those tests to the shared backlog-integrity list.
- **package.json's `test:memory-guard`** (#621): a surface mismatch, ruled above.

Seven of 50 slots are used, and no discovery is unreconciled.

## Decisions

- Agent decision (2026-10-23, yolo): accept the four outside-file PRs from their GitHub readings and freeze nothing. Why: each is MERGED with a green ci-ok, the files are wiring the unit's criteria needed, and no sibling lane was live or owns them. Alternatives: freeze the sibling lane (rejected: none was live, and lane 1's surfaces do not include any of the files); route the units (rejected: nothing is wrong with the merged work).
- Agent decision (2026-10-23, yolo): mint T-MVKWCNE3KLOQ, but not the other deferred items. Why: only the queue-ejection usage-limit ordering is an unowned defect confirmed in code (chain/run.mjs:811-818 skips `usageLimitIn`); the rest are owned, covered or not reproduced. Alternatives: mint every item (rejected: duplicates and non-defects); mint none (rejected: the defect would have no owner).

## Risks and questions

- BF-MVKGNJKJHR6O makes tests/ops-ui.test.mjs fail locally wherever the caller exports ORBIT_MAIN. Three units
  worked around it by clearing ORBIT_MAIN for tests. It is the cheapest unowned fix that keeps the next stage's
  fixture work honest.
- The lane limit has stayed at 1 for two stages. affected-fixtures plans two lanes, which will also run one at a
  time unless a stage ends clean. With T-MVKKONFKTT2K unfixed, a ten-unit lane cannot end clean.
- The installed copy is 49 commits behind origin/main. Supervisors and gates run the installed code, so this
  stage's chain fixes act after `orbit update`.

## Dependencies and surfaces

No task dependency changed. Pair conflicts: none, because the lanes never overlapped in time. Surface mismatches: the four above.

## Next

`program next` gives `stage-end`, then `stage-start` for `affected-fixtures` (two Codex lanes: the
affected-test loop, 7 units; the fixture flakes, 8 units).
