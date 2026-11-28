---
program_version: 1
program: 2026-10-21-2
title: "The affected-test loop's gaps and the ops-ui fixture's isolation: three selection fixes, three fixture fixes and the merge-friendly extra map, one unit at a time"
outcome: "Seven units land one after another on the affected-test loop: a change to chain/launch.mjs, to a runtime file the docs test reads, or to an asserted doc selects the tests that would catch it before CI; tests/ops-ui.test.mjs's fixture ends every zsh it spawns, runs no real claude and tolerates a reused PID; and the extra map takes a form concurrent pull requests add to without conflict, which the installed reader still reads. The stage report reads each unit's pull request run with the collector's table, publications by cause, the rolling attempts-per-PR window since EN-MV9GSKJYWB8L, the turnaround reading on the loop program 2026-10-21-1 built, and whether the stage ran unattended through program-stop."
limits:
  lanes: 1
  budget_usd: 100
  supervisor_usd: 5
  boundary_usd: 8
  wall_clock_hours: 24
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 0.5
shared: ["backlog/**"]
stages:
  - id: affected-loop
    title: "The affected-test loop: the launch wrapper's rows, the docs test's rows and guard, docs selection, three ops-ui fixture fixes, then the merge-friendly extra map"
    outcome: "Seven units land one after another; the stage-end report reads each unit's run against the collector's baseline cohort, restates the rolling attempts-per-PR window with this stage's units, prints the turnaround reading against program 2026-10-20-2's baseline, and says which units' selection changes were live in-stage and what, if anything, waits for orbit update."
    lanes:
      - plan: batches/p10-affected-loop/PLAN.md
        surfaces: ["tests/**", "docs/**", "ops/test_affected.mjs", "ops/agents.zsh", "ops/ops_menu.zsh", "lib/operator-help.mjs", "batches/p10-affected-loop/**"]
---

# Program 2026-10-21-2

Planned on 2026-10-21 by the program planning session that Ops opened under the spent id 2026-10-21-1 (Found work,
below): the program after 2026-10-21-1 (unit turnaround), on the managing session's review in
batches/2026-10-21-1/report-turnaround.md that the two real fix rounds in the last ten-unit window were both gaps in
the affected-test loop, each of whose fixes found the next case of the class. One stage, one lane, seven units,
each a 1 or 2 point operator-minted task that passes `ready`. Each unit runs on Claude `claude-opus-5-5[1m]`, as the
program brief reads a null `models.prefer`; the supervisor and boundary sessions stay on Claude
(`chain.supervisorModel`, `chain.programModel`). **In yolo the planning session lands and starts it** (`orbit chain
program ready`, then `init`) once the conditions below hold; `init` records consent to everything this file says,
the standing decision included.

## Launch conditions

Checked by the planning session before `init`:

- **The installed copy is at or past #525 (cc922c5).** Units 1 to 3 and 7 edit tests/fixtures/review-coverage-extra.json,
  which the installed copy's `orbit test affected` reads from each worktree (ops/test_affected.mjs `readExtra`,
  since BF-MVGQ727RULME, #490); #523 (BF-MVHEM41UU9V4) is the collector the stage report runs; and #504
  (EN-MVHE44OFXYJS, the boundary inside the launch) is first observed by this program's turnaround reading. At
  planning the installed copy's `main` is cc922c5, the same commit as `origin/main`, so no `orbit update` is
  needed before `init`.
- **Program 2026-10-21-1 is terminal.** Its state dir records `program-stop` (`program-complete`,
  2026-10-21T05:22:57Z) and `orbit status` lists no live run or unfinished program. At planning it is.
- **No open pull request.** `gh pr list` was empty at planning, so no member task is held by a pull request and
  no open change edits the files units 1 to 3 and 4 to 7 share.

## Start conditions

- **CI is idle.** `orbit chain headroom` warns `headroom-ci` at four queued-plus-running runs; at planning CI
  had 0 queued and 0 in progress. Start with none, so the first unit's run is ordinary.
