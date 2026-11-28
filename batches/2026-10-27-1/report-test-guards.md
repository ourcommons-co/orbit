# Stage report: test-guards (program 2026-10-27-1), drained

Stage `test-guards`, two lanes, engine Claude `claude-opus-5-5[1m]`:

- lane 0, run `2026-10-27-1-test-guards-0-1`, plan `batches/p14-test-guards/PLAN.md` (the R1 to R5 guards);
- lane 1, run `2026-10-27-1-test-guards-1-1`, plan `batches/p14-research-audit/PLAN.md` (the design-map test-validity
  audit, then the Jev reranker arm).

The stage did not end: the operator stopped the program at 06:12:46Z ("stop program 2026-10-27-1 now with a clean
drain, and settle it", re-prioritising, with the two Jev tasks moving to an outside dispatch on the other machine).
Written after the drain by the planning session, from its own worktree. The program log was terminal by then and
takes no `stage-end` (`program log` returns null for anything but `intervention` once `terminal` is set), so this
report is committed beside the generated ones rather than imported as `report-test-guards.md` in the state dir, and
REPORT.md's index links it.

**Outcome against the stage's `outcome:`** Not met, by the operator's stop. Lane 0 landed one guard of five (R5); lane
1 landed the test-validity audit and did not start the Jev reranker. Each lane's surface check is below, and the pair
merged clean.

## Units and pull requests

2 completed and accepted, 0 skipped, 0 superseded, 5 unfinished (1 stopped mid-unit, 4 never started).

| Lane | Unit | Task | PR | Merge commit | `ci-ok` (final head) | CI attempts (unit-end / accepted) | Cycle (s) |
|---|---|---|---|---|---|---|---|
| 0 | 1 | T-MVNF9MAJRL1D (R5) | #836 | 34ef24e2 | success | 2 / 3 | 2267 |
| 0 | 2 | T-MVNF9M2SDENI (R3) | none | none | none | none | stopped |
| 0 | 3 to 5 | T-MVNF9LN4DL0Q (R1), T-MVNF9MICCBND (R2), T-MVNF9LUWJEBU (R4) | none | none | none | none | not started |
| 1 | 1 | RS-MVNGQRVXFXTJ | #837 | 0084f4fb | success | 1 / 1 | 2784 |
| 1 | 2 | T-MVQBNLWO24T9 (Jev reranker) | none | none | none | none | not started |

Verified after the drain with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup`: both MERGED, each rollup
with one `ci-ok` conclusion, SUCCESS. #836: head 3ef79168, merged 06:07:49Z by its agent; `unit-accepted` was logged
in code at 06:09:16Z (`ci: success`, `ci_attempts: 3`).

**#837** (lane 1, unit 1). The agent obeyed the STOP before merging: `ci-ok` run 40641024131 had passed on head
09f4d3da at 06:13:15Z, and the agent logged `stop` at 06:14:58Z ("complete and green but unmerged ... To finish:
merge PR #837, then log unit-end"). Under the operator's instruction that an open pull request with green required
checks may land under the standing grant, this session:

- confirmed `gh pr checks 837 --required` (ci-ok pass) and the PR body's final-ci marker for that run and head;
- merged it with `gh pr merge 837 --merge` at 06:17:05Z (0084f4fb; GitHub deleted the branch);
- logged its `unit-end` with `orbit chain run log 2026-10-27-1-test-guards-1-1 unit-end --session abc5bed4-...`, from
  the agent's `stop` text and the PR body (closed RS-MVNGQRVXFXTJ; minted RS-MVROX0IJ1PPB, RS-MVROX0P4GQBJ,
  DO-MVROX0LWXJYT as its AC5 deliverables; three found lines; `ci_attempts: 1`). The event's `lesson` field says
  the program session recorded it;
- then logged `unit-accepted` (`ci: success`, `ci_attempts: 1`).

Acceptance in code needs a `unit-end` (chain/program-model.mjs `laneState`), so `unit-accepted` alone would have
left the unit open while its task closed on main.

**Lane 0, unit 2** (T-MVNF9M2SDENI, R3). Started at 06:10:12Z, before the STOP. The agent finished the work and
stopped at 06:33:15Z before opening a pull request: "complete and pushed to fix/p14-test-guards-unit-2 at f3c064ce
(test commit 2853c97c), local checks green, no PR opened, task closed only on that branch; worktree
.claude/worktrees/p14-test-guards-unit-2 kept with a PR body draft in .orbit/scratch/pr-body-draft.md". No pull
request was opened and nothing was landed for it. The branch is on origin at f3c064ce. The task is TODO on main.

## Tasks

- **Closed (2):** T-MVNF9MAJRL1D, RS-MVNGQRVXFXTJ. Their actuals were filled at this boundary
  (`ops/backlog_cli.mjs done <id> --run <run> --unit 1`), landed with this report. RS-MVNGQRVXFXTJ's actuals carry
  no `cost_usd` (see Cost).
- **Released to the backlog, ready (14):** every unfinished unit's task. `ops/backlog_cli.mjs ready <id>` reads
  "ready to dispatch" for each after the drain:
  - test-guards: T-MVNF9M2SDENI, T-MVNF9LN4DL0Q, T-MVNF9MICCBND, T-MVNF9LUWJEBU, T-MVQBNLWO24T9;
  - features: NF-MV5XYNR84HIN, NF-MVOJ06M8FWHS, EN-MVOJ0ANQA7FO, EN-MVOJ0ATHSDVY, BF-MVPRL0IMCCQM, T-MVOB2KHYX0DE,
    T-MVP7HQFGBQ6A;
  - research: RS-MVQIICEVFRR7, T-MVQBNM05YQEK.

  None was routed, skipped or closed.
- **Routed, transferred, superseded:** none.
- **Minted by a unit (3), RS-MVNGQRVXFXTJ's AC5 deliverables, no mint slot taken:**
  - RS-MVROX0IJ1PPB: the registered re-test's headroom pilot and paired questions;
  - RS-MVROX0P4GQBJ: re-decide the combined retrieval candidate on a fresh frozen set;
  - DO-MVROX0LWXJYT: correct the docs that misread the 2026-10-15 critic eval.

  The unit's PR body records the decision. These are intake: none is admitted.
- **Found and held (5, logged as `found-held` at 06:27:58Z, before the program went terminal):**
  - Lane 0, unit 1 (2): raw `ps` probes in tests without `LC_ALL=C`, and R5's existsSync-then-parse half, which has
    no static rule yet.
  - Lane 1, unit 1 (3): two misstated figures in docs/research (project-knowledge-value.md, design-map-pilot.md),
    and design-map-build-batch4.md's uncommitted spot check.

  The full texts are in REPORT.md's Intake.

## Cost and time against the appetite share

| | Booked by `program status` (USD) | Measured from transcripts (USD) |
|---|---|---|
| Lane 0 agent, unit 1 (410545b9) | 7.63 | 7.63 |
| Lane 0 agent, unit 2 (109b6311), stopped | 50.00 (allowance, `cost_unknown`) | 5.83 |
| Lane 1 agent, unit 1 (abc5bed4), stopped before merge | 50.00 (allowance, `cost_unknown`) | 13.53 |
| Supervisors (lane 0, lane 1) | 0.59 + 0.46 | 0.59 + 0.46 |
| Boundary leases in this stage | 0.00 (none launched: lease 4 started this stage and is counted with ops-fixes) | 0.00 |
| **Stage total** | **108.68** | **28.03** |
| Appetite share (1200 × 7 / 37) | 227.03 | 227.03 |
| Variance | −118.35 (−52.1%) | −199.00 (−87.7%) |

The two stopped agents ended with `stop`, not `unit-end`, so the budget reads each as an uncovered launch at
`budget_usd_per_agent` (50). The measured figures come from `orbit chain usage --transcript` on each session's
transcript. The `unit-end` this session logged for abc5bed4 did not attach usage, because the measurement looks for
the transcript under the calling checkout's project folder. The appetite for the two accepted units alone is 64.86.

Time: `stage-start` 05:29:01Z (both runs started 20 s apart). STOP at 06:12:46Z. Lane 1's `run-ended` came at
06:15:28Z and lane 0's at 06:33:43Z, together with `program-stop` (`operator`). That is 1.08 hours for 2 accepted units.

## Section 11 metrics

From `orbit chain program status 2026-10-27-1 --json` after the drain:

| | This stage | Program |
|---|---|---|
| accepted_units | 2 | 23 |
| **accepted_units_per_hour** | **1.83** (1.09 h window) | 1.24 (18.53 h window) |
| cost_per_accepted_unit (booked) | 54.34 | 11.31 |
| **boundary_usd_per_accepted_unit** | 0 (no lease in this stage) | 0.75 |
| **Coverage** | boundaries launched 0; usage 1 of 3 launches, 1 of 2 runs | boundaries launched 4, ended 4, cost unknown 0; usage 15 of 17 launches, 4 of 5 runs |
| first_pass_share | 1.0 | 0.913 |
| cache_rate | 0.988 | 0.991 |
| interventions, plan churn | 0, 1 re-plan landed | 2 recorded (the re-plan; the stop); 1 re-plan attempted and landed |

retries 0, skipped_units 0, surface_mismatches 0, conflicts 0, escalations none, messages 0, for both.

## Turnaround

Command: `node chain/turnaround.mjs <run> --baseline tests/fixtures/turnaround-baseline-2026-10-20-2.json`, from this
worktree.

| Run | Transition | PR | A | A base | B | B base | C | C base | D | D base | total | total base |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| test-guards-0-1 | 1 to 2 | #836 | 84 | 107 | 53 | 56 | 12 | 25 | 39 | 58 | 188 | 246 |
| test-guards-1-1 | 1, last | #837 | 256 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start.

Lane 0's handover sub-phases (baseline in brackets): end_to_handover 15 (23), handover_to_usage 11 (11),
usage_to_accepted 22 (9), accepted_to_launch 5 (13), start_to_ack 58 (5), backlog_to_unit 0 (0). Lane 1's A of 256 s
is the STOP: its `unit-end` was logged after this session merged #837, not by the agent.

Reading: every phase of lane 0's one handover is under the baseline. Its D of 39 s shows that the 12 to 13 minute
base-verdict wait reported for ops-fixes did not recur on this transition. The cause was not examined. start_to_ack
stays high (58 s against 5), as in every stage of this program.

## Surfaces and the pair

- Lane 0: `surface-check` logged at 06:09:16Z for #836, `outside: []`. Its files are tests/**, tests/helpers/probe.mjs,
  docs/research/test-reliability.md, batches/p14-test-guards/CURSOR.md and backlog/**.
- Lane 1: #837's files are docs/README.md, docs/research/design-map-test-validity.md and its folder,
  batches/p14-research-audit/CURSOR.md and backlog/**. All are inside the lane's surfaces or the shared `backlog/**`,
  so `outside` is empty. The check was made after the drain, and the terminal log refused the `surface-check` event
  (`program log` returned null), so it is recorded here only.
- **Pair merged clean:** #836 at 06:07:49Z, #837 at 06:17:05Z, with disjoint files, no conflict, no freeze and no
  sibling decision.

## Decisions

- Agent decision (2026-10-28, yolo): merge #837 under the standing grant, record its `unit-end` under the agent's own
  session from its `stop` text and PR body, then log `unit-accepted`. Why: the unit was complete with `ci-ok` green on
  its final head, the operator's stop allows landing such a pull request, and acceptance in code needs a `unit-end`.
  Alternatives: leave #837 open and list it (rejected: finished, green work would wait on a later manual merge for
  no reason the operator gave); log `unit-accepted` alone (rejected: the unit would read open in status while its
  task is closed on main).
- Agent decision (2026-10-28, yolo): leave lane 0 unit 2's pushed branch without a pull request. Why: the operator
  said to start nothing new and never force-land unfinished work, and opening the PR would start its CI and a
  merge path. Alternatives: open the PR from the agent's draft (rejected: new work after the stop); delete the branch
  (rejected: the next dispatch of T-MVNF9M2SDENI can start from f3c064ce).
- Agent decision (2026-10-28, yolo): hold the five deferred discoveries as `found-held` instead of minting them at
  this boundary. Why: the operator is re-prioritising and asked for a clean drain, and a held discovery reaches
  /unblock through REPORT.md's Intake. Alternatives: mint all five (rejected: new backlog work nobody planned, during
  a stop); drop them (rejected: lost from Intake).
- Agent decision (2026-10-28, yolo): commit this report beside the generated ones and link it from REPORT.md's
  index. Why: the terminal log refuses `stage-end`, so `program report` cannot import it, and the operator asked for
  a report for each started stage. Alternatives: log `stage-end` while lane 0's unit 2 was still live (rejected:
  it would close the stage's accounting with a unit running); leave the stage unreported (rejected: the operator
  asked for it).

## Found work (not minted: `program mint-slot` refused, "program is stopping or terminal")

1. **A STOP-obeying agent is booked at the full allowance.** An agent that obeys a program STOP mid-unit ends with
   `stop` and no `unit-end`, so `programBudget` books its launch at `budget_usd_per_agent` with `cost_unknown`. Here
   that was 100 USD booked for two sessions whose transcripts measure 19.36. The `stop` event carries a `usage`
   object that the budget does not read.
2. **A terminal program log drops events without saying so.** After `terminal`, `program log` returns null for every
   event but `intervention`, with no error, exit 0. A drained stage therefore cannot record its `stage-end` or
   report, and a post-drain `surface-check` is lost unless the caller checks for null.
3. **A reconciling `unit-end` cannot measure the agent's transcript.** `run log unit-end --session <id>` (and
   `orbit chain usage --session`) look for the transcript under the calling checkout's project folder. An agent's
   transcript lives under its worktree's folder, so a `unit-end` recorded by another session attaches no usage.

## Risks and questions

- **Booked spend overstates the program by 80.64 USD** (found work 1). The operator's figure is the measured one
  below.
- **Kept worktrees:** .claude/worktrees/p14-research-audit-unit-1 (merged; safe to remove) and
  .claude/worktrees/p14-test-guards-unit-2 (the unfinished R3 work, branch on origin). Neither was removed: the
  stop does not remove worktrees.
- **Jev tasks:** T-MVQBNM05YQEK depends on T-MVQBNLWO24T9, so the outside dispatch on the other machine takes the
  reranker first. Both need `OPENROUTER_API_KEY` in that machine's environment.
- **Update lag:** the chain-engine and Ops fixes of the first three stages act after `orbit update` on each machine.

## Dependencies and surfaces

Nothing of this stage blocks a released task. T-MVNF9M2SDENI's branch (f3c064ce) changes:

- the guard and its new helper (tests/helpers/owned-processes.mjs, tests/owned-processes.test.mjs,
  tests/static-safety.test.mjs);
- ten other test files;
- docs/research/test-reliability.md, its cursor and its task file.

Three of those test files are in the features lane 0 surfaces: tests/program-dry-launch.test.mjs,
tests/ops-ui.test.mjs and tests/ops-backlog.test.mjs. A later plan that admits both should put them in one lane or
merge R3 first.

## Next

The program is terminal (`program-stop`, `operator`, 06:33:43Z). Nothing restarts it. The 14 released tasks are
ready for dispatch or a new plan, and the two Jev tasks go to the other machine as an outside dispatch.

## Program spend

| | USD |
|---|---|
| Booked, `program status` (2 launches at the 50 allowance, `cost_unknown`) | 260.05 |
| Measured (those two launches at their transcripts' 19.36) | 179.41 |
| Budget | 1200.00 |
| Booked against budget / measured against budget | 21.7% / 15.0% |

Neither figure includes the planning session or this stop session, which run outside the program's ledger.
