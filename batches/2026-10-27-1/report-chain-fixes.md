# Stage report: chain-fixes (program 2026-10-27-1)

Stage `chain-fixes`, lane 0, run `2026-10-27-1-chain-fixes-0-1`, plan `batches/p13-chain-fixes/PLAN.md`, engine
Claude `claude-opus-5-5[1m]`. Written by the stage-end boundary session (lease 2) from its worktree at e1408bed.

**Outcome against the stage's `outcome:`** All eight chain-engine bug fixes landed one at a time on Opus 5.5 and each
closed its task; none was routed. The fixes run from the installed copy only after the next `orbit update` (it is 35
commits behind `origin/main` at this boundary).

## Units and pull requests

8 completed and accepted, 0 skipped, 0 superseded, 0 unfinished. The run ended `plan-complete` (units 1 to 8).

| Unit | Task | PR | Merge commit | `ci-ok` (final head) | CI attempts (unit-end / accepted) | Agent cost (USD) | Cycle (s) |
|---|---|---|---|---|---|---|---|
| 1 | T-MVKKONFKTT2K | #809 | 4089302a | success | 4 / 5 | 6.81 | 3441 |
| 2 | T-MVKWCNE3KLOQ | #810 | 7239eb37 | success | 1 / 2 | 5.15 | 2339 |
| 3 | T-MVMHTTQI4RG8 | #811 | ab56197f | success (see below) | 6 / 7 | 13.81 | 3552 |
| 4 | T-MVMHTTHM2JNQ | #812 | 14293ef1 | success | 2 / 3 | 7.98 | 2935 |
| 5 | T-MVNDEFOWDIRF | #813 | 06a19691 | success | n/a / 5 | (shared session with unit 6) | 2681 |
| 6 | BF-MVNDHDIGBEV5 | #814 | 3a813a50 | success | 3 / 3 | (shared session with unit 5) | 2159 |
| 7 | T-MVQBS29NWSAF | #815 | fe6ad003 | success | 2 / 3 | 5.78 | n/a |
| 8 | BF-MVLHWQVF83I6 | #816 | e1408bed | success | 1 / 2 | 5.84 | n/a |

Verified at this boundary with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup`: all eight MERGED with
the merge commits above. #811's rollup carries two `ci-ok` conclusions, FAILURE then SUCCESS: unit 3 closed and
reopened the pull request to republish its corrected design-map record (a re-run replays the old body), so the
runtime's `unit-accepted` recorded `ci: unknown`. The merge itself needed the required `ci-ok` on the final head,
which is the SUCCESS one. Units 5 and 6 ran in one agent session (13.24 USD for both).

Surface checks: one `surface-check` per unit, every one with `outside: []`. No freezes, decisions to lanes, holds,
health episodes or re-plans in this stage.

## Tasks

- **Closed (8):** T-MVKKONFKTT2K, T-MVKWCNE3KLOQ, T-MVMHTTQI4RG8, T-MVMHTTHM2JNQ, T-MVNDEFOWDIRF, BF-MVNDHDIGBEV5,
  T-MVQBS29NWSAF, BF-MVLHWQVF83I6. Their actuals were filled from the logs at this boundary
  (`ops/backlog_cli.mjs done <id> --run 2026-10-27-1-chain-fixes-0-1 --unit <n>`), landed with this report.
- **Routed, transferred, superseded:** none.
- **Minted by a unit (1):** T-MVQXB6W2QU0J "Keep yolo on when the config holds a top-level key the installed Orbit
  does not know" (unit 6, slot 1, landed in #814; `minted` logged at lease 1).
- **Minted at this boundary from the deferred found lists (7, slots 2 to 8):**

| Slot | Task | Title | Kind, points | From |
|---|---|---|---|---|
| 2 | BF-MVR13ELFL3MI | Select tests/program-pm-practice.test.mjs when chain/run.mjs or chain/start.mjs changes | bugfix, 1 | unit 1 |
| 3 | BF-MVR13EOVH409 | Fail an acceptance check whose node --test file does not exist | bugfix, 2 | unit 2 |
| 4 | DO-MVR13ES5NCCV | Say that a re-run of the test workflow keeps the pull request's original event payload | docs, 1 | unit 3 |
| 5 | DO-MVR13EVHXGX7 | Give the unit brief's design-map render step a form a worktree-isolated session runs | docs, 1 | unit 4 |
| 6 | BF-MVR13EYWQXTI | Report a runs-dir read failure in the agents view's chain scan instead of listing no runs | bugfix, 1 | unit 7 |
| 7 | BF-MVR13F2C3DO7 | Strip CHAIN_* from tests/backlog-refresh.test.mjs fixture environments | bugfix, 1 | unit 7 |
| 8 | BF-MVR13F69G18V | Stop the aristotle task-title test depending on a Node fake CLI starting within two seconds | bugfix, 1 | unit 8 |

- **Found and held (3, `found-held`):** unit 6's plan-time config-key rule (lease 1); unit 3's AGENT.md
  `unit-dropped` fallback removal; unit 8's `shellcheck -s` refusal. Reasons under Decisions.

Agent mints are intake: none is admitted to this program (the brief: "other agent mints stay intake").

## Cost and time against the appetite share

| | USD |
|---|---|
| Unit agents (7 launches, 8 units) | 60.28 |
| Supervisor | 2.22 |
| Run total (`run-ended.cost_usd`) | 62.50 |
| Boundary lease 1 | 1.13 |
| Boundary lease 2 (this session; its 10.00 allowance until it settles) | up to 10.00 |
| **Stage total** | **up to 73.64** |
| Appetite share (1200 × 8 / 37) | 259.46 |
| Variance | at least −185.82 (−71.6%) |

Time: `stage-start` 12:02:15Z to `run-ended` 18:34:33Z, 6.54 hours for 8 units. The forecast at this boundary is
6.87 USD per accepted unit (interval 5.78 to 7.98, 8 samples, overhead 0.42), 199.10 USD for the 29 open units: no
breach.

## Section 11 metrics

From `orbit chain program status 2026-10-27-1 --json` at this boundary (the program so far is this stage):

- accepted_units 8; **accepted_units_per_hour 1.19** (window 12:02:06Z to 18:45:04Z, 6.72 h).
- cost_per_accepted_unit 9.20 (the status figure counts boundary lease 2's full allowance).
- **boundary_usd_per_accepted_unit: null in status** until lease 2 ends. Computed by hand: (1.13 + lease 2's settled
  cost) / 8, at most 1.39.
- **Coverage:** boundaries launched 2, ended 1, cost unknown 0; usage covered 7 of 7 launches in 1 of 1 runs; cache
  rate 0.991.
- first_pass_share 0.875; retries 0; skipped_units 0; surface_mismatches 0; conflicts 0; escalations none; plan
  churn 0 attempted; messages 0 questions.

## Turnaround

Command: `node chain/turnaround.mjs 2026-10-27-1-chain-fixes-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at e1408bed.

