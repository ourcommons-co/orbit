# Stage report: dispatch-path (program 2026-11-04-1)

Stage `dispatch-path`, lane 0, run `2026-11-04-1-dispatch-path-0-1`, plan `batches/p15-dispatch-path/PLAN.md`, engine
Claude `claude-opus-5-5[1m]`. Written by the stage-end boundary session (lease 2) from its worktree at 07e2b83e.

**Outcome against the stage's `outcome:`** Three fixes landed one at a time, and a refused dispatch now says why. **That a
fresh live scan stops failing on back-to-back requests is not shown:** the repeated-request measurement was not run, so
there is no comparison with T-MW1F5Q4L989S's baseline of 9 failures in 15. T-MW1AQK9G3J2E stays routed to the operator
for it. Evidence short of it says the risk remains: a verifying reconcile alone took a median 3135 ms on 47 worktrees and
once passed its 5 s deadline (T-MW22UH220H30). The shell and observer changes also act only after the next `orbit update`
and, for the observer, its restart.

## Units and pull requests

3 completed and accepted, 0 skipped, 0 superseded, 0 unfinished. The run ended `plan-complete` (units 1 to 3).

| Unit | Task | Outcome | PR | Merge commit | `ci-ok` run (final head) | CI attempts (unit-end / accepted) | Cycle (s) | Agent USD |
|---|---|---|---|---|---|---|---|---|
| 1 | T-MW1F5Q4L989S | closed | #1093 | fc9df235 | 41820072256, a2333425, success | 1 / 2 | 1930 | 3.21 |
| 2 | T-MW1AQK9G3J2E | routed, ops | #1094 | 12e8859f | 41824199544, a8b9a041, success | 1 / 2 | 1723 | 2.65 |
| 3 | T-MW1AQK47VS1Z | closed | #1097 | 07e2b83e | 41831728844, 91e25780, success | 1 / 2 | 3122 | 3.19 |

Verified at this boundary with `gh pr view <pr> --json state,mergeCommit,mergedAt,statusCheckRollup` and each body's
final-CI record: all three MERGED, with `ci-ok` SUCCESS. Each accepted count is one above its unit-end count; the
counting difference is T-MW1G3UHXXI25's, open and outside this program, and this report does not read it as retries.

Surfaces: one `surface-check` per unit, each `outside: []`. No freezes, holds, re-plans, health episodes or questions.
One lane, so no pair-merge rehearsal applied. `clean: true`: `plan-complete`, throttled 0, no admission held, no conflict
health event, no file outside the surfaces.

## Tasks

- **Closed (2):** T-MW1F5Q4L989S and T-MW1AQK47VS1Z. Both were already DONE with actuals from their units, so no `done`
  was needed here.
- **Routed (1):** T-MW1AQK9G3J2E, ops, `access`. Its code and AC1 landed; the measurement is open. AC2 (suite-green) is
  unmarked locally, with green `ci-ok` as its evidence. The unit named a worktree isolation check; its transcript confirms
  the refusal, whose text is in none of Orbit's hooks or code, so it appears to come from the Claude Code harness.
- **Transferred, superseded:** none.
- **Minted at boundaries from the found lists (3 tasks, 6 slots):**

| Slots | Task | Title | Kind, points | From | PR |
|---|---|---|---|---|---|
| 1, 3, 4 | T-MW22UH220H30 | Keep a fresh backlog reconcile inside its deadline and off the observer's event loop on a repository with many worktrees | bugfix, 5 | units 1, 2 | #1095 |
| 2 | T-MW22UHHKUJFM | Stop plans asking a worktree-isolated unit for a by-hand run under a temporary HOME | docs, 1 | unit 2 | #1095 |
| 5, 6 | BF-MW24RPSAM9D2 | Name the cause when the double-dispatch guard cannot run or the Ops menu's backlog pane has no snapshot | bugfix, 2 | unit 3 | this report's PR |

  Slot 4 is unit 1's wording of slot 1's discovery, taken so unit 1's text is reconciled too. I checked unit 3's two
  claims against ops/backlog.zsh at 07e2b83e: both discard stderr. `lint --run-checks` passes on each task.
- **Minted outside the run (1):** BF-MW22ND8Y5YV2 "Find a session's transcript by id wherever it lives" (#1096, origin
  operator).
- **Found and held:** none. Agent and operator mints are intake: none is admitted to this program.

## Cost and time against the appetite share

| | USD |
|---|---|
| Unit agents (3 launches) | 9.05 |
| Supervisor | 1.01 |
| Run total (`run-ended.cost_usd`) | 10.06 |
| Boundary lease 1 | 1.80 |
| Boundary lease 2 (this session; its 10.00 allowance until it settles) | up to 10.00 |
| **Stage total** | **up to 21.86** |
| Appetite share (150 × 3 / 6) | 75.00 |
| Variance | at least −53.14 (−70.9%) |

Lease 2 also starts the next stage. Time: `stage-start` 11:04:26Z to `run-ended` 13:04:51Z, 2.01 hours for 3 units. The
forecast at this boundary is 3.83 USD per accepted unit (interval 2.90 to 2.90, 3 samples, overhead 0.94), 11.50 USD for
the 3 open units: no breach. The drain's 8-point unit will probably run above that, as the program body says. Program
spend so far: 11.86 USD settled of 150, before lease 2.

