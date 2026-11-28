# Program 2026-10-23-1, stage `program-runtime`: end-stage report

Stage outcome asked for: eight units land on Codex, and every unit's pull request says it acts after the next
`orbit update`.

Result: **eight of eight units accepted and eight tasks closed**, in one run, `2026-10-23-1-program-runtime-0-1`,
on Codex (`gpt-6.1-sol`). It ran from 17:55:51Z to 22:10:36Z and ended `plan-complete`. **All eight PR bodies
name `orbit update`** as when their runtime change acts. The installed copy is now 101 commits behind
origin/main. The stage is `clean: false` because one surface check is non-empty (#646).

## Units

| Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Disposition |
|---|---|---|---|---|---|---|
| 1 | T-MVI3YB5ZDS78 | #639 | ef342d4 | 40002356435, 3fb863a, success | 2 | accepted, task closed |
| 2 | T-MVIAADD8LA9H | #640 | 188a489 | 40006068308, 0b3125a, success | 1 | accepted, task closed |
| 3 | T-MVIBO5MM77QI | #641 | 756efff | 40009496540, 7ed0279, success | 1 | accepted, task closed |
| 4 | T-MVICZO3ZWZCK | #642 | d890540 | 40012580121, 7491490, success | 1 | accepted, task closed; minted BF-MVLD6IKXOC7C |
| 5 | NF-MVG4OFU8MLYQ | #643 | 8caac5e | 40017023164, 112885a, success | 1 | accepted, task closed |
| 6 | EN-MV5XYKLJ9AE8 | #644 | 003727d | 40019764961, e932cb9, success | 1 | accepted, task closed |
| 7 | EN-MV6CIQ5VHRPR | #645 | 5ec601f | 40024708032, 8675810, success | 1 | accepted, task closed |
| 8 | EN-MVIXIGW4WVG9 | #646 | ab678f4 | 40030571573, 640751b, success | 2 | accepted by the boundary (outside files); minted BF-MVLHWQVF83I6, BF-MVLIG1Q261YW |

Skipped, superseded or unfinished units: none. `program next` logged `unit-accepted` mechanically for units 1-7.
Unit 8 was left for the boundary's surface ruling and accepted from `gh pr view 646` (MERGED, ci-ok success).

## CI publications and the rolling window

- **This stage:** 10 publications over 8 PRs, **1.25**. The extras are #639 and #646. #646's red run was the
  hosted macOS MINT fixture failure (tests/ops-ui.test.mjs:1954) that the unit minted as BF-MVLIG1Q261YW. The
  failure is in an unchanged fixture, and the green rerun is the final head.
- **Rolling window, the last ten accepted units** (#636, #637, #639-#646): 12 publications, **1.20**.
- **Program so far** (43 accepted units): 49 publications, 1.14.

## Surfaces and clean

| PR | Outside files | Ruling |
|---|---|---|
| #646 | AGENTS.md, bin/orbit | Both are in scope. The task's AC (archived en-mvixigw4wvg9.md:32) requires the AGENTS.md making-a-change line: change one brief section per pull request, so `orbit chain briefs-report` can attribute outcomes. bin/orbit dispatches the new `briefs-report` subcommand. The AGENTS.md line is a working practice and widens no authority. A single-lane stage has nothing to freeze |

Re-plan input, now seen in three stages: a lane that adds an `orbit` subcommand also touches `bin/orbit` and
`lib/operator-help.mjs`, and a lane whose criteria name AGENTS.md must list it.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Codex, token-metered) | 0 against budget_usd |
| Supervisor (`run-ended.cost_usd`) | 1.26 |
| Boundary during the stage (after unit 4) | 2.40 |
| **Stage, known** | **3.66** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 8 / 83) | 115.66 |
| Variance, known | **−112.00 (−97 %)**, at most −102.00 with this session at its cap |

The affected-fixtures stage-end session (USD 1.26), which also started this stage, is counted there. Wall clock
from `stage-start` (17:55:32Z) to `run-ended` (22:10:37Z) was 4 h 15 min.

## Section 11 metrics

From `metrics.stages["program-runtime"]`.