| Transition | PR | A | A base | B | B base | C | C base | D | D base | total | total base |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 to 2 | #809 | 98 | 107 | 47 | 56 | 18 | 25 | 34 | 58 | 197 | 246 |
| 2 to 3 | #810 | 80 | 107 | 38 | 56 | 16 | 25 | 30 | 58 | 164 | 246 |
| 3 to 4 | #811 | 113 | 107 | 40 | 56 | 16 | 25 | 919 | 58 | 1088 | 246 |
| 4 to 5 | #812 | 102 | 107 | 45 | 56 | 15 | 25 | 34 | 58 | 196 | 246 |
| 5 to 6 | #813 | 54 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | 118 | 246 |
| 6 to 7 | #814 | 49 | 107 | 30 | 56 | 31 | 25 | 148 | 58 | 258 | 246 |
| 7 to 8 | #815 | 99 | 107 | 78 | 56 | 18 | 25 | 39 | 58 | 234 | 246 |
| 8, last | #816 | 115 | 107 | unknown | 56 | unknown | 25 | unknown | 58 | unknown | 246 |
| Mean of 7 | | 85 | 107 | 46 | 56 | 19 | 25 | 201 | 58 | 322 | 246 |

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start.
Sub-phase means (of 7): end_to_handover 11 (baseline 23), handover_to_usage 16 (11), usage_to_accepted 14 (9),
accepted_to_launch 6 (13), start_to_ack 48 (5), ack_to_backlog 490 (53), backlog_to_unit 0 (0), end_to_run_ended
54 (57, last row only).

Reading: A, B and C are at or under the baseline on the mean. The mean total (322 s against 246 s) comes from one
transition: 3 to 4's D, 919 s. Unit 4's run log has `handover-complete` at 14:44:12Z and `backlog-refreshed` at
14:58:40Z, nothing between them, so the 14.5 minutes passed inside the backlog refresh. The log does not say why.
It began two minutes after #811 merged, so a wait on main's state after that merge is a candidate, not established.
Without it, the mean D is 48 s. 6 to 7's D (148 s) includes the gate's wait for lease 1's `boundary-considered` on
unit 6 (17:13:31Z). start_to_ack sits at 36 to 52 s against a 5 s baseline in every row: a steady cost of the
current brief, worth comparing in the next stage. Units 5 and 6 shared one session, so 5 to 6 has no launch marks.

## Decisions

- Agent decision (2026-10-28, yolo): mint seven of the stage's nine deferred discoveries as tasks, one per
  discovery, each from its kind template with fail-first checks. Why: each names a concrete defect with file:line
  evidence and none duplicates a planned or open task (searched in backlog/ and the plans). Alternatives: hold them
  all for `/unblock` (rejected: they are ready agent work, not operator questions); fold the sibling bugs into one
  task (rejected: they touch different files, and one task per unit keeps them independently plannable).