- **No open pull request edits tests/ops-ui.test.mjs, tests/fixtures/review-coverage-extra.json or
  ops/test_affected.mjs.** Every unit edits one of them; an open pull request on the other side costs a unit a
  `git merge origin/main` republication, the publication cause the window counts.
- **No `orbit update` during the stage.** The supervisor, the boundaries and `orbit chain` itself run from the
  installed copy; an update under a live program changes the runtime under a running supervisor. Unit 7's line
  keeps the installed reader working, so this program creates no update point of its own (Operator update points).

## Why

Program 2026-10-21-1's managing session reconciled the rolling ten-unit attempts-per-PR window at 15 publications
over 10 pull requests, 1.50 raw. Three of the five extra publications answered one flake, the ops-ui teardown race
(#490's republication; #499's rerun and main integration), which BF-MVHBIAXJUL0X (#490), #496 and BF-MVHJ9V8FTU6P
(#500) have since fixed. The two real fix rounds (#494, the backlog lint; #504, test selection) were both gaps in
the affected-test loop that a local full suite would have caught; both closed (BF-MVHEJBKQ2JWQ, BF-MVHO4JI2DONL),
and each fix found the next case of the same class and minted it: chain/launch.mjs's execution tests
(BF-MVHQWA9652XJ), the runtime files the docs test reads unrecorded (T-MVHB6MHIH3OW), and docs and brief text that
tests assert (BF-MVHPZWXCYKXP). Those three are the window's lever: each is a selection gap of the kind that cost
#504 a fix round, open today.

The three ops-ui units are not. BF-MVHBIAXJUL0X's landing found two isolation holes in the fixture that the race
fixes left open (two zsh runs outside `fx.run`'s tracking, BF-MVHDYJIS5B1X; `ops` re-sourcing agents.zsh over the
stubs, BF-MVHDYJN6V8F4), and the managing session's local suite found the PTY probe's EPERM case
(BF-MVGE7RU9ONX8). None has produced a CI publication in the record: unit 5's task says neither untracked run
leaves a writer today, unit 6's says CI has no `claude`, and the EPERM case appeared locally. They close the
fixture's remaining holes so the same class does not come back under new tests; the report claims no window
effect for them. The extra map that three units add rows to conflicted in four merges on 2026-10-21
(CH-MVHVEQ9A9D2D); its new form removes the main-integration term for parallel dispatches.

Each unit is Orbit's own code or tests, costs no runner minutes and changes no CI configuration, so the window
keeps reading on one configuration. A program, not dispatches: the units are small (1 or 2 points), on one
configuration, four of them edit one file and three another, and the record wanted is the window and the
collector's table across the stage, which only a program's stage report carries. The unit cap is ten; seven is the
coherent set, not padding.

## The candidates

Three were shaped from the survey (Planning inputs). Yolo refuses the choice question, so the recommended one is
taken and recorded as the first agent decision below.

1. **This program: the affected-test loop and the ops-ui fixture, seven units, 11 points** (recommended).
   Provider Claude `claude-opus-5-5[1m]`, 5h window 30% (resets 2026-10-21T09:50:00Z), 7d window 31% (resets
   2026-10-26T18:00:00Z); Codex 7d window 8% (resets 2026-10-27T06:32:25Z). Surfaces `tests/**`, `docs/**`,
   ops/test_affected.mjs, ops/agents.zsh, ops/ops_menu.zsh, lib/operator-help.mjs. Budget USD 100, 24 hours.
   Chosen: it is the next step on the path the last two programs were on (the loop's window), its units are the
   smallest on the backlog that share a configuration, and its report is the window's next reading.
2. **Program legibility: seven units, 14 points.** T-MV96CYLRJKBE, BF-MVGHVB6CKJTP, BF-MVHR4ZHST9PG,
   EN-MVHR832WI81B, EN-MVHR837F612R, DO-MVHR83BVCWY8, BF-MV5WC82KXAMK, the follow-ons of RS-MVHOHVEIEM87. Same
   provider and windows. Hubs chain/program.mjs, chain/program-runtime.mjs and ops/program_watch.mjs. Not chosen:
   two 3-point features with design latitude on the runtime the boundaries run, better dispatched one at a time
   with review between, and it leaves the window's known gaps open for another stage.
3. **Routing ledger: four units, 16 points.** EN-MVHPYYXR8AG7 then NF-MVHPYZ7FAHYF, EN-MVHPYZ2OF657 then
   EN-MVHRENGU7JFE, the follow-ons of NF-MVHOH10JWQDR. Same provider and windows. Hubs ops/backlog_cli.mjs and
   chain/run.mjs. Not chosen: few, large units with a 5-point registry refactor across metering, headroom and
   plan limits, the shape the next-steps plan says to dispatch, not program.

## Scope

Seven members, one task per unit, every one operator-origin and TODO at planning. Each passes
`ops/backlog_cli.mjs ready`. None is BLOCKED, operator-owned, claimed by a live run or held by an open pull
request. No member depends on another; the plan's order serialises them.

Stage `affected-loop`, `batches/p10-affected-loop/PLAN.md`, in order:

1. BF-MVHQWA9652XJ (1 point): rows so a chain/launch.mjs change selects tests/run.test.mjs and
   tests/ready.test.mjs beside tests/program-dry-launch.test.mjs.
2. T-MVHB6MHIH3OW (2): rows for the runtime files tests/operator-docs.test.mjs reads or imports, and a guard that
   fails when it gains an unrecorded one.
3. BF-MVHPZWXCYKXP (2): a docs/** or brief-text change selects the tests that assert that text.
4. BF-MVGE7RU9ONX8 (1): the PTY teardown probe takes EPERM on a reused PID as absence.
5. BF-MVHDYJIS5B1X (1): the two zsh runs outside `fx.run` are tracked and ended at teardown.
6. BF-MVHDYJN6V8F4 (2): the fixture's stubs survive `ops` re-sourcing agents.zsh, so no real `claude agents
   --json` runs in tests; the fix edits one of ops/agents.zsh or ops/ops_menu.zsh.
7. CH-MVHVEQ9A9D2D (2): the extra map's rows in a merge-friendly form the installed reader still reads, units 1
   to 3's rows carried over.

## What each unit reaches during the stage

Pinned from the code, not guessed. **Unit agents** run `orbit test affected` from the installed copy
(chain/briefs/BACKLOG-UNIT.md, step 5), whose ops/test_affected.mjs reads tests/fixtures/review-coverage.json and
tests/fixtures/review-coverage-extra.json from the unit's worktree (`readExtra`, with the fork-point read for
deleted rows). So a row a unit adds in the current form selects tests for every later unit in the stage, and a
change to ops/test_affected.mjs itself reaches no unit until the operator's `orbit update`. That is the order's
rule: units 1 to 3 add rows in the current form, and unit 7 changes the form last under a hard line that the
installed reader keeps selecting the rows from the merged tree (a form it reads, or a compatible artefact kept),
proved with the installed `orbit test affected` from the unit's worktree. Unit 3 may change the reader; its pull
request says what is live in-stage. Units 4 to 6 change the test file itself, live from their own CI run; unit 6's
zsh change is read live by the fixture's own `ops`, and is inert outside tests.

**The supervisor and the boundaries** run the installed copy's chain runtime at cc922c5, which holds program
2026-10-21-1's five units: the one-shell close-out and unit start, the 30-second merge poll (units 2 to 4 of
p9-turnaround, briefs read live from `origin/main`) and the boundary inside the launch (#504, unit 5, runtime).
This program is the first whose turnaround reading observes all five together, on a Claude engine (Open risks).
The stage-end session runs tests/helpers/ci-evidence.mjs by path from its merged worktree, so #523's cause-based
verdict (BF-MVHEM41UU9V4) applies to this program's collector table.

## Appetite

The program's finite limits, inside batches/PROGRAM-GRANT.md and the standing grant.

| Limit | Value | Grant ceiling |
|---|---|---|
| `limits.budget_usd` | 100 | 400 |
| `limits.boundary_usd` | 8 | 10 |
| `limits.supervisor_usd` | 5 | 5 |
| `limits.wall_clock_hours` | 24 | 72 |
| `limits.lanes` | 1 | 1 |
| `limits.replan_cycles_per_stage`, cooldown | 2, 1 unit | 2, at least 1 |
| `limits.unattended_mints` | 50 | 50 |
| `limits.ask_usd_per_question` | 0.5 | 1 |
| Run: `unit_cap`, `wall_clock_hours`, `budget_usd_per_agent` | 10, 24, 50 | 10, 24, 50 |
| Unit: `agent_minutes`, CI fix rounds, known-flake reruns | 60, 2, 1 | none, 2 (yolo rule 4), none |

- **Stage `affected-loop`:** 7 of 7 units, USD 100 (100 × 7 / 7).
- **Forecast.** Claude units settle in dollars, unlike the last three programs' Codex units. The last Claude
  member run on Orbit's backlog (2026-10-11-2-tooling-0-1, units 1 to 3) settled USD 0.86, 4.01 and 4.16 per unit
  with a local full suite each; without one, USD 1 to 4.5 per unit is the expected range, USD 7 to 32 for seven.
  Program 2026-10-21-1 settled its supervisor at USD 1.04 and its three boundaries at USD 0.56, 0.64 and 2.70 (the
  stage-end session). Expected in all: USD 11 to 40. The appetite is the plan's foreseen bad path: the expected
  agents at the top of the range (32), a retry run's two units (10), two supervisors at USD 5 (10), two re-plan
  boundaries and the stage-end session at USD 8 (24) and three discovery boundaries at USD 8 (24): USD 100. A
  fourth discovery boundary at its cap, or any session past its cap, is outside what the plan foresaw, and the
  forecast breach is the operator's signal.
- **Wall clock.** Program 2026-10-21-1's Codex units cycled in 12 to 34 minutes; 2026-10-11-2's Claude units in
  about 30 with a local suite. 15 to 30 minutes a unit, 2 to 3.5 hours for the stage plus the stage-end session.
  The 24 hours cover a retry run and a morning release of a hold.
- **`agent_minutes` 60**, as before: two CI fix rounds (about 8 minutes each) fit with time to spare.

## Standing decision

One decision, kept from program 2026-10-21-1 unchanged. It is the operator's, recorded here so `init` records
consent to it. The program applies it as written and never extends it.

1. **BF-MVFC51PRDC2J or BF-MVHBIAXJUL0X, if either recurs on CI.** If a unit's CI attempt fails only on
   tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's
   zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff leaves that file
   alone, the agent reruns the failed jobs once (`gh run rerun <run> --failed`) as a known-flake rerun and records
   one more attempt by cause, a flaky retry. It writes the run, the job and the path the assertion printed in the
   pull request body, and the stage-end session adds that note to the task in its own pull request. The rerun is
   not a CI fix round. Both tasks are operator-origin, so this is not found work and not a mid-program re-plan.
   Units 4 to 6 change tests/ops-ui.test.mjs, so the ops-ui half never applies to them: their ops-ui reds are fix
   rounds or follow the agent brief.

No configuration freeze on CI, and no CI configuration change: no unit edits `.github/**` or
tests/helpers/ci-shard.mjs. `.github/**` is outside the lane's surfaces, so a touch shows in
`surface-check.outside` and waits for a boundary session's judgment. tests/helpers/ci-shard.mjs is inside
`tests/**` by the surfaces grammar (a module cannot exclude a file), so the surface check cannot flag it: the
stage report checks each unit's `gh pr diff --name-only` for that path by name, and a unit that touched it is
reported as a configuration change, not as unchanged.

## The stage report

The stage-end boundary session writes it into the program state directory, after `git fetch origin && git merge
origin/main` in its boundary worktree so that the merged tree and the collector are there. It carries:

- **Units**: id, task, pull request, merge SHA, `ci-ok` result, publications, cycle, disposition, as program
  2026-10-21-1's report lays them out. Skipped, superseded or unfinished units named.
- **CI publications per pull request, by cause.** Fix round, flaky retry, evidence or closure commit, main
  integration, provenance rejection. Each unit's "CI attempts" list is checked against GitHub's runs for its pull
  request and the `ci_attempts` the boundary recorded on `unit-accepted`.
- **The CI configuration check.** For every unit, `gh pr diff <pr> --name-only` holds no path under `.github/`
  and not tests/helpers/ci-shard.mjs; a unit that touched either is named, with the file, and the collector's
  program cohort is read as two configurations from that unit on.
- **The collector's table over the program's runs and the ten before them.** `node tests/helpers/ci-evidence.mjs
  --last <N> --json` from the merged worktree (#523's collector, which takes a pull request body's stated cause
  over the backlog-only heuristic and counts an unstated one apart). `--last` counts the newest ordinary runs
  repository-wide, so the session names both cohorts by run id: the **baseline**, the ten ordinary runs created
  before the first unit's first pull request run; and the **program**, every ordinary run of the seven units' pull
  requests. Any other ordinary run created during the stage is listed apart. Each cohort: first-attempt `ci-ok`
  p50 and p90, flaky reds and unverified republications (each unverified row checked by hand against its runs,
  as the managing session did for #494), dependency-edge and job-close delays over 60 s.
- **The rolling attempts-per-PR window** over the ten most recently accepted implementation units, dispatched or
  programmed, as docs/BATCH.md selects it, reconciled with the collector's full publication lists, cancellations
  kept separate, and the reconciliation by cause that batches/2026-10-21-1/report-turnaround.md's review made
  (flake publications and real fix rounds listed apart). At planning the window stood at 15 over 10 raw (1.50),
  12 over 10 without the flake publications (1.20). The report states the window with this stage's units in it and
  says whether the 1.35 rule reads reversed or not, and on which count. It attributes a change in the fix-round
  term to units 1 to 3 only as what the record shows, never as a measured effect, and attributes nothing to units
  4 to 6 (Why).
- **The turnaround reading per unit, by phase.** `node chain/turnaround.mjs <run-id> --baseline
  tests/fixtures/turnaround-baseline-2026-10-20-2.json` from the worktree, for the stage's run and any retry run.
  Each row is one observation of the loop the installed copy ran (all five p9-turnaround changes, the first time
  together) on a Claude engine, against a Codex baseline: the report says so and attributes nothing to the engine
  or the changes beyond the per-phase numbers. Unit 4's 78 s poll observation and unit 3's 38 to 42 s start from
  the last report get their second reading here.
- **For units 1 to 3 and 7, whether the selection change was live in-stage**, from the pull request bodies' first
  paragraphs (plan lines): the rows, the installed reader's selection on unit 7's form, and whatever part of unit
  3 waits for `orbit update`, if any.
- **Whether the stage ran unattended** from `stage-start` through `program-stop`, the stage-end write included:
  the program log's `held`, `boundary-*`, `health`, `wake` and `intervention` events, and the operator's pull
  requests, merges and reruns in the interval. The criterion is stated as "no recorded operator action, operator
  attestation pending", met only when the operator confirms at review (docs/PROGRAM.md, section 11), as programs
  2026-10-20-2 and 2026-10-21-1 were attested. The operator logs any action taken during the stage with
  `orbit chain program intervene`.
- **Boundary holds and their cause**, with the time each held, and any BF-MVFC51PRDC2J or BF-MVHBIAXJUL0X notes.

## Surfaces

One lane, so the surfaces predict the merged diffs rather than separate lanes. `tests/**` whole: every unit edits
tests (fixtures, helpers and test files). `docs/**`: docs/REVIEW.md and docs/BATCH.md describe the maps (units 2,
3, 7). ops/test_affected.mjs as a hub: units 3 and 7 may change the reader. ops/agents.zsh and ops/ops_menu.zsh as
hubs: unit 6's two fix shapes each edit one of them (a fixture hook sourced after agents.zsh loads, or a test
variable that skips the re-source). lib/operator-help.mjs as a hub: `orbit help test` describes the extra map
(unit 7). `batches/p10-affected-loop/**` for the cursor. `backlog/**` is shared. Out on purpose: `.github/**`
(no CI configuration change; a touch shows in `surface-check.outside`), ops/agent_holds.mjs and the rest of ops/,
and chain/**, which no member names. tests/helpers/ci-shard.mjs is inside `tests/**` and is checked by name in
the stage report instead (Standing decision).

## Operator update points

- **None required by this program.** Unit 7's line keeps the installed copy's reader selecting the extra rows
  from the merged tree, so no window opens for dispatched units between its merge and an update. The installed
  copy is at cc922c5, which is `origin/main` at planning, so none is needed before `init`.
- **If unit 3 changes ops/test_affected.mjs**, its pull request names the part of the docs selection that waits
  for `orbit update`; the stage report repeats it, and the operator updates at an idle point after the stage.
  Unit 6's zsh change is live for the fixture and inert for the operator's shell until the same update.

## Open risks

- **A Claude engine for the first time since 2026-10-15 on Orbit's backlog.** The units are small and the brief
  is the same, but the turnaround phases A to D are read against a Codex baseline; the report treats them as
  observations on a different engine. If a Claude unit's cycle runs long, `agent_minutes` 60 ends it and the
  supervisor's retry applies.
- **Three units in one 2800-line test file.** Units 4 to 6 edit tests/ops-ui.test.mjs in turn, each from the merged
  base. A unit that reshapes the fixture more than its task asks could cost the next a merge; the plan's
  confinement lines and the one-at-a-time rule bound it.
- **Unit 7's form against the installed reader.** The plan's last line makes compatibility a condition, with a
  route as the exit if the task's own criteria cannot be met under it. The risk is that the merge-friendly form
  and the single-object reader pull against each other and the unit routes instead of landing; then the task is
  the operator's, the window reads six units, and the report says so.
- **The window's reconciliation.** Another flake-driven publication in this stage keeps the raw window above
  1.35; the report repeats the by-cause reconciliation rather than assuming it.

## Out of scope

Everything else open on the backlog. BF-MVFC51L7AQ49 (doc-to-task integrity tests in the backlog job) is the
loop's fourth selection gap but its suggested fix edits `.github/workflows/test.yml`, a CI configuration change
this program keeps out; it is dispatched on its own. BF-MVHE11ZMV1D6 (the collector's republication verdict) was
minted before #523 (BF-MVHEM41UU9V4) made a pull request body's stated cause the collector's rule and the
backlog-only heuristic a labelled fallback that never counts on its own; its AC1 still asks the heuristic to tell
#490 (`republication`) from #494 (a plain failure) from the diff, which #523 decided not to do. Whether a sharper
heuristic is wanted on top of the stated cause is the task's premise to settle before dispatch (a note in the task,
landed with this file); the stage report reads #523's collector as it is. T-MVG44YQFNNVZ, T-MVG44YUNBBCO,
T-MVG580GJALGW and T-MVG3L1RLO06J are local-suite flakes under load in other fixtures; with no unit running the
local suite they no longer cost the loop a publication, and T-MVG3L1RLO06J edits chain runtime files. The
legibility and routing candidates above are the next programs' material. Tasks minted while this program runs go
through `program mint-slot` and a later program.

## Planning inputs

Surveyed on 2026-10-21 at `main` cc922c5 (#525): 418 backlog records, 86 not DONE or WONTFIX, the seven members
included. `inputs_sha256`, computed over the sorted (id, depends_on, status) rows of the working tree as `program
rebase` computes it, is 96e7d061e717673895370b3343bea6aaf5d309143e9d743c48771673146dfa34 (before this pull
request's own mint). There was no open pull request, no live run and no unfinished program; `ops/batch_claims.mjs`
listed no claim; `kind --untagged` listed nothing; `map --json` had 17 edges and no cycle, none touching a member.
Headroom at planning (`orbit chain headroom --json`, 2026-10-21T08:56:42Z):

| Reading | Value | Resets |
|---|---|---|
| Claude 5h window | 30% | 2026-10-21T09:50:00Z |
| Claude 7d window | 31% | 2026-10-26T18:00:00Z |
| Codex 7d window | 8% | 2026-10-27T06:32:25Z |
| GitHub pool | 4794 of 5000 | 2026-10-21T09:20:57Z |
| CI | 0 queued, 0 in progress | |
| Memory, CPU | normal, 70% idle | |

`models.prefer` was null; no reading was unknown.

## Found work

BF-MVHW7IBMSAM0, minted in this pull request under yolo rule 5: the New program launch reused the spent id
2026-10-21-1 because `workspace()` (chain/program_brief.mjs) checks only the worktree and the branch, not the
program state dir or the landed program folder. It is intake, not a member: no program existed to grant a mint
slot at planning, and it is not admitted to this program.

## Landing note

`orbit chain program check` reads each lane plan from `origin/main`, so before this lands it reports `not landed`
for batches/p10-affected-loop/PLAN.md. `orbit chain program check batches/2026-10-21-2/PROGRAM.md --local` and
`orbit chain program supervise batches/2026-10-21-2/PROGRAM.md --dry-run` read the plan and the backlog records
from the working tree, so both ran in the planning worktree before the pull request (results in its body). The
planning worktree is `<worktrees>/program-2026-10-21-1`, not `program-2026-10-21-2`, for the reason under Found
work; the boundary worktree the runtime creates is `program-2026-10-21-2-boundary` and is unaffected.

## Decisions

Agent decision (2026-10-21, yolo): candidate 1, this program, is taken: one stage of seven units in the order above, Claude `claude-opus-5-5[1m]` units with the Claude supervisor and boundaries, `budget_usd` 100, `wall_clock_hours` 24, `agent_minutes` 60. Why: the brief says to follow `models.prefer` and read null as Claude (Claude 5h 30% resets 2026-10-21T09:50:00Z, 7d 31% resets 2026-10-26T18:00:00Z; Codex 7d 8% resets 2026-10-27T06:32:25Z; no reading unknown), and the seven members are the smallest set on the backlog that share one configuration and close the gaps the last report named. Alternatives: Codex `gpt-6.1-sol` units as the last three programs (rejected: the brief's rule reads a null preference as Claude and no reading here, unlike the turnaround program's, depends on the engine); the legibility candidate (rejected: two 3-point features with design latitude on the runtime the boundaries run, dispatch material); the routing ledger candidate (rejected: four large units with a registry refactor across metering, headroom and plan limits, the shape the next-steps plan says to dispatch).

Agent decision (2026-10-21, yolo): the program is planned as 2026-10-21-2 from the worktree Ops opened as program-2026-10-21-1. Why: id 2026-10-21-1 is a terminal program with a landed folder and a state dir, so `init` would refuse it, and the runtime binds the id to the state dir and the boundary worktree, neither of which the planning worktree's name affects. Alternatives: stop and report the collision without a program (rejected: the brief's mission is a plan, and the collision costs only a name); create a second worktree named program-2026-10-21-2 (rejected: the yolo rules confine the session to the worktree it was launched in, and the launch lock is on this one).

Agent decision (2026-10-21, yolo): CH-MVHVEQ9A9D2D runs last, units 1 to 3 add rows in the current form, and its unit line makes the installed reader's continued selection a condition with a product route as the exit. Why: the installed copy's ops/test_affected.mjs reads the extra map from each worktree in its current form, so a new form landing first would silently drop every extra row from units 2 to 6's `orbit test affected`, and one landing last unreadably would do the same to every dispatched unit until an `orbit update` the program cannot schedule. Alternatives: the extra map first, so the row units add in the new form (rejected: the installed reader would read none of their rows in-stage); last with only a statement of the gap, the first draft's line (rejected by the Socrates critique, finding 1: reporting a gap's length does not prevent it); leave CH-MVHVEQ9A9D2D out (rejected: it is the conflict the window counted four times on 2026-10-21, and under the condition it harms nothing).

Agent decision (2026-10-21, yolo): BF-MVHE11ZMV1D6, the first draft's unit 4, is left out, with a note landed in the task. Why: the Socrates critique (finding 2) pointed at #523, which landed on 2026-10-21 after the task was minted and made the stated cause the collector's rule with the heuristic a non-counting fallback; the task's AC1 asks the heuristic to decide #490 from #494 on its own, which is the design #523 chose against, so dispatching it needs the task's premise settled first. Alternatives: keep it with the criterion rewritten to #523's fallback (rejected: a planner may not change a task's criteria, and the rewrite is the product question itself); route it as product now (rejected: the yolo rules route only for the four tags, and this is a premise the task's own dispatch can settle from the note).

Agent decision (2026-10-21, yolo): BF-MVFC51L7AQ49 is left out of the stage. Why: its suggested fix edits `.github/workflows/test.yml`, and the stage keeps CI on one configuration so the window and the collector read one thing. Alternatives: include it with `.github/**` in the surfaces (rejected: a workflow change mid-stage is the neighbour-change condition under which both hosted flakes appeared); include it with the workflow edit forbidden (rejected: that changes the task's fix shape from the plan, which a planner may not do).

Agent decision (2026-10-21, yolo): the lane's surfaces name `tests/**`, `docs/**`, ops/test_affected.mjs, ops/agents.zsh, ops/ops_menu.zsh and lib/operator-help.mjs, and leave `.github/**`, the rest of ops/ and chain/** out; tests/helpers/ci-shard.mjs is checked by name in the stage report. Why: every member edits tests, three describe the maps in docs, two may change the reader, unit 6's two fix shapes each edit one zsh file (the Socrates critique, finding 4: the task's fake `claude` is its AC's detector, not the fix), and the grammar cannot exclude the shard helper from `tests/**` (finding 3), so a by-name check replaces the surface check for it. Alternatives: name the test files one by one (rejected: the units add fixtures and helpers whose names are theirs to choose); leave the zsh files out so unit 6's product edit shows as `surface-check.outside`, the first draft (rejected: the task's criterion cannot be met without one of them, so the signal would fire on every correct unit); add `ops/**` (rejected: no member needs it beyond the three files named).

Agent decision (2026-10-21, yolo): the found launcher defect is minted as BF-MVHW7IBMSAM0 in this pull request, with no mint slot. Why: yolo rule 5 mints found work in the session's own branch and lands it with the work, and `program mint-slot` needs a program that did not exist at planning. Alternatives: leave it as a note in this file (rejected: the next New program tab after a landed same-day program hits it again); route it to the operator (rejected: it is agent work with a one-line fix shape and a clear test).

Agent decision (2026-10-21, yolo): the standing decision is kept from program 2026-10-21-1 unchanged, with the note that its ops-ui half cannot apply to units 4 to 6. Why: both named flakes are still the ones the collector and the window saw, and the rule's precondition (the diff leaves the file alone) already excludes the units that edit it. Alternatives: drop the ops-ui half now that #490 landed (rejected: #496's teardown still produced #499's rerun after #490); widen it to every ops-ui red (rejected: units 4 to 6 are the ones changing that file, and their reds are theirs).

Agent decision (2026-10-21, yolo): Socrates (Codex reviewer, profile architect, one turn, 2026-10-21 09:18 UTC) made five findings on the first draft of this file with the plan and the member tasks beside it; batches/2026-10-21-2/PROGRAM.socrates-codex.md holds the critique and batches/2026-10-21-2/PROGRAM.socrates-dispositions.md one disposition per finding. All five are accepted into this file or the plan: unit 7's installed-reader condition (1), unit 4 dropped after reading #523's collector (2), the shard helper checked by name since `tests/**` contains it (3), unit 6's surfaces and line corrected because the fake `claude` is the detector (4), and the Why no longer attributes the three flake publications to the ops-ui units (5). Why: each finding was checked against tests/helpers/ci-evidence.mjs, backlog/archive/bf-mvhem41uu9v4.md, the surfaces grammar in docs/PROGRAM.md and the member tasks before it was accepted. Alternatives: a Claude reviewer (rejected: the brief asks for the other provider, and the planner is Claude); a second critique round (rejected: each change answers a finding directly, and the pull request review reads the result).