| Metric | Value |
|---|---|
| accepted_units | 8 |
| cost_per_accepted_unit | USD 0.16 (supervisor only) |
| window | 17:55:32Z to 22:11:54Z, 4.27 h |
| **accepted_units_per_hour** | **1.872** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 2, ended 1, cost_unknown 0, and this session is live. The ended one gives USD 2.40 / 8 = 0.30 |
| first_pass_share (episodes) | 1 (BF-MVLD6IKXOC7C, minted here, shows the episode attribution can overstate it) |
| retries, skipped_units, conflicts | 0, 0, 0 |
| surface_mismatches | 1 (#646) |
| escalations | none |
| plan_churn | 0 attempted |
| cache_rate | 0.982 |
| usage_coverage | runs 1/1, launches 8/8 |

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-23-1-program-runtime-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at ab678f4. Baselines: A 107,
B 56, C 25, D 58, total 246.

| Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #639 | 106 | 57 | 27 | 41 | 231 |
| 2 to 3 | #640 | 71 | 31 | 37 | 48 | 187 |
| 3 to 4 | #641 | 83 | 33 | 24 | 45 | 185 |
| 4 to 5 | #642 | 82 | 27 | 34 | 46 | 189 |
| 5 to 6 | #643 | 95 | 46 | 24 | 38 | 203 |
| 6 to 7 | #644 | 98 | 34 | 22 | 40 | 194 |
| 7 to 8 | #645 | 98 | 54 | 22 | 32 | 206 |
| Mean of 7 transitions | | 90 | 40 | 27 | 41 | 199 |

Reading: every transition is under the 246 s total baseline, and the mean is −47 s. This is the steadiest run of
the program: the totals span 185-231 s. Each phase is an observation, not a measured effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-23-1-program-runtime-0-1 --unit <n>`: T-MVI3YB5ZDS78 (1), T-MVIAADD8LA9H (2), T-MVIBO5MM77QI (3),
  T-MVICZO3ZWZCK (4), NF-MVG4OFU8MLYQ (5), EN-MV5XYKLJ9AE8 (6), EN-MV6CIQ5VHRPR (7), EN-MVIXIGW4WVG9 (8).
- **Routed, transferred, superseded:** none.

## Found work and mints

| Slot | Task | Title | Source |
|---|---|---|---|
| 10 | BF-MVLD6IKXOC7C | Program first-pass metrics attribute test-failure to the failed unit instead of its restart position | unit 4, in #642 |
| 11 | BF-MVLHWQVF83I6 | CLI-version fixture assumes its fake CLI records a call before the two-second probe deadline | unit 8, in #646 |
| 12 | BF-MVLIG1Q261YW | MINT delayed MERGED-write fixture can observe readiness without publishing its first title on hosted macOS | unit 8, in #646 |

Each passes backlog lint, and each check's `--test-name-pattern` matches real tests (1 and 5), so neither can pass
on zero tests. Twelve of 50 slots are used, and no discovery is unreconciled. All are agent mints, held in intake.

## Decisions

- Agent decision (2026-10-23, yolo): accept #646 with AGENTS.md and bin/orbit outside the lane surfaces. Why: the task's own AC requires the AGENTS.md line, bin/orbit only dispatches the new subcommand, and the rule widens no authority. Alternatives: route the unit as a rule change (rejected: the operator-owned task asked for it and it adds a practice, not a permission); revert the AGENTS.md line (rejected: it would fail the task's AC).

## Risks and questions

- The runtime fixes from this stage and the earlier ones act only after `orbit update`. The installed copy is 101
  commits behind: supervisors, gates and `orbit test affected` still run the old code.
- Intake now holds the runtime defects this program found: T-MVKKONFKTT2K (unit-cap vs plan-complete),
  T-MVKWCNE3KLOQ (queue-ejection usage limit), BF-MVLD6IKXOC7C (first-pass attribution), plus fixture flakes
  BF-MVKGNJKJHR6O, BF-MVLHWQVF83I6 and BF-MVLIG1Q261YW. None is admitted to this program, and the next plan
  should take them first.

## Dependencies and surfaces

No task dependency changed. There was one surface mismatch (#646) and no conflicts.

## Next

`program next` gives `stage-end`, then `stage-start` for `ops-docs` (six units, one Codex lane).