## Section 11 metrics

From `orbit chain program status 2026-11-04-1 --json` at this boundary. This is the first stage, so stage and program
figures match except where noted.

| | This stage |
|---|---|
| accepted_units | 3 |
| **accepted_units_per_hour** | **1.49** (2.01 h window) |
| cost_per_accepted_unit | 3.35 |
| **boundary_usd_per_accepted_unit** | null until lease 2 ends; by hand, lease 1's 1.80 plus lease 2's settled cost, over 3 |
| **Coverage** | boundaries launched 2, ended 1, cost unknown 0; usage 3 of 3 launches in 1 of 1 runs |
| first_pass_share | 1 |
| cache_rate | 0.968 |
| interventions, plan churn | 0, 0 |

retries 0, skipped_units 0, surface_mismatches 0, conflicts 0, messages 0, escalations ops 1 (open).

## Turnaround

Command: `node chain/turnaround.mjs 2026-11-04-1-dispatch-path-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 07e2b83e.

| Transition | PR | A | A base | B | B base | C | C base | D | D base | total | total base |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 to 2 | #1093 | 77 | 107 | 37 | 56 | 9 | 25 | 31 | 58 | 154 | 246 |
| 2 to 3 | #1094 | 69 | 107 | 137 | 56 | 9 | 25 | 122 | 58 | 337 | 246 |
| 3, last | #1097 | 79 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 2 | | 73 | 107 | 87 | 56 | 9 | 25 | 77 | 58 | 246 | 246 |

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start. Sub-phase means
(baseline): end_to_handover 1 (23), handover_to_usage 13 (11), usage_to_accepted 116 (9), accepted_to_launch 6 (13),
start_to_ack 58 (5), ack_to_backlog 64 (53), backlog_to_unit 0 (0), end_to_run_ended 34 (57, last row only). Means exclude
unknowns, and handover_to_usage and usage_to_accepted have one sample each.

Reading, as observation rather than measured effect: the mean total equals the baseline. 1 to 2, a found-only handover,
is 92 s under it. 2 to 3, a routed handover, is 91 s over, within which usage_to_accepted is 116 s and D 122 s. The
timestamps suggest the second part is the boundary session: launched 12:09:57Z, it logged `boundary-considered` at
12:11:53Z, and the successor refreshed its backlog at 12:12:15Z. start_to_ack (58 s against 5) is high again, as in
program 2026-10-27-1's stages.

## Decisions

- Agent decision (2026-11-05, yolo): mark the stage clean and start `ci-capacity` while T-MW1AQK9G3J2E stays routed. Why: `clean` is defined by run, admission, health and surface events, all of which hold, and the next stages neither depend on the task nor need its measurement. Alternatives: hold the program for the measurement (rejected: only the operator can run it, the open tasks are independent, and the route already surfaces it); re-plan the measurement into a later stage (rejected: `next` does not call for a re-plan, and a unit would meet the same refusal).
- Agent decision (2026-11-05, yolo): one task for the two stderr discoveries (slots 5 and 6). Why: the same pattern in the same file, so one fix and one test neighbourhood. Alternatives: two tasks (rejected: two pull requests for a 2-point fix in adjacent functions); hold them for a brainstorm (rejected: both are concrete defects, and slots remain).
- Agent decision (2026-11-04, yolo): one task for the event-loop stall and the reconcile deadline, and mint at lease 1 rather than at stage-end; recorded in #1095 with its alternatives.

## Risks and questions

- **The program's outcome rests on an unmeasured claim.** Its outcome says the drain sits on a dispatch path whose live
  scan answers under repeated launches. Until the operator runs T-MW1AQK9G3J2E's recipe, that is untested, and
  T-MW22UH220H30 suggests growth in worktrees can bring the refusals back. Recommended before any real `orbit drain` trial.
- A timing regression test for T-MW22UH220H30 could be flaky on shared CI; its body asks for a wide margin.
- `lib/backlog-index.mjs` is unchanged, and the observer outlives `orbit update`, so a machine runs the old reply until
  the observer restarts.
- The installed copy was 7 commits behind `origin/main` when this session resumed, so #1093, #1094 and #1097 may not yet be
  live on this machine. `orbit update` is the operator's.

## Dependencies and surfaces

No task in this program depends on another stage's unit. The next stages' surfaces overlap this one's in `ops/**`,
`lib/**`, `docs/**` and `tests/**`, as planned: one lane, one stage at a time. Files touched: `lib/backlog-state.mjs`,
`ops/backlog_observer.mjs`, `ops/backlog_state.mjs`, `ops/backlog.zsh`, `ops/backlog_view.mjs`, `docs/OPS-MENU.md`,
`tests/backlog-state.test.mjs`, `tests/ops-backlog.test.mjs`, `CHANGELOG.md`, the batch cursor and task files.

## Next

`next` decides the following stage after this `stage-end`; the plan is `ci-capacity` (BF-MVWZRR37RAYF, which passes `ready`),
then `drain`. No exception plan is needed.