- Agent decision (2026-10-28, yolo): hold unit 3's AGENT.md `unit-dropped` fallback removal (`found-held`), do not
  mint it. Why: its premise is that every machine's installed copy already has T-MVMHTTQI4RG8's engine, a fact only
  the operator holds (this machine's installed copy is 35 commits behind). Alternatives: mint it now (rejected: an
  agent could not verify the precondition and would remove a fallback still in use); drop it (rejected: the cleanup
  is real once the operator has updated).
- Agent decision (2026-10-28, yolo): hold unit 8's `shellcheck -s sh` refusal (`found-held`), do not mint it. Why:
  no Orbit doc names the refused form (AGENTS.md says `shellcheck -S warning <file>`, which passes), and no Orbit
  hook matches the refusal. Alternatives: fold it into DO-MVR13EVHXGX7 (rejected: AGENTS.md's one brief section per
  pull request, and the brief does not name the form); mint a docs task (rejected: nothing in the repository is wrong).
- Agent decision (2026-10-28, yolo): unit 6's plan-time config-key rule held with `found-held` (lease 1), below the
  mint cap. Why: the unit's own recorded decision left it to the operator for `/unblock`, and the merged fix removed
  most of its value. Alternatives: mint it (rejected: a mint slot, a pull request and another boundary session for a
  rule whose premise weakened); leave it unrecorded (rejected: it was not deferred, so it would leave the report).
- Agent decision (2026-10-28, yolo): BF-MVR13F2C3DO7's regression criterion tests the CHAIN_* leak itself, not the
  reported `--pick` failure. Why: at e1408bed the file passes 41 of 41 with a foreign CHAIN_RUN_ID set (verified at
  this boundary), so the symptom no longer reproduces after T-MVQBS29NWSAF, while the leak remains. Alternatives:
  drop the mint (rejected: the leak is latent and the next CHAIN_*-reading change trips it); keep the symptom check
  (rejected: it already passes, so it proves nothing).
- Agent decision (2026-10-28, yolo): DO-MVR13EVHXGX7 is kind docs. Why: the refusing check is not in Orbit's plugin
  (no hook in plugin/hooks/hooks.json matches it), so it is probably Claude Code's own worktree-isolation check, and
  the fix is the brief's command form. The task tells its implementer to confirm and re-kind it as hook if an Orbit
  hook is the source. Alternatives: kind hook (rejected: no Orbit hook found); found-held (rejected: the brief's
  literal command fails today).

## Risks and questions

- **Update lag.** Every fix in this stage, including #814's unknown-config-key fix, acts only after `orbit update`.
  Until then the installed runtime still throws on a top-level config key it does not know (BF-MVNDHDIGBEV5's
  case), and the installed hooks still read yolo as off (T-MVQXB6W2QU0J). A later unit that adds a config key would
  stop this program's member runs. The features stage (NF-MV5XYNR84HIN, chained programs) is the likeliest to add
  one. The operator's `orbit update` before that stage removes the first risk; the second stays until
  T-MVQXB6W2QU0J lands.
- **T-MVQXB6W2QU0J is minted, not admitted.** It is a candidate for the next program, or for an operator re-plan
  before the features stage.
- The 14.5-minute unexplained wait inside unit 4's backlog refresh. If it recurs in the next stage, it is worth a
  task.

## Dependencies and surfaces

No dependency runs from chain-fixes to a later stage. The surface checks found nothing outside the lane's surfaces
or the shared `backlog/**`. The minted tasks touch ops/test_affected's coverage maps (BF-MVR13ELFL3MI, beside the
affected-loop stage's surface), ops/acceptance_evidence.mjs, docs/DESIGN-MAP.md, chain/briefs/BACKLOG-UNIT.md,
ops/agent_holds.mjs, tests/backlog-refresh.test.mjs and tests/aristotle-speech.test.mjs. None is planned, so none
conflicts with a lane.

## Next

`orbit chain program next` decides. The planned order continues with `affected-loop` (4 units, appetite share
129.73). No exception plan is needed: no holds, freezes, health episodes or forecast breach.

## Intake at this stage

- critical: none.
- minted-not-admitted (8): T-MVQXB6W2QU0J, BF-MVR13ELFL3MI, BF-MVR13EOVH409, DO-MVR13ES5NCCV, DO-MVR13EVHXGX7,
  BF-MVR13EYWQXTI, BF-MVR13F2C3DO7, BF-MVR13F69G18V (titles above).
- found-held (3, unminted, original text in the program log's `found-held` events): unit 6's plan-time config-key
  rule; unit 3's `unit-dropped` fallback removal; unit 8's `shellcheck -s` refusal.
- operator-minted: none observed in this stage. claimed-blocking-but-rejected: none (no `blocks` claims).
