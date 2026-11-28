# Program 2026-10-21-3, stage `throughput`: end-stage report

Stage outcome asked for: five units of docs/plans/program-throughput/PLAN.md land in its order on Fable. The
stage report tabulates the two new metrics over the comparison set as unit 1 computed them, and says whether unit
5 met AC3 or routed the grant line.

Result: **five of five units accepted, in plan order**, in one run, `2026-10-21-3-throughput-0-1`. It ended
`plan-complete` at 16:23:30Z. There were seven CI publications for five pull requests: one flaky retry (#543,
macOS) and one fix round (#546). There was no health episode, hold, freeze, re-plan or skip. **Unit 5 routed
the grant line.** EN-MVI04POXB495's AC3 (`limits.lanes` at most 2) is unmet because its "Operator approval"
section quotes no dated operator words. The task is routed ops with `access: the grant widening is the
operator's`. Its AC1, AC2 and AC4 (the conflict signal, the session-count hold and the docs) landed in #550.
The stage ends `clean: true`.

## Units

| Unit | Id | Task | PR | Merge | Final ci-ok run, head | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | goodput-metrics | EN-MVI04P87CVFC | #543 | 1ea239f | 39607617411 (attempt 2), d3d111a, success | 2 | 37 min 26 s | accepted, task closed |
| 2 | multi-stage-brief | DO-MVI04PGQ559M | #545 | 5a478cc | 39613980118, 7b2bc7e, success | 1 | 31 min 31 s | accepted, task closed |
| 3 | two-lane-cut-brief | DO-MVI04PKUHINR | #546 | de5f1eb | 39619771746, 53dda29, success | 2 | 35 min 56 s | accepted, task closed |
| 4 | stage-end-discoveries | EN-MVI04PCHPZOI | #548 | 885a7d7 | 39626922545, be98fc5, success | 1 | 45 min 31 s | accepted, task closed |
| 5 | lane-ceiling | EN-MVI04POXB495 | #550 | b744caf | 39632937414, 4bcb4f9, success | 1 | 36 min 3 s | accepted, task routed (ops, access) |

Skipped, superseded or unfinished units: none. Each `unit-accepted` was logged mechanically by `program next`,
with `ci: success`, the merge SHA above and `ci_attempts` equal to the Publications column. Each
`surface-check` has `outside: []`. Each pull request body carries the final-ci marker with the run id and head
SHA above. Five agent launches for five units, all on `claude-fable-5-1`. One supervisor.

Non-unit pull requests merged during the stage: this program's boundary mint PRs #544, #547 and #549, all
backlog-only, plus this stage-end PR.

## CI publications per pull request, by cause

| PR | Publications | Causes (from the body's CI attempts list) |
|---|---|---|
| #543 | 2 | first 39607617411 attempt 1 (red, `test-macos` only: tests/ops-load.test.mjs:472 timed out on `surviving descendant starts`, a file the diff does not touch); flaky retry, same run attempt 2 (green) |
| #545 | 1 | first 39613980118 (green) |
| #546 | 2 | first 39618570627 (red, `test-macos`: R16 in tests/review-inventory.test.mjs, because docs/PROGRAM.md's coverage row lacked tests/program-brief.test.mjs); fix round 39619771746 (green) |
| #548 | 1 | first 39626922545 (green) |
| #550 | 1 | first 39632937414 (green) |

That is 7 publications over 5 PRs, 1.40 raw. Without the flaky retry it is 6 over 5, 1.20. **Standing decision 1
was not strictly invoked.** #543's red was neither BF-MVFC51PRDC2J's nor BF-MVHBIAXJUL0X's signature. The agent
reran the failed macOS job once on its own reasoning, and recorded it in the body as a flaky retry with the run, job
and assertion. That evidence is now T-MVI5X8OOE3AN, minted at the unit 1 boundary. Neither named task gets a note.
#546's fix round was a docs coverage row that `orbit test affected` did not flag. The unit fixed it in its own
pull request (53dda29).

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Five Fable unit agents (settled invocations) | 64.87 (11.72, 9.96, 13.56, 17.29, 12.33) |
| Supervisor | 1.14 |
| Run total (`run-ended.cost_usd`) | 66.01 |
| Unit-end boundaries 1 to 4 (this program's sessions after units 1 to 4) | 3.11 (1.26, 0.39, 0.75, 0.72) |
| **Stage, known** | **69.12** |
| This stage-end boundary | unknown when written; capped at 8 |
| Appetite share (400 × 5 / 24) | 83.33 |
| Variance, known | **−14.21 (−17 %)**, or at most −6.21 with this session at its cap |

The forecast was USD 8 to 25 per Fable unit. The units came in at 9.96 to 17.29, all inside it. Wall clock from
`stage-start` (13:01:23Z) to the run's end (16:23:30Z) was 3 h 22 min. The program's `wall_clock_hours` is 48. The
forecast at this boundary (`program status`) is USD 12.92 per accepted unit with interval 11.72 to 13.56, over
5 samples. That gives USD 129.22 for the 10 open units counted, with no breach.

## Section 11 metrics

From `metrics.stages.throughput`, read with the dev copy's code at 885a7d7+ (`./bin/orbit chain program status
2026-10-21-3 --json`). The installed copy predates unit 1's change and prints no goodput fields.

| Metric | Value |
|---|---|
| accepted_units | 5 |
| cost_per_accepted_unit | USD 13.20 |
| window | 13:01:23Z to 16:25:34Z, 3.40 h (stage-start to this reading) |
| **accepted_units_per_hour** | **1.469** |
| **boundary_usd_per_accepted_unit** | **null**: `boundary_coverage` is launched 5, ended 4, cost_unknown 0. This stage-end session is still live, so the figure is withheld. The four ended boundaries give USD 3.11 / 5 = 0.62 before this session |
| first_pass_share | 1 |
| retries, skipped_units, surface_mismatches, conflicts | 0, 0, 0, 0 |
| escalations | ops: 1 open (EN-MVI04POXB495) |
| plan_churn | 0 attempted |
| cache_rate | 0.977 |
| usage_coverage | runs 1/1, launches 5/5 |

**The comparison set as unit 1 computed them** (#543, AC4), with this stage beside it:

| Program | Accepted | Hours | Accepted per hour | Boundary USD per accepted unit | Coverage | Member-run engine |
|---|---|---|---|---|---|---|
| 2026-10-11-3 | 41 | 53.15 | 0.771 | 2.363 | 33/33/0 | Codex gpt-6.1-sol |
| 2026-10-15-1 | 15 | 22.21 | 0.675 | 0.791 | 8/8/0 | Codex gpt-6.1-sol |
| 2026-10-20-1 | 8 | 6.10 | 1.311 | 1.280 | 6/6/0 | Codex gpt-6.1-sol |
| 2026-10-20-2 | 6 | 2.29 | 2.626 | 0.468 | 2/2/0 | Codex gpt-6.1-sol |
| 2026-10-21-1 | 5 | 2.65 | 1.890 | 0.780 | 3/3/0 | Codex gpt-6.1-sol |
| *2026-10-21-2 (apart)* | 7 | 2.89 | 2.426 | 1.183 | 6/6/0 | Claude Opus 5.5 |
| *2026-10-21-3 / throughput (stage)* | 5 | 3.40 | 1.469 | null (0.62 before this session) | 5/4/0 | Claude Fable 5.1 |

Reading: this stage's 1.47 accepted units per hour sits inside the comparison set's 0.68 to 2.63 range. These
were the largest tasks of the program (Fable, 32 to 46 min cycles), so the rate says nothing yet about a second
lane. Each of units 1 to 4 ended with found work, so the stage paid four mid-stage boundary sessions (USD 3.11).
EN-MVI04PCHPZOI (#548) defers found-only work to the stage end from the next `orbit update`, which removes that
cost.

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-21-3-throughput-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 885a7d7.

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start.

| Transition | PR | A | A baseline | B | B baseline | C | C baseline | D | D baseline | total | total baseline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #543 | 93 | 107 | 41 | 56 | 25 | 25 | 121 | 58 | 280 | 246 |
| 2 to 3 | #545 | 98 | 107 | 37 | 56 | 28 | 25 | 163 | 58 | 326 | 246 |
| 3 to 4 | #546 | 107 | 107 | 40 | 56 | 24 | 25 | 136 | 58 | 307 | 246 |
| 4 to 5 | #548 | 109 | 107 | 38 | 56 | 23 | 25 | 102 | 58 | 272 | 246 |
| 5, last | #550 | 102 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 4 transitions | | 102 | 107 | 39 | 56 | 25 | 25 | 131 | 58 | 296 | 246 |

The handover sub-phases (means of 4) were: end_to_handover 1 (baseline 23), handover_to_usage 15 (11),
usage_to_accepted 16 (9), accepted_to_launch 6 (13), start_to_ack 45 (5), ack_to_backlog 86 (53), backlog_to_unit 1
(0) and end_to_run_ended 29 (57, last row only). Unknown cells are the tool's: rows 1 to 2 and 3 to 4 have no
`agent-usage` before `unit-accepted`, and the last row has no successor.

Reading: phase D is +73 s against the baseline, and start_to_ack +40 s. Every successor in this stage started
behind a `boundary-pending` (units 1 to 4 each ended with found work). Its start gate waited for this program's
`boundary-considered` and read the ruling as a directive. The boundary logged it 69 s, 58 s, 82 s and 42 s after
`boundary-pending`. This is the pending-boundary wait the design accepts (docs/PROGRAM.md section 5.1), not a loop
regression. It disappears for found-only ends once EN-MVI04PCHPZOI's deferral is installed. B is −17 s and A −5 s.
C is unchanged. Each phase is an observation, not a measured effect; the baseline is a Codex run.

## Tasks

- **Closed by accepted units** (`backlog_cli.mjs done <id> --run 2026-10-21-3-throughput-0-1 --unit <n>` run at
  this stage end to fill actuals): EN-MVI04P87CVFC (unit 1), DO-MVI04PGQ559M (2), DO-MVI04PKUHINR (3),
  EN-MVI04PCHPZOI (4).
- **Routed:** EN-MVI04POXB495, ops, `access: the grant widening is the operator's`. AC3 waits for your dated
  words in the task's "Operator approval" section. The route's detail names the follow-up: config and grant to 2, plus
  the program-check fixture.
- **Transferred:** none. **Superseded:** none.
- **Minted from this stage's found lists, intake, none admitted** (mint slots 1 to 5):
  - T-MVI5X8OOE3AN: the ops-load macOS flake at tests/ops-load.test.mjs:472 (unit 1, #544).
  - T-MVI8KFKHNEDC: worktree-claim on a failed Bash call, `PostToolUseFailure` (unit 3, #547).
  - T-MVIAADD8LA9H: handoverReason prefers routed and minted over found (unit 4, #549).
  - T-MVIBO5MM77QI: stageClean counts a conflict health event (unit 5, this PR).
  - T-MVIBO5UDCNG2: base-verdict green with a nonzero exit (unit 5, this PR).
- **Found, not minted, with the ruling:**
  - Unit 1's AGENT.md one-shell claim note is covered by T-MVHZZWBQU840 (stage affected-loop-2, unit 5).
  - The brief pin: unit 2's found item (decision 28), unit 3's (decision 42) and unit 4's (decision 53).
  - Unit 4's PROVIDERS.md line pins are working as designed.

## Decisions, alternatives and rulings

- **Unit 1 boundary:** no freeze. Mint the ops-load flake; the one-shell note is covered by a planned task.
- **Unit 2 boundary (decision 28):** keep the 16000 pin for unit 3 by reusing the brief's existing lane sentences
  plus a docs pointer. If that failed, route as product, never raise the pin. Unit 3 fitted (27 characters of
  slack).
- **Unit 3 boundary (decision 42):** unit 4's plan has no compaction-only rule, so it may raise the pin by the
  least round amount, at most to 16500, after minimal wording. Unit 4 raised it to 16400, entry at 16398. Alternatives rejected:
  routing EN-MVI04PCHPZOI as product (it would stall units 4 and 5) and a docs-only pointer (AC5's check greps the
  brief).
- **Unit 4 boundary (decision 53):** unit 5 adds no brief lines (it added none). Mint the handoverReason order;
  PROVIDERS line pins are by design.
- **This stage end:** mint both of unit 5's found items. stageClean contradicts docs/PROGRAM.md section 3. The
  base-verdict exit has been seen twice, at units 4 and 5, and costs a start each time.

## Risks and questions

- **The brief pin has 2 characters of slack** (16398 of 16400). The next unit that adds brief text needs a boundary
  ruling and probably a raise. Repeated compaction in units 1 to 4 has used up the easy wins. No later stage of
  this program plans brief lines, but a ruling decided case by case each time is a cost. A planned task that sets
  the budget's policy (or moves stable reference text out of the brief) is a candidate for the next planning
  session, not minted here.
- **The base-verdict false stop** (T-MVIBO5UDCNG2) can pause any unit's start in the remaining 19 units. The agent
  brief's recipe recovers on a re-run, as units 4 and 5 did.
- **The macOS ops-load flake** (T-MVI5X8OOE3AN) is outside standing decision 1's named signatures. A unit meeting
  it again follows the agent brief's red path, as #543 did.
- Question for you: EN-MVI04POXB495 AC3 needs your dated words to widen `limits.lanes` to 2. It is routed, and
  nothing in this program waits on it.

## Dependencies, surfaces, reasons

- All five units stayed inside the lane's predicted surfaces. The backlog is shared. No sibling lane exists, so
  there was nothing to freeze or notify.
- The changed interfaces later stages read: `metrics.*.accepted_units_per_hour`, `boundary_usd_per_accepted_unit`,
  `boundary_coverage` and `window` (#543); `discovery-deferred` and the blocks-claim freeze (#548); `laneLimit`'s
  conflict signal, `headroom.sessions` and `headroom-sessions` (#550). All are chain runtime. This program's
  supervisors and boundaries run the installed copy, so none acts on program 2026-10-21-3. The first program
  initialised after the next `orbit update` runs them.
- No dependency of a later stage was on this stage's tasks.

## Next

`program next` decides the next stage, `routing` (4 units, Fable, share USD 66.67). Its plan is
batches/p11-routing/PLAN.md and is unchanged. No exception plan.
