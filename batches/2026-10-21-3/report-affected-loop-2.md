# Program 2026-10-21-3, stage `affected-loop-2`: end-stage report

Stage outcome asked for: five units land in order on Codex `gpt-6.1-sol`. They close four more affected-test
selection gaps and the one-shell worktree claim.

Result: **five of five units accepted, in plan order**, in one run, `2026-10-21-3-affected-loop-2-0-1`. It started
at 19:00:07Z and ended `plan-complete` at 20:53:31Z. Every pull request went green on its first CI publication:
five publications for five PRs, no fix round, no rerun. There was no health episode, hold, freeze, re-plan, route
or skip. One vendor error was recovered by the supervisor (below). The stage ends `clean: true`. All five tasks are
closed, with actuals filled at this stage end.

## Units

| Unit | Id | Task | PR | Merge | Final ci-ok run, head | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | launch-lock-rows | T-MVHYZZDWNKQQ | #558 | a118dd7 | 39662129418, a9148ae, success | 1 | 36 min 45 s | accepted, task closed |
| 2 | docs-test-walk-rows | T-MVHZZW3LYFCV | #559 | 0faed04 | 39664269727, f07dba7, success | 1 | 11 min 59 s | accepted, task closed |
| 3 | docs-test-text-rows | T-MVHZZVVCI9F5 | #560 | 1a30cc8 | 39666403067, adeb89c, success | 1 | 15 min 57 s | accepted, task closed |
| 4 | jev-guard-rows | T-MVHZZWJZPAE1 | #561 | 05f5bac | 39668947397, 35e8a7a, success | 1 | 13 min 0 s | accepted, task closed |
| 5 | one-shell-claim | T-MVHZZWBQU840 | #562 | 0cfc7b5 | 39671518615, 82137d4, success | 1 | 26 min 54 s | accepted, task closed |

Skipped, superseded or unfinished units: none. Each `unit-accepted` was logged mechanically by `program next`,
with `ci: success`, the merge SHA above and `ci_attempts` 1. Each `surface-check` has `outside: []`, and each pull
request body carries the final-ci marker. There were six agent launches for five units, all Codex `gpt-6.1-sol`,
and one supervisor (Claude).

**Unit 1's recovery launch.** The first agent (session 01a15fd6, launched 19:00:26Z) opened #558 and queued its
merge. It then exited on a Codex vendor error, "Selected model is at capacity", before `unit-end` and the handover.
The supervisor wrote the handover at 19:32:21Z and launched a recovery agent (01a15ff3, `recovery: true`) at
19:32:33Z, which ended the unit at 19:38. No health episode was logged, since the supervisor handled it inside the
run. It cost about 6 minutes of unit 1's 37.

Non-unit pull requests merged during the stage: #557 (routing stage end), from this program's boundary. Unit 1's
mint (T-MVIHGGWJV3OV) landed inside #558.

## CI publications

| PR | Publications | Causes |
|---|---|---|
| #558, #559, #560, #561, #562 | 1 each | first (green) |

That is 5 publications over 5 PRs, 1.00, with no flake and no fix round. **Standing decision 1 was not invoked.**
This is the first stage of the program with no fix round. Its units edit the selection maps the earlier fix rounds
tripped on, and each ran the tests it added locally.

## Cost and time against the appetite share

The Codex units are token-metered (`metering: tokens`, `token_only`), on the operator's Codex plan. Their dollars
are not drawn on the program's USD budget, and the budget lists them at 0 known dollars. Their usage is reported in
tokens, as the program file's appetite says.

| Item | Value |
|---|---|
| Codex agent tokens, six sessions (from `agent-usage` / `unit-end`) | input 990,882; cache read 42,025,472; output 147,948 |
| per unit (input / cache read / output) | unit 1: 401,937 / 11,896,576 / 41,987 (two sessions); unit 2: 149,851 / 5,614,464 / 19,810; unit 3: 146,847 / 8,273,920 / 25,899; unit 4: 134,363 / 5,421,696 / 24,074; unit 5: 157,884 / 10,818,816 / 36,178 |
| Supervisor (Claude) | USD 1.22 |
| Unit-end boundary during the stage (after unit 1) | USD 0.30 |
| **Stage, known dollars** | **USD 1.51**, plus the Codex tokens above |
| This stage-end boundary | unknown when written; capped at USD 8 |
| Appetite share (400 × 5 / 24) | USD 83.33 |
| Variance, known dollars | −81.82, or at most −73.82 with this session at its cap; the share was sized for a Fable or Opus stage |

The routing stage-end session (USD 3.22), which also started this stage, is counted in the routing stage. Wall
clock from `stage-start` (18:59:46Z) to the run's end was 1 h 54 min. The program has settled USD 131.81 of 400.
The forecast is USD 13.01 per accepted unit over the 9 dollar samples, with no breach. Token-only units are not
dollar samples.

## Section 11 metrics

From `metrics.stages["affected-loop-2"]`, read with the dev copy's code at 0cfc7b5.

