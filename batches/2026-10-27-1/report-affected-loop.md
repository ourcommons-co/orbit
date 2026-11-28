# Stage report: affected-loop (program 2026-10-27-1)

Stage `affected-loop`, lane 0, run `2026-10-27-1-affected-loop-0-1`, plan `batches/p13-affected-loop/PLAN.md`, engine
Claude `claude-opus-5-5[1m]`. Written by the stage-end boundary session (lease 3) from its worktree at 5082f889.

**Outcome against the stage's `outcome:`** The four selection gaps in ops/test_affected.mjs's maps closed, each with
a row or rule that selects the missed test and a CLI test proving it. The coverage rows (#818, #821) are data the
command reads from the checkout, so later stages' units get them from the merged base. #819's operator-docs walk is
a change to ops/test_affected.mjs itself: the installed `orbit test affected` runs it only after `orbit update`.
#820 changed only tests/test-affected.test.mjs: the row its task asked for had landed after the task was minted,
so the unit pinned it with a regression test instead. The units themselves surfaced five more gaps of the same class
(below).

## Units and pull requests

4 completed and accepted, 0 skipped, 0 superseded, 0 unfinished. The run ended `plan-complete` (units 1 to 4).

| Unit | Task | PR | Merge commit | `ci-ok` (final head) | CI attempts (unit-end / accepted) | Agent cost (USD) | Cycle (s) |
|---|---|---|---|---|---|---|---|
| 1 | T-MVKXJZQ2138Y | #818 | de7d0052 | success | 1 / 2 | 4.22 | 1646 |
| 2 | T-MVKYS8COSVC5 | #819 | 443a28c6 | success | 5 / 6 | 4.73 | 2250 |
| 3 | T-MVNF9LEZUQLE | #820 | 8536240c | success | 3 / 4 | 7.24 | 1349 |
| 4 | T-MVNSUQS6JGV7 | #821 | 5082f889 | success | 3 / 4 | 3.42 | 1523 |

Verified at this boundary with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup`: all four MERGED with
the merge commits above and one successful `ci-ok` each. Units 2 and 3 ran in one agent session (7.47 USD for both,
by the launch accounting). Unit 2 took the most CI attempts (5 by its own count).

Surface checks: one `surface-check` per unit, every one with `outside: []`. No freezes, decisions to lanes, holds,
health episodes or re-plans in this stage.

## Tasks

- **Closed (4):** T-MVKXJZQ2138Y, T-MVKYS8COSVC5, T-MVNF9LEZUQLE, T-MVNSUQS6JGV7. Their actuals were filled from the
  logs at this boundary (`ops/backlog_cli.mjs done <id> --run 2026-10-27-1-affected-loop-0-1 --unit <n>`), landed
  with this report.
- **Routed, transferred, superseded, minted by a unit:** none.
- **Minted at this boundary from the deferred found lists (3 tasks, slots 9 to 13):**

| Slots | Task | Title | Kind, points | From |
|---|---|---|---|---|
| 9, 10 | BF-MVR6JA8UFKQ1 | Route tests that read the repository config, or a file a config key names, through R16 | bugfix, 2 | unit 1 |
| 11 | BF-MVR6JAC6G7VE | Select tests/design-map-dev.test.mjs for the ops modules its evaluator imports | bugfix, 1 | unit 3 |
| 12, 13 | BF-MVR6JAFCZHOW | Select the tests that spawn ops/task_brief.mjs or mint from a kind template | bugfix, 2 | unit 4 |

  Each criterion's check was run at this boundary (`lint --run-checks`, and the inline `node -e` row checks by hand):
  every one fails before its fix and fails cleanly, not on a syntax error.
- **Found and held:** none new this stage.

Agent mints are intake: none is admitted to this program.

## Cost and time against the appetite share

| | USD |
|---|---|
| Unit agents (3 launches, 4 units) | 15.39 |
| Supervisor | 0.91 |
| Run total (`run-ended.cost_usd`) | 16.31 |
| Boundary lease 3 (this session; its 10.00 allowance until it settles) | up to 10.00 |
| **Stage total** | **up to 26.31** |
| Appetite share (1200 × 4 / 37) | 129.73 |
| Variance | at least −103.42 (−79.7%) |

Boundary lease 2 (5.12) ended chain-fixes and started this stage; the program's stage metrics count it in
chain-fixes. Time: `stage-start` 19:09:08Z to `run-ended` 21:08:35Z, 1.99 hours for 4 units. The forecast at this
boundary is 6.59 USD per accepted unit (interval 3.42 to 7.98, 12 samples, overhead 0.78), 164.81 USD for the 25
open units: no breach. Program spend so far: 95.06 USD settled (status's accounting, with lease 3's allowance) of
1200.

## Section 11 metrics

From `orbit chain program status 2026-10-27-1 --json` at this boundary:

| | This stage | Program so far |
|---|---|---|
| accepted_units | 4 | 12 |
| **accepted_units_per_hour** | **1.96** (2.04 h window) | 1.31 (9.16 h window) |
| cost_per_accepted_unit | 4.08 | 7.92 |
| **boundary_usd_per_accepted_unit** | null until lease 3 ends; by hand, lease 3's settled cost / 4, at most 2.50 | chain-fixes: 0.78 |
| **Coverage** | boundaries launched 1, ended 0, cost unknown 0; usage 3 of 3 launches | launched 3, ended 2; usage 10 of 10 launches in 2 of 2 runs |
| first_pass_share | 1.0 | 0.917 |
| cache_rate | 0.987 | 0.990 |

retries 0, skipped_units 0, surface_mismatches 0, conflicts 0, escalations none, plan churn 0, messages 0, for both.

## Turnaround

Command: `node chain/turnaround.mjs 2026-10-27-1-affected-loop-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 5082f889.

| Transition | PR | A | A base | B | B base | C | C base | D | D base | total | total base |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 to 2 | #818 | 117 | 107 | 37 | 56 | 15 | 25 | 39 | 58 | 208 | 246 |
| 2 to 3 | #819 | 95 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 140 | 246 |
| 3 to 4 | #820 | 53 | 107 | 47 | 56 | 13 | 25 | 31 | 58 | 144 | 246 |
| 4, last | #821 | 128 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 3 | | 88 | 107 | 42 | 56 | 14 | 25 | 35 | 58 | 164 | 246 |

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start.
Sub-phase means (baseline): end_to_handover 1 (23), handover_to_usage 19 (11), usage_to_accepted 18 (9),
accepted_to_launch 5 (13), start_to_ack 53 (5), ack_to_backlog unknown (53), backlog_to_unit 0 (0), end_to_run_ended
47 (57, last row only).

Reading: the mean total is 164 s against 246 s, −82 s, and every phase mean is under the baseline. Chain-fixes'
14.5-minute refresh wait did not recur. 2 to 3 has no launch marks because units 2 and 3 shared a session.
start_to_ack is again about ten times the baseline (53 s against 5), as in chain-fixes (48 s). Two stages make it a
steady cost of the current brief's start, not noise: a candidate for a turnaround task if it holds through the next
stage. Each phase is an observation, not a measured effect.

## Decisions

- Agent decision (2026-10-28, yolo): mint unit 1's two discoveries as one task, BF-MVR6JA8UFKQ1 (slots 9 and 10).
  Why: the unmapped `.orbit/config.json` read and R16's blindness to config-key reads have one cause. Extending the
  guard makes it report every unmapped config reader, which covers the survey unit 1 did not do. Alternatives: fold
  the config row into BF-MVR13ELFL3MI (rejected: that task is about runtime files, and the guard would still miss
  the class); two tasks (rejected: the guard's own fix produces the row, so two units would touch the same lines).
- Agent decision (2026-10-28, yolo): mint unit 4's two discoveries as one task, BF-MVR6JAFCZHOW (slots 12 and 13).
  Why: both are leftovers of T-MVNSUQS6JGV7's theme (dispatch regressions for template and brief changes), in the
  same maps and the same CLI test file. Alternatives: two tasks (rejected: two units editing one map file and one
  test for two rows); a guard for every test that spawns an ops script by path (rejected for this mint: a larger
  design change, named in the task as a candidate, not its scope).
- Agent decision (2026-10-28, yolo): mint unit 3's discovery as its own task, BF-MVR6JAC6G7VE (slot 11). Why: a
  different test and different rows; it stands alone. Alternatives: fold it into BF-MVR6JAFCZHOW (rejected: unrelated
  files, which would blur both tasks' criteria); hold it (rejected: it is ready agent work).

## Risks and questions

- **The selection gaps keep coming.** This stage closed four and its own units found five more of the same class:
  tests that read a file the maps do not route to them, through a config key, a transitive import or a spawned
  script path. Chain-fixes found another (BF-MVR13ELFL3MI). Row-by-row fixes converge slowly. A structural answer
  would derive selections from a test's static imports and spawned paths, as R16 already does for docs read by path.
  That is a design decision for a future program, not for these boundaries, so this report only names it.
- **Update lag**, as in chain-fixes: the installed copy is 50 commits behind `origin/main` at this boundary. The
  chain engine and config fixes (#809 to #816) and the hooks' unknown-key gap (T-MVQXB6W2QU0J, minted, not admitted)
  still apply to the installed runtime until `orbit update`. The features stage is still the likeliest to add a
  config key.

## Dependencies and surfaces

No dependency runs from affected-loop to a later stage. The surface checks found nothing outside the lane's surfaces
or the shared `backlog/**`. The minted tasks touch tests/review-inventory.test.mjs, tests/test-affected.test.mjs
and tests/fixtures/review-coverage-extra/. The test-guards stage's planned tasks add static guards under tests/ but
name other files, so none conflicts with a lane.

## Next

`orbit chain program next` decides. The planned order continues with `ops-fixes` (9 units, appetite share 291.89).
No exception plan is needed: no holds, freezes, health episodes or forecast breach.

## Intake so far

- critical: none.
- minted-not-admitted (11): T-MVQXB6W2QU0J, BF-MVR13ELFL3MI, BF-MVR13EOVH409, DO-MVR13ES5NCCV, DO-MVR13EVHXGX7,
  BF-MVR13EYWQXTI, BF-MVR13F2C3DO7, BF-MVR13F69G18V (report-chain-fixes.md), and BF-MVR6JA8UFKQ1, BF-MVR6JAC6G7VE,
  BF-MVR6JAFCZHOW (above).
- found-held (3, unminted, from chain-fixes): unit 6's plan-time config-key rule; unit 3's `unit-dropped` fallback
  removal; unit 8's `shellcheck -s` refusal.
- operator-minted: none observed. claimed-blocking-but-rejected: none (no `blocks` claims).
