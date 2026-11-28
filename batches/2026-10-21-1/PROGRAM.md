---
program_version: 1
program: 2026-10-21-1
title: "Unit turnaround: cut the gap from a pull request's ci-ok to the next unit's start in the chain loop, measured first, then three brief changes and one chain change, one unit at a time"
outcome: "The turnaround reading, the close-out in one shell, the unit start in one shell, the 30-second merge poll and the boundary inside the launch land one unit at a time, and the stage report reads each unit's turnaround by phase against program 2026-10-20-2's 246 s baseline as one observation, saying which changes it could observe in-stage and which the next program observes after orbit update, with the collector's table, publications by cause, the attempts-per-PR reading since EN-MV9GSKJYWB8L and whether the stage ran unattended through program-stop."
limits:
  lanes: 1
  budget_usd: 60
  supervisor_usd: 5
  boundary_usd: 8
  wall_clock_hours: 24
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 0.5
shared: ["backlog/**"]
stages:
  - id: turnaround
    title: "Unit turnaround: the reading, the close-out in one shell, the unit start in one shell, the 30-second poll, then the boundary inside the launch"
    outcome: "Five units land one after another; the stage-end report prints each unit's turnaround by phase from the run log, the program log and GitHub against the baseline, beside the collector's table."
    lanes:
      - plan: batches/p9-turnaround/PLAN.md
        surfaces: ["chain/**", "docs/**", "tests/fixtures/**", "tests/turnaround.test.mjs", "tests/run.test.mjs", "tests/program.test.mjs", "tests/batch-briefs.test.mjs", "tests/yolo-briefs.test.mjs", "tests/program-brief.test.mjs", "tests/review-inventory.test.mjs", "tests/operator-docs.test.mjs", "tests/program-runtime.test.mjs", "tests/program-state.test.mjs", "batches/p9-turnaround/**"]
---

# Program 2026-10-21-1

Planned by RS-MVHCE7UMTBQU on 2026-10-21: the program after the compound path's step 4
(docs/plans/validation-delivery/next-steps/PLAN.md, "Steps 6 and 7", result), on the reading in
docs/plans/validation-delivery/next-steps/unit-cycle-2026-10-20-2.md that program 2026-10-20-2's six units spent
20 % of the stage, about 4 minutes a unit, between a pull request's `ci-ok` and the next unit's `unit-start`. That
time is Orbit's own code and briefs, costs no runner minutes, and halving it saves about what the whole macOS lever
would (macos-options.md, deferred). One stage, one lane, five units. Each unit runs on Codex `gpt-6.1-sol`, the
supervisor and boundary sessions on Claude (`chain.supervisorModel`, `chain.programModel`), as in program
2026-10-20-2, so the turnaround is read on the same engine as its baseline. **This draft is not launched: the
operator starts it** with `orbit chain program ready` and `init` once the conditions below hold. `init` records
the operator's consent to everything this file says, the standing decision included.

## Launch conditions

Checked by the operator when the program starts:

- **BF-MVGL13KIYLQA is DONE.** Until it landed, `program check --local` and `supervise --dry-run` read the backlog
  from `origin/main` and failed on members minted in the plan's own pull request. At planning it is DONE (#494),
  which is why this draft could be checked in its own worktree (Landing note).
- **The installed copy is at or past #490** (BF-MVHBIAXJUL0X's fix's neighbour in the sequence the task names).
  At planning the installed copy is at acc96f0, #494, so it holds #490 and BF-MVGL13KIYLQA. If the operator's
  `orbit update` is still to come, it is part of this condition, at an idle point before `init`.