| Metric | Value |
|---|---|
| accepted_units | 5 |
| cost_per_accepted_unit | USD 0.24 (supervisor only: Codex units count 0 known dollars) |
| window | 18:59:46Z to 20:54:32Z, 1.91 h |
| **accepted_units_per_hour** | **2.614** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 2, ended 1, cost_unknown 0, and this stage-end session is still live. The one ended boundary gives USD 0.30 / 5 = 0.06 before this session |
| first_pass_share | 1 (episodes); actuals first-pass 5 of 5 |
| retries, skipped_units, surface_mismatches, conflicts | 0, 0, 0, 0 |
| escalations, plan_churn | none, 0 |
| cache_rate | 0.977 |
| usage_coverage | runs 1/1, launches 5/6 (unit 1's first session reported `agent-usage` but no `unit-end`) |

Against the comparison set (report-throughput.md): 2.61 accepted units per hour is at the top of its 0.68 to 2.63
range, beside 2026-10-20-2 (2.626, also Codex). That is above this program's Fable stages (1.47, 1.66) on smaller
tasks, 1 to 2 points each. Only one of five unit ends needed a mid-stage boundary.

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-21-3-affected-loop-2-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 0cfc7b5. The baseline is
also a Codex run.

| Transition | PR | A | A baseline | B | B baseline | C | C baseline | D | D baseline | total | total baseline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #558 | 61 | 107 | 31 | 56 | 16 | 25 | 53 | 58 | 161 | 246 |
| 2 to 3 | #559 | 33 | 107 | 30 | 56 | 15 | 25 | 40 | 58 | 118 | 246 |
| 3 to 4 | #560 | 154 | 107 | 36 | 56 | 16 | 25 | 50 | 58 | 256 | 246 |
| 4 to 5 | #561 | 23 | 107 | 31 | 56 | 27 | 25 | 59 | 58 | 140 | 246 |
| 5, last | #562 | 99 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 4 transitions | | 68 | 107 | 32 | 56 | 19 | 25 | 51 | 58 | 169 | 246 |

The handover sub-phases (means of 4) were: end_to_handover 1 (baseline 23), handover_to_usage 9 (11),
usage_to_accepted 17 (9), accepted_to_launch 6 (13), start_to_ack 4 (5), ack_to_backlog 46 (53), backlog_to_unit 0
(0) and end_to_run_ended 43 (57, last row only).

Reading: the mean total is 169 s against 246 s, −77 s. Every phase is at or under the baseline on the mean. 1 to
2's D (53 s) includes the wait for the unit 1 ruling (`boundary-pending` 19:38:40Z, `boundary-considered` about 30 s
later). 3 to 4's A (154 s) is the only phase well over the baseline: ci-ok to unit-end on #560. The run log shows
no event in that gap, so it reads as agent time on the closing turn. Each phase is an observation, not a measured
effect.

## Tasks

- **Closed by accepted units**, re-closed at this stage end with `backlog_cli.mjs done <id> --run
  2026-10-21-3-affected-loop-2-0-1 --unit <n>`, each with `harness: codex`, `pr`, `ci_attempts: 1`,
  `first_pass: true`, `outcome: accepted`. Codex has no `cost_usd`.
  - T-MVHYZZDWNKQQ (1), T-MVHZZW3LYFCV (2), T-MVHZZVVCI9F5 (3), T-MVHZZWJZPAE1 (4), T-MVHZZWBQU840 (5).
- **Routed, transferred, superseded:** none.
- **Minted, intake, none admitted:** T-MVIHGGWJV3OV, chain/launch.mjs coverage omits three launcher-execution
  tests (unit 1, program slot 8, landed in #558; `minted` logged by the unit 1 boundary).
- **Found, not minted:** none. Units 2 to 5 ended with empty found lists.

## Decisions, alternatives and rulings

- **Unit 1 boundary:** no freeze. The unit's own mint was reconciled to slot 8 and stays intake. Later units must
  not absorb its scope. None did: #559 to #562 touched no chain/launch.mjs coverage row.
- **This stage end:** nothing to rule. The token-metered zero-dollar Codex rows in `budget.invocations` are by design
  (chain/program-model.mjs, `token_only`), not a defect. This report gives their tokens.

## Risks and questions

- **The one-shell worktree claim (#562) is a plugin hook change.** It reaches sessions only after `orbit update`
  refreshes the plugin, so the legibility and runtime-fixes stages still run the old hook. Their agents may need
  the EnterWorktree recovery once more. T-MVI8KFKHNEDC (the failed-call case) remains intake.
- **Codex capacity.** The vendor's "model at capacity" exit cost one recovery launch. The runtime-fixes stage also
  runs on Codex. A repeat is handled the same way. Repeated exits would surface as a health episode under the
  playbook.
- The selection maps changed in four units (`tests/fixtures/review-coverage-extra/` and ops/test_affected.mjs).
  T-MVIH59CAZTX8 (static-safety for new runtime files) and T-MVIHGGWJV3OV (launch.mjs execution tests) are the
  remaining known gaps, both intake.
- No question for the operator from this stage. EN-MVI04POXB495's grant line (throughput) is still routed to you.

## Dependencies, surfaces, reasons

- All five units stayed inside the lane's predicted surfaces. No sibling lane, nothing to freeze or notify.
- The changed interfaces:
  - **Selection rows** under tests/fixtures/review-coverage-extra/ (#560, #561). These are read from the
    repository, so they apply to later stages' `orbit test affected` at once.
  - **Selection code** in ops/test_affected.mjs (#559, #561). This runs from the installed copy, so it applies
    after the next `orbit update`.
  - **plugin/hooks/worktree-claim.mjs** (#562). This applies after the next `orbit update` too.
  - **chain/briefs/AGENT.md's one-shell start text** (#562).
- No later stage depends on this stage's tasks.

## Next

`program next` decides the next stage, `legibility` (6 units, Opus 5.5, share USD 100). Its plan is
batches/p11-legibility/PLAN.md and is unchanged. No exception plan.