- **The 1.35 attempts-per-PR rule is readable.** It became so on 2026-10-20 at 23:40Z: 12 publications over the
  ten accepted implementation units since the installed copy took EN-MV9GSKJYWB8L (#473, #477 to #482, #488, #489,
  #490), 1.20. The affected-test loop stays.

## Start conditions

- **CI is idle.** `orbit chain headroom` warns `headroom-ci` at four queued-plus-running runs. Start with none, so
  the first unit's run is not queued behind other work and its `ci-ok` time is ordinary.
- **No program is live** (`orbit chain program status`), and no open pull request edits chain/briefs/AGENT.md,
  chain/briefs/SUPERVISOR.md, chain/briefs/PROGRAM.md or chain/run.mjs: units 2 to 5 edit them, and an open pull
  request on the other side costs a unit a `git merge origin/main` republication.
- **No `orbit update` during the stage.** The supervisor, the boundaries and `orbit chain` itself run from the
  installed copy; an update under a live program changes the runtime under a running supervisor.

## Why

Program 2026-10-20-2's six Codex units took 7157 s from unit 1's start to `run-ended`: agent work 38 %, CI 43 %,
and 20 % (1403 s) in the turnaround from `ci-ok` to the next unit's `unit-start`, 192 to 324 s per transition,
246 s on average (the unit-cycle note; the per-phase table is in EN-MVHE446NTQ2U). CI's only remaining lever is
macOS (macos-options.md), deferred until CI is again the largest wait. The turnaround is of the same order and is
Orbit's: the agent's polls and close-out turns, the handover, the Codex monitor's usage read, the supervisor's two
turns, the agent's boot, and its start-of-unit turns. Read against the logs and the code, most of it is model turns
that wait on nothing but the model, so the briefs can collapse them, and one supervisor turn the code can absorb.
The target is about 120 s per unit, from about 246.

A program, not dispatches: the units are small, on one configuration, change the loop the program runs on, and
the record wanted is a stage-level before-and-after reading that only a program's run log carries.

## The candidates, kept and dropped

The task names six candidates. Each was read against the logs of run `2026-10-20-2-ci-levers-0-1` and the code
before it was kept, reframed or dropped:

1. **The measurement first: kept as unit 1** (EN-MVHE446NTQ2U). A script, chain/turnaround.mjs, not a change to
   `orbit chain program report`: the runtime is the installed copy's and would read only in the next program,
   while a script the stage-end session runs by path from its worktree reads in this stage (below).
2. **Seeing green sooner: kept in its cheapest form as unit 4** (CH-MVHE44JZ54HR), a 30-second one-shot poll
   for member units, with the pool arithmetic. The other form, the supervisor watching the run and telling the
   agent, is dropped: the supervisor's only writes are run-log events, and the agent reads the log only at its
   gate, so there is no channel.
3. **The evidence write after the handover: kept, reframed, as unit 2** (CH-MVHE44B5PLFQ). The 65 to 157 s from
   `ci-ok` to `unit-end` is not one `gh pr edit` but four to five model turns after green (the evidence edit,
   `gh pr view`, `gh run list`, `orbit chain usage`, `unit-end`), and the 10 to 44 s to `handover-ready` three
   more. Moving the evidence write after `handover-ready` would save nothing: the supervisor launches the
   successor only when the agent's pid is gone, so work after `handover-ready` delays the launch just the same.
   What saves the time is writing the handover body and the evidence paragraph while CI runs and running the
   commands in one shell after the merge. The variant where the boundary records the evidence is dropped: it is
   chain code (next program), and `unit-accepted` already records `ci` and `merge_sha`; docs/BATCH.md's rule
   stays, CI evidence in the pull request body, no evidence-only commit.
4. **Launching the successor sooner: split.** Its agent-side part (the handover turns) is in unit 2; its
   supervisor-side part is unit 5 (EN-MVHE44OFXYJS): the boundary call for the ended unit moves inside the launch,
   one supervisor turn instead of two. What stays: `next` answers `wait` while the ended agent's pid is alive
   (one agent in flight, and the program settles the agent at its exit), and the Codex monitor's usage read after
   the process closes (7 to 12 s), which unit 1's sub-marks measure for a later task.
5. **The backlog refresh: reframed as unit 3** (CH-MVHE44FJD8NV). The 45 to 79 s from `agent-start` to
   `unit-start` is the gate, the worktree, `npm ci`, the refresh and the two log lines as separate turns, not
   the readiness commands, which take a second. The supervisor computing it is dropped: the supervisor never does
   unit work, has no channel into the successor's prompt but the predecessor's handover, and the readiness must be
   read after the predecessor's merge by the agent that does the unit. One shell after the ack keeps every rule
   and removes the turns; `npm ci` stays as the one fixed cost, measured.
6. **Agent boot: measure only.** Phase C (`agent-launched` to `agent-start`) was 21 to 31 s; unit 1 prints it.
   No cheap cut was found: it is Codex starting and reading the handover's five files.

## Scope

The five members, all minted by RS-MVHCE7UMTBQU in its own pull request, one task per unit. Each passes
`ops/backlog_cli.mjs ready`. None is BLOCKED, operator-owned, claimed by a live run or held by an open pull
request: there was no open pull request and no live program at planning. No member depends on another; the
plan's order serialises them.

Stage `turnaround`, `batches/p9-turnaround/PLAN.md`, in order:

1. EN-MVHE446NTQ2U (2 points): chain/turnaround.mjs prints, per unit, the four phases and their sub-marks from
   the run log, the program log and GitHub (`--ci-ok-file` replaces GitHub for tests and offline readings), with
   the baseline fixture tests/fixtures/turnaround-baseline-2026-10-20-2.json and a line in
   chain/briefs/PROGRAM.md's report section.
2. CH-MVHE44B5PLFQ (1): AGENT.md section 3: draft the handover and the evidence paragraph during the CI wait;
   after the merge, one shell runs the evidence edit, `ci_attempts`, usage, `unit-end`, the handover and
   `handover-ready`.
3. CH-MVHE44FJD8NV (1): AGENT.md section 2: one shell after the ack, from the gate through the worktree, `npm ci`
   and the refresh to `backlog-refreshed` and `unit-start`.
4. CH-MVHE44JZ54HR (1): AGENT.md section 3 step 6: a member unit polls `gh pr view` for MERGED every 30 s; the
   `--interval 60` watch stays for the other paths.
5. EN-MVHE44OFXYJS (2): `orbit chain launch` of a member run's successor performs the program boundary for the
   ended unit before its preflight; SUPERVISOR.md's launch step says so.

## What each unit reaches during the stage

Pinned from the code, not guessed. **Unit agents** read the briefs from the run root's main checkout: the handover
lists `chain/briefs/AGENT.md` and `chain/briefs/BACKLOG-UNIT.md` by relative path, the agent runs with the main
checkout as its working directory, and `orbit chain launch` fast-forwards that checkout to `origin/main` before
every launch (chain/launch-agent.sh, step 1; BACKLOG-UNIT.md's trap says the same). The run root is the main
checkout `orbit chain start` ran in, the one whose `.orbit/chain` holds the run; in this repository that is the
checkout the Ops tab runs from, and the program log and `program status` name it. **The supervisor** reads
chain/briefs/SUPERVISOR.md once, when `orbit chain start` launches it. **The boundary sessions** read
chain/briefs/PROGRAM.md from the program's boundary worktree, cut from `origin/main` once at the program's first
boundary and kept (chain/program-runtime.mjs, `programWorkspace`); the brief tells the session to fetch and merge
the base before it edits, so files landed during the stage are in that worktree after the merge, but the brief
itself was read at launch. **`orbit chain` and everything under chain/*.mjs and chain/launch-agent.sh** run from
the installed copy, which `orbit update` refreshes only at an idle point, never under a live program.

A transition row from unit n to unit n+1 mixes two agents, so the attribution is per phase: A and the agent's
part of B (`unit-end` to `handover-ready`) belong to unit n's close-out, on the brief n read at its launch; C and
D belong to unit n+1's start, on the brief n+1 read. Unit 5's last row has A and the seconds to `run-ended`, no
C or D.

| Unit | Changes | Read by | Observable in this stage, by phase |
|---|---|---|---|
| 1 | chain/turnaround.mjs, its fixture, a PROGRAM.md brief line | the stage-end session, by path, after merging the base into its worktree; the brief line by the next program's boundaries | the reading itself, yes: this file tells the stage-end session to merge and run it; the brief line, next program |
| 2 | chain/briefs/AGENT.md (close-out) | the agents of units 3, 4 and 5 | phases A and B (agent part) of transitions 3 to 4 and 4 to 5, and unit 5's last row: three close-outs |
| 3 | chain/briefs/AGENT.md (unit start) | the agents of units 4 and 5 | phase D of transitions 3 to 4 and 4 to 5: two starts |
| 4 | chain/briefs/AGENT.md (poll) | the agent of unit 5 | phase A of unit 5's last row: one close-out, no successor |
| 5 | chain/run.mjs or launch-agent.sh, chain/briefs/SUPERVISOR.md | the installed copy after `orbit update`; the next run's supervisor | no: the next program |

So the stage can read units 2 to 4 in-stage, each on the phases after it, and reads unit 1's command's output
itself; unit 5 is read by the next program's stage report, with this stage's rows as its baseline. The expected
shape, stated so the report can say whether it appeared, never claimed: phase A from about 107 s to about 25
(one poll of 30 s at most, one shell), phase B from about 56 s to about 35 in-stage (the agent's handover turns
gone; the supervisor's turn stays until unit 5 is installed) and about 25 after, phase C about 25 unchanged,
phase D from about 58 s to about 25 (`npm ci` and one turn): about 110 s per unit in-stage, about 100 after.

## Appetite

The program's finite limits, inside batches/PROGRAM-GRANT.md and the standing grant.

| Limit | Value | Grant ceiling |
|---|---|---|
| `limits.budget_usd` | 60 | 400 |
| `limits.boundary_usd` | 8 | 10 |
| `limits.supervisor_usd` | 5 | 5 |
| `limits.wall_clock_hours` | 24 | 72 |
| `limits.lanes` | 1 | 1 |
| `limits.replan_cycles_per_stage`, cooldown | 2, 1 unit | 2, at least 1 |
| `limits.unattended_mints` | 50 | 50 |
| `limits.ask_usd_per_question` | 0.5 | 1 |
| Run: `unit_cap`, `wall_clock_hours`, `budget_usd_per_agent` | 10, 24, 50 | 10, 24, 50 |
| Unit: `agent_minutes`, CI fix rounds, known-flake reruns | 60, 2, 1 | none, 2 (yolo rule 4), none |

- **Stage `turnaround`:** 5 of 5 units, USD 60.
- **Forecast, from program 2026-10-20-2's settled spend.** Codex units settle at USD 0 (token-only). That
  program settled about USD 8 for six units: one supervisor about 2, no discovery boundary, the stage-end session
  about 6 (it gathered per-job timings from GitHub by hand). For five units: one supervisor about USD 2, zero to
  three boundaries USD 0 to 4, the stage-end session USD 2 to 6 (unit 1's command replaces the hand gathering).
  USD 4 to 12 in all. The appetite is the plan's foreseen bad path at every session's cap: two supervisors (a
  retry run's included) at USD 5, two re-plan boundaries and the stage-end session at USD 8, and three discovery
  boundaries at USD 8, USD 58, rounded to 60. Discovery boundaries have no count cap, so a fourth at its cap, or
  any session past its cap, is outside what the plan foresaw, and the breach is the operator's signal.
- **Wall clock.** Program 2026-10-20-2's unit cycles took 15 to 25 minutes. The three brief units are smaller
  than any of those; the two code units are of their size. 1.5 to 2.5 hours for the stage plus the stage-end
  session. The 24 hours cover a retry run and a morning release of a hold.
- **`agent_minutes` 60**, as before: two CI fix rounds (about 8 minutes each) fit with time to spare.

## Standing decision

One decision, kept from program 2026-10-20-2 and widened by one task as RS-MVHCE7UMTBQU asks. It is the
operator's, recorded here so `init` records consent to it. The program applies it as written and never extends it.

1. **BF-MVFC51PRDC2J or BF-MVHBIAXJUL0X, if either recurs on CI.** If a unit's CI attempt fails only on
   tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's
   zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff leaves that file
   alone, the agent reruns the failed jobs once (`gh run rerun <run> --failed`) as a known-flake rerun and records
   one more attempt by cause, a flaky retry. It writes the run, the job and the path the assertion printed in the
   pull request body, and the stage-end session adds that note to the task in its own pull request. The rerun is
   not a CI fix round. Both tasks are operator-origin, so this is not found work and not a mid-program re-plan.
   BF-MVHBIAXJUL0X is added on the same terms because it cost #490 its one flaky retry on 2026-10-20.

No configuration freeze on CI: no unit changes the CI configuration, and `.github/**` and
tests/helpers/ci-shard.mjs are outside every lane surface on purpose, so a unit that touches them shows in
`surface-check.outside` and waits for a boundary session's judgment.

## The stage report

The stage-end boundary session writes it into the program state directory, after `git fetch origin && git merge
origin/main` in its boundary worktree so that unit 1's command is there. It carries:

- **The `turnaround` reading per unit, by phase, against the baseline.** `node chain/turnaround.mjs <run-id>
  --baseline tests/fixtures/turnaround-baseline-2026-10-20-2.json` from the worktree, for the stage's run (and
  a retry run, if one happened), with its GitHub reads (the `ci-ok` job's `completed_at` of each unit's final
  successful `pull_request` run). If unit 1 did not land, the session computes the same four phases by hand from
  the run log, the program log and GitHub, as unit-cycle-2026-10-20-2.md did, and says so. Each row is read
  against program 2026-10-20-2's 246 s mean (A 107, B 56, C 25, D 58) as **one observation of the loop that unit
  ran on, never a measured effect**: unit n's cycle is the last on the loop before n, and unit n+1's the first
  on n's change. The report attributes per phase, as the table above says: for each transition it names the brief each of
  its two agents read at launch (which of units 2 to 4 had landed before that launch), reads A and the agent's
  part of B against the predecessor's brief and C and D against the successor's, and reads unit 5's own cycle on
  the old launch.
- **The collector's table over the program's runs and the ten before them.** `node tests/helpers/ci-evidence.mjs
  --last <N> --json` from the worktree, raising N until ten ordinary runs created before the first unit's first
  pull request run appear. `--last` counts the newest ordinary runs repository-wide, so the session names both
  cohorts by run id: the **baseline**, those ten runs; and the **program**, every ordinary run of the five units'
  pull requests. Any other ordinary run created during the stage (an operator's pull request) is listed apart, in
  neither cohort. The report checks both cohorts are complete and prints a table for each, with first-attempt
  `ci-ok` p50 and p90, flaky reds, and dependency-edge and job-close delays over 60 s.
- **CI publications per pull request, by cause.** Fix round, flaky retry, evidence or closure commit, main
  integration, provenance rejection. Each unit's "CI attempts" list is checked against GitHub's runs for its pull
  request and the `ci_attempts` the boundary recorded on `unit-accepted`.
- **The 1.35 attempts-per-PR reading** over the accepted implementation units since the installed copy took
  EN-MV9GSKJYWB8L (2026-10-20 10:25:52 UTC), dispatched or programmed, as docs/BATCH.md says to select it: the
  accepted cohort from unit records and merged pull requests, reconciled with the collector's full publication
  lists, cancellations kept separate. At this program's minting the count stood at 12 publications over 10 units
  (1.20); the report states the cohort's size and the rolling figure with this stage's units added.
- **Whether the stage ran unattended** from `stage-start` through `program-stop`, the stage-end write included.
  The session reports what the record shows: the program log's `held`, `boundary-*`, `health`, `wake` and
  `intervention` events, and the operator's pull requests, merges and reruns in that interval. A clean record
  shows no *recorded* operator action; it cannot show that nobody removed a lock or edited a file by hand
  (docs/PROGRAM.md, section 11). So the report states the criterion as "no recorded operator action, operator
  attestation pending", and it is met only when the operator confirms at review that they took no other action in
  the interval, as program 2026-10-20-2's was attested on 2026-10-21. The operator logs any action taken during
  the stage with `orbit chain program intervene`.
- **For each unit, whether its change was observable in-stage**, from the table above and the launch times:
  unit 2 in three close-outs, unit 3 in two starts, unit 4 in one close-out without a successor; unit 1's command
  yes, in this report; unit 5 no, next program.
- **Boundary holds and their cause**, with the time each held, and any BF-MVFC51PRDC2J or BF-MVHBIAXJUL0X notes
  the session adds.

## Surfaces

With one lane and one stage, the surfaces are a prediction measured by `surface-check`, not a disjointness
constraint, but a file outside them holds the unit's acceptance for a boundary session's judgment, so they name
what the units will touch: `chain/**` (the briefs, chain/turnaround.mjs, chain/run.mjs or launch-agent.sh),
`docs/**` (docs/PROGRAM.md, docs/BATCH.md, docs/REVIEW.md), `tests/fixtures/**` (the baseline fixture, the
coverage map), the test files the units edit by name, and the plan folder for the cursor. `backlog/**` is the
program's shared surface. `.github/**`, `tests/helpers/**` (tests/helpers/ci-shard.mjs among them), `ops/**`,
`plugin/**`, `lib/**`, `bin/orbit` and `package.json` stay out: no member names them, and an edit there is the one
worth seeing.

## Operator update points

None during the stage. Units 2 to 4 change briefs the next launch reads from the fast-forwarded main checkout;
unit 1 adds a script the stage-end session runs by path. Unit 5 changes the installed copy's runtime and the
supervisor brief: **after the stage, at an idle point, `orbit update`**, and the next program observes it. An
`orbit update` mid-stage would change the runtime under a running supervisor.

## Open risks

- **A brief change that breaks the next agent.** Units 2 to 4 change the sequence the next agent runs. Their
  tests pin the brief's wording and order, not a shell's execution, so each is a review item in its pull request
  and the stage's next unit is its executable check: a wrong recipe shows at once, as a unit stopped at its gate
  or left without `handover-ready`, which the supervisor recovers once. The gate's answers (`stop`, `wait`,
  `pending`, `red`) are successful JSON, not failures, and the one judge of what follows `unit-end` (the boundary
  decision) stays inside the close-out; the tasks say both. BACKLOG-UNIT.md's trap applies: keep the change backward compatible with the
  running plan and say in the cursor what changed.
- **Three units edit one file.** AGENT.md and its test are edited by units 2, 3 and 4 in turn; each starts from
  the merged base, so there is no conflict unless a unit's pull request is still open when the next starts, which
  the one-at-a-time rule prevents.
- **The reading is few observations.** Three close-outs see unit 2, two starts see unit 3, one close-out
  without a successor sees unit 4, none sees unit 5. The report reads them as observations, not effects; the next program's report is the second reading.
- **The unattended criterion.** Any hold (a route, an `external` stop, a stage-end write that holds, a
  `surface-check.outside` that needs a session) costs it for this stage, though the reading and the table stand.
- **One supervisor for five units.** Its forecast is about USD 2 of its USD 5 allowance. If it exits on budget,
  the run ends `supervisor-exited`, and the playbook retries the remaining units in a new run, whose supervisor
  reads SUPERVISOR.md as it then is.

## Out of scope

Everything else open on the backlog. The macOS options (macos-options.md) stay deferred until CI is again the
largest wait. BF-MVHBIAXJUL0X, BF-MVGE7RU9ONX8 and the other fixture flakes go to a later fixture program; the
first is in the standing decision only as a rerun rule. BF-MVGL13KIYLQA is the prerequisite, done. The Codex
monitor's usage read, the 5 s supervisor poll and `npm ci` in a new worktree are measured by unit 1's sub-marks
and are tasks for after the reading, not members. Tasks minted while this program runs go through `program
mint-slot` and a later program.

## Planning inputs

Surveyed on 2026-10-21 at `main` acc96f0 (#494): 387 backlog rows, 89 not DONE, the five members included.
`inputs_sha256`, computed over the sorted (id, depends_on, status) rows of the working tree as `program rebase`
computes it, is 20f810f125f662e94972c42ac13e304a1998ae9089fba464302fee21063898c0. There was no open pull request
and no live program. Headroom at planning (`orbit chain headroom --json`):

| Reading | Value | Resets |
|---|---|---|
| Claude 5h window | 7% | 2026-10-21T04:50:00Z |
| Claude 7d window | 19% | 2026-10-26T18:00:00Z |
| Codex 7d window | 3% | 2026-10-27T06:32:25Z |
| GitHub pool | 4909 of 5000 | 2026-10-21T01:18:25Z |
| CI | 0 queued, 0 in progress | |
| Memory, CPU | normal, 53% idle | |

`models.prefer` was null.

## Landing note

`orbit chain program check` reads each lane plan from `origin/main`, so before this lands it reports `not landed`
for batches/p9-turnaround/PLAN.md. With BF-MVGL13KIYLQA landed (#494), `orbit chain program check
batches/2026-10-21-1/PROGRAM.md --local` and `orbit chain program supervise batches/2026-10-21-1/PROGRAM.md
--dry-run` read the plans and the backlog records from the working tree, so both ran in this worktree, with the
five members minted in this pull request: the check reported the program valid and inside the grant, and the dry
run ended `program-complete`, one stage, one lane, five units accepted. No scratch clone was needed.

## Decisions

Agent decision (2026-10-21, yolo): one stage of five units in the order above, Codex `gpt-6.1-sol` units with the Claude supervisor and boundaries, `budget_usd` 60, `wall_clock_hours` 24, `agent_minutes` 60. Why: the turnaround is read against program 2026-10-20-2's baseline, which ran on that engine and those limits, so the same configuration keeps the comparison honest; `models.prefer` was null (Claude 5h 7%, 7d 19%, resets 2026-10-26T18:00:00Z; Codex 7d 3%, resets 2026-10-27T06:32:25Z), which the program brief reads as Claude, but a Claude lane would change the agent-side phases the reading is for. Alternatives: Claude `claude-opus-5-5[1m]` units (rejected: a different engine's turn latency confounds the before-and-after reading); two stages, briefs then code (rejected: an extra stage-end boundary for one unit, and the order already puts the code unit last).

Agent decision (2026-10-21, yolo): candidates 3 and the agent-side part of 4 are one unit (the close-out in one shell with the handover drafted during the CI wait), candidate 5 becomes the unit start in one shell, the supervisor-side part of 4 is a chain-code unit last, and the supervisor-watches-and-tells and supervisor-computes-readiness forms are dropped. Why: the logs show the phases are model turns, not the commands named, and the supervisor has no channel into the agent but the run log, which the agent reads only at its gate; moving work after `handover-ready` saves nothing while the successor waits for the pid. Alternatives: the evidence recorded by the boundary from `unit-accepted` (rejected: chain code, observed only next program, and docs/BATCH.md's body rule still needs a writer); the successor launched on `handover-ready` while the predecessor drains (rejected: two agents in flight, and the program settles the agent at its exit).

Agent decision (2026-10-21, yolo): the turnaround reading is a script, chain/turnaround.mjs, run by path by the stage-end session after it merges the base into its boundary worktree, with a line in the PROGRAM.md brief for the next program, not a field of `orbit chain program report`. Why: the report command runs from the installed copy and would read only in the next program; a script in the tree reads in this stage, and the baseline fixture gives both programs the same comparison. Alternatives: extend `program status --json`'s metrics (rejected: installed-copy code, next program only); a hand computation in the stage report as before (rejected: the task asks for the reading in tooling, and the next program needs it again).

Agent decision (2026-10-21, yolo): the lane's surfaces name `chain/**`, `docs/**`, `tests/fixtures/**` and the test files the units edit by name, with `backlog/**` shared, and leave `tests/helpers/**` and `.github/**` out. Why: the surface grammar is a path or `path/**`, so `tests/**` would cover tests/helpers/ci-shard.mjs, which the task wants outside every lane surface; naming the test files predicts what the units touch so a CI edit shows as `surface-check.outside`. Alternatives: `tests/**` whole as program 2026-10-20-2 did (rejected: hides the one edit worth seeing); only the two new test files (rejected: four units edit tests/batch-briefs.test.mjs and would wait on a boundary session for nothing).

Agent decision (2026-10-21, yolo): the standing decision keeps BF-MVFC51PRDC2J's rerun rule and adds BF-MVHBIAXJUL0X on the same terms, with the note in the pull request body copied to the task by the stage-end session. Why: the task asks for it, #490 took the one flaky retry in the attempts count on that assertion, and a note committed after the rerun would be one more publication on the pull request the attempts reading counts. Alternatives: fix BF-MVHBIAXJUL0X as a member (rejected: a fixture task, the later fixture program's); no rerun for it (rejected: a known flake would cost a unit a stop and the stage its unattended run).

Agent decision (2026-10-21, yolo): Socrates (Codex reviewer, profile architect, one turn, 2026-10-21 00:55 UTC) made six findings on the first draft of this file with the plan and the member tasks beside it; batches/2026-10-21-1/PROGRAM.socrates-codex.md holds the critique and batches/2026-10-21-1/PROGRAM.socrates-dispositions.md one disposition per finding. All six are accepted into the member tasks, the plan or this file: the unit-start shell reads the gate's JSON before any worktree, the poll reads the GraphQL pool with a floor and a reset wait, the close-out keeps the boundary decision, the brief criteria are review items with the next unit as their executable check, the turnaround reader matches the pull request's final head and tests its GitHub selection with a stub, and attribution is per phase. Why: each finding was checked against chain/run.mjs, chain/headroom.mjs and the run log before it was accepted. Alternatives: a Claude reviewer (rejected: the brief asks for the other provider, and the planner is Claude); a second critique round (rejected: each change answers a finding directly, and the pull request review reads the result).
