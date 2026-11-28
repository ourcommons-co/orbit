---
program_version: 1
program: 2026-10-20-1
title: "Fixture reliability, the qualifying stage: the CI evidence collector, then the local-suite fixture fixes one unit at a time, on the frozen CI configuration"
outcome: "The CI evidence collector and the remaining local-suite fixture fixes are landed one unit at a time on one frozen CI configuration, and the stage report carries the collector's ten-run table, each unit's local full suites with the failing test's owner, publications per pull request by cause and the boundary holds, so the operator can read the restated gate for EN-MV9GSKJYWB8L."
limits:
  lanes: 1
  budget_usd: 75
  supervisor_usd: 5
  boundary_usd: 8
  wall_clock_hours: 36
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 0.5
stages:
  - id: fixtures
    title: "Fixtures: the CI evidence collector, the two fixtures that fired locally, the source-review and negative-path fixes, then the three tests/ops-ui.test.mjs units"
    outcome: "Nine units land one after another on the frozen configuration, each pull request recording its local full suites and CI attempts by cause, and the stage-end report prints the collector's ten-run table beside that record."
    lanes:
      - plan: batches/p7-fixtures/PLAN.md
        surfaces: ["chain/**", "ops/**", "docs/**", "backlog/**", "batches/p7-fixtures/**", "tests/ci-evidence.test.mjs", "tests/helpers/ci-evidence.mjs", "tests/fixtures/ci-evidence/**", "tests/run.test.mjs", "tests/program-dry-launch.test.mjs", "tests/ops-open-file.test.mjs", "tests/ops-worktrees.test.mjs", "tests/ops-tooling.test.mjs", "tests/helpers/reader-clock.mjs", "tests/ops-load.test.mjs", "tests/design-map.test.mjs", "tests/helpers/resident-cleanup.mjs", "tests/helpers/pty-run.py", "tests/helpers/backlog-view-pty.py", "tests/helpers/open-view-fixture.mjs", "tests/ops-ui.test.mjs", "tests/ops-backlog.test.mjs", "tests/fixtures/review-coverage.json"]
---

# Program 2026-10-20-1

Planned by RS-MVEMUCUXKJ21 on 2026-10-20: phase 2 of docs/plans/validation-delivery/next-steps/PLAN.md, step 2 of
its sequence for steps 6 and 7. It runs the remaining local-suite reliability work as a program instead of one hand
dispatch per task. One stage, one lane, nine units. Each unit runs on Codex `gpt-6.1-sol`. The supervisor and
boundary sessions stay on Claude (`chain.supervisorModel`, `chain.programModel`), as in program 2026-10-15-1.
**This draft is not launched: the operator starts it** with `orbit chain program ready` and `init` once the
conditions below hold. `init` records the operator's consent to everything this file says, the standing decisions
included.

## Launch conditions

Checked by the operator when the program starts:

- **BF-MV99IN272TUE is DONE.** The boundary session can write its own stage-end report into the program state
  directory under yolo (#423). Without it, every stage boundary holds for the operator. Program 2026-10-15-1
  lost 10 h 6 min of its 22 h 12 min to those holds.
- **CH-MVEN9TDHONJA is DONE.** The timing snapshot is refreshed, so the stage runs on one balanced validation
  configuration.
- **BF-MVEMUCI6SKGA is DONE.** The tested-tree record takes its base from the checked-out merge, so a main that
  moved under an open pull request no longer rejects a verified proof and falls back to a full main run. This
  program's units do not overlap one another (the plan's "Strictly one unit at a time"), but operator pull
  requests and main pushes can still move main under a unit's open pull request.

At planning (2026-10-20, `main` efdc9dd) all three are DONE in backlog/archive/, and the installed copy is at
efdc9dd with #423, #420 and #444 in it.

## Start conditions

Beside the launch conditions, from the approved sequence for steps 6 and 7:

- **BF-MVFD49CS3MT6 has merged.** Three members edit tests/ops-ui.test.mjs. An open pull request on both sides
  costs one of them a `git merge origin/main` republication, which counts as an attempt. At planning it is TODO.
- **CI is idle.** `orbit chain headroom` warns `headroom-ci` at four queued-plus-running runs. Start with none,
  so the stage's first runs are not queued behind other work.

## Why

The local full suite (9 to 15 minutes plus the slot queue) is the largest term in a change's wall time, not the
7-minute CI run. The remaining fixture tasks are each one to three points. Dispatching them by hand made routine
dispatch the operator's effort in the manual window. A program removes that routine dispatch. Flake stops, holds
and routes still need the operator. Attended effort was not measured in the manual window, so how much attention
the program saves is an expectation, not a measurement. Orbit's grant pins one lane, so the program's value is the
removed dispatch and the record it produces, not parallelism.

## Scope

The members named in RS-MVEMUCUXKJ21 that are still TODO at planning, one task per unit. Each passes
`ops/backlog_cli.mjs ready`. None is BLOCKED, operator-owned, claimed by a live run or held by an open pull
request: there was no open pull request and no live program at planning. BF-MVDFWPHUUV2J (#432) and
BF-MVD9FJJZGLYK (#419) had already landed. No member depends on another, and none depends on an open task.

Stage `fixtures`, `batches/p7-fixtures/PLAN.md`, in order:

1. CH-MVFXPHQSKJDS (2 points), the CI evidence collector, so the stage's end session can print the restated
   gate's ten-run table into the stage report. It shares no file with the fixture units.
2. T-MV46V1SL0M3S (3), pgrep exit 3 in the launcher guard fixture. It fired in #411's attempt 07.
3. BF-MV8253FXXRAX (1), the file-opener window. It fired in #412's attempt 08.
4. BF-MVBQBCTS9FW7 (1), the WORKTREES hold-age clock. Found by source review.
5. BF-MVC2RIVBAL7X (1), the heavy-slot wait-notice holder age, the only member on tests/ops-load.test.mjs. Found
   by source review.
6. BF-MVCBI89SXSQ7 (1), negative-path hygiene in the resident fixture, seen in a controlled probe.
7. BF-MVEPBTQN4A6M (1), draining the PTY master in the pty-run and ops-ui harness teardowns.
8. BF-MVC2RIQE4V7R (1), the phase-progress clock. Found by source review.
9. T-MVCBNBORMWYQ (2), the terminal-mode defect in three Ops pickers, found by analogy.

The three tests/ops-ui.test.mjs units (7 to 9) come last and run one after another. BF-MVEPBTQN4A6M leads them,
so a later ops-ui unit that hits its harness deadline gets the harness's report rather than a bare spawn timeout.
T-MVCBNBORMWYQ is last: it is the largest of the three and changes product code, so a re-plan or a time cap drops
it first.

## Appetite

The program's finite limits, inside batches/PROGRAM-GRANT.md and the standing grant. They replace the manual
validation effort's uncapped policy (docs/plans/validation-delivery/RUNBOOK.md) for this program only.

| Limit | Value | Grant ceiling |
|---|---|---|
| `limits.budget_usd` | 75 | 400 |
| `limits.boundary_usd` | 8 | 10 |
| `limits.supervisor_usd` | 5 | 5 |
| `limits.wall_clock_hours` | 36 | 72 |
| `limits.lanes` | 1 | 1 |
| `limits.replan_cycles_per_stage`, cooldown | 2, 1 unit | 2, at least 1 |
| `limits.unattended_mints` | 50 | 50 |
| `limits.ask_usd_per_question` | 0.5 | 1 |
| Run: `unit_cap`, `wall_clock_hours`, `budget_usd_per_agent` | 10, 24, 50 | 10, 24, 50 |
| Unit: `agent_minutes`, CI fix rounds, BF-MVFC51PRDC2J reruns | 90, 2, 1 | none, 2 (yolo rule 4), none |

- **Stage `fixtures`:** 9 of 9 units, USD 75.
- **Forecast.** Codex units settle at USD 0 (token-only). Boundaries are budgeted at the observed USD 2.4 to 2.8 per
  accepted unit (docs/research/delivery-baseline.md), not program 2026-10-15-1's 1.09. Fixture units are
  discovery-heavy, and each `found` launches a boundary. Nine units cost USD 22 to 25. The one supervisor costs
  about USD 3: program 2026-10-15-1's ran USD 0.29 to 0.31 a unit. The stage-end session is at most USD 8, and up to
  two re-plan boundaries are at most USD 16. The whole forecast is USD 33 to 52, and 75 covers it with one retry run.
  If the forecast breaches at the start, the brief holds and routes the appetite.
- **Wall clock.** Program 2026-10-15-1's units took 38 to 53 minutes on average. Fixture units add investigation and
  a local full suite, so 50 to 80 minutes each is expected: 7.5 to 12 hours for the stage, one overnight run. The 36
  hours cover a retry run of the remaining units and a morning release of a stage-end hold.

## Standing decisions

Three decisions from the approved sequence for steps 6 and 7 (2026-10-20). They are the operator's, recorded here
so `init` records consent to them. The program applies them as written and never extends them.

1. **A known-flake stop.** A unit whose local full suite fails only on tests another open task owns records the
   command, revision, failing test, log and owning task, and proceeds on its green `ci-ok` run. The owning task is
   an open backlog task whose body names the failing test. The plan lists the owners known at planning. Ownership
   is not cause, so the plan narrows the rule: the failure must match the owner's recorded symptom (the same test
   and assertion), and the unit's diff must not change the failing test's file. Otherwise the red could be the
   unit's own regression in a flaky test, and the ordinary rule applies. Nothing else changes. docs/research/overlap-local-suite.md's rule stands for every other red: a red is a failed local
   run, with no blind retry and no hosted substitution. This is an exception, not a reading of the existing brief.
   chain/briefs/AGENT.md (section 3, step 1) makes the local full suite the unit's suite-green evidence, and CI
   repeats it. This decision lets the pull request's `ci-ok` run, which runs the same suite on the final head, stand
   in for that one local run when every failure is another open task's. The plan carries the rule as an acceptance
   line of every unit, so the agent reads it with its goal. Each boundary that starts a retry run also logs it as a
   run `decision`, since a new run's first handover carries only the previous run's decisions.
2. **BF-MVFC51PRDC2J, if it recurs in a unit's run.** The agent reruns the failed jobs once as a known-flake rerun,
   and records one more attempt by cause. It also adds a note to BF-MVFC51PRDC2J naming the path the assertion now
   prints. That task is operator-origin, so this is not found work and not a mid-program re-plan.
3. **The configuration freeze, as a tripwire.** `.github/**`, `tests/helpers/ci-shard.mjs` and the timing
   snapshot `tests/fixtures/ci-timings.json` stay out of the lane's surfaces, with the snapshot's readers
   `tests/helpers/ci-timings.mjs` and `tests/helpers/ci-timings-budget.mjs`. A unit that touches one shows in
   `surface-check.outside`, and the plan tells each unit to stop and route instead. No workflow, shard-helper or
   timing-snapshot change merges while the stage runs. That covers the operator's own pull requests, as the
   operator's discipline. The surfaces name `tests/fixtures/ci-evidence/**` and `tests/fixtures/review-coverage.json`
   rather than `tests/fixtures/**` for that reason.

## The stage report

The stage-end boundary session writes it into the program state directory (BF-MV99IN272TUE's fix). It carries:

- **The collector's ten-run table.** The session runs `node tests/helpers/ci-evidence.mjs --last 10` from its
  boundary worktree, which is cut from the merged base, so it holds the collector unit 1 landed. Add `--exclude` for
  any measurement branch. The table gives first-attempt `ci-ok` p50 and p90, flaky reds, and dependency-edge
  delays over 60 s with their class. The session prints the table and its JSON.
- **Per unit, each local full suite.** The outcome, the failing test's owner (an open task, the unit's own task, or
  unowned), and the load the slot's records show for it. The load comes from `~/.cache/orbit/load-slot/events.jsonl`
  (acquisitions, releases and queue waits) and `~/.cache/orbit/load-history.jsonl` over the suite's start-to-end
  window from the pull request's "Local suites" list. `orbit load run` records slot events but no load samples.
  Samples come from `orbit load check` and pane renders, so the plan has each unit take a reading just before and
  just after each local suite. The report states the load at those two points and marks the interval between them
  unknown unless other samples fall inside it. The plan's hypothesis is that the local flakes are contention-driven.
  The evidence is consistent with it but does not prove it, and the report says so.
- **Publications per pull request, by cause.** Fix round, flaky retry, evidence or closure commit, main
  integration, provenance rejection. The agent's "CI attempts" list is checked against GitHub's runs for the pull
  request and the `ci_attempts` code computes on `unit-end`.
- **Boundary holds and their cause**, from the program log (`held`, `boundary-*`, `health`), with the time each
  held.
- **The sample caveat.** A one-lane overnight program is the most favourable CI sample: one run at a time,
  off-peak. The daytime dispatches after EN-MV9GSKJYWB8L will not look like it.

## Qualification

This is the qualifying stage under the restated gate (EN-MV9GSKJYWB8L's decision of 2026-10-20). The earlier "not
the qualification stage" rested on five minutes, which the gate no longer names. Qualification reads the ten most
recent ordinary first-attempt runs on the configuration, from any source. This program is their expected supplier,
not the only one, so a hold at a boundary cannot sink the evidence.

What the stage alone gives is the gate's "one unattended program stage on the configuration". It also gives the
first live run of the program loop since 2026-10-16, including #423's stage-end write under yolo, attempts computed
by code, and the per-unit local-suite record, which cannot be collected once EN-MV9GSKJYWB8L lands. The plan reads
the stage as unattended only when no operator action falls between `stage-start` and `stage-end`, the stage-end
write included, since that write is what cost program 2026-10-15-1 its 10 hours of holds. If the stage-end write
holds for the operator, the stage does not meet the gate's unattended-stage criterion unless the operator decides
otherwise at release. The ten-run reading does not depend on it.

`supervise --dry-run` uses stubs, so the stage-end write runs live for the first time here. A hold there costs a
morning release and the unattended-stage criterion, not the ten-run evidence.

## Surfaces

With one lane and one stage, the surfaces are a prediction measured by `surface-check`, not a disjointness
constraint. They are the module unions the tasks name: `chain/**` (the launcher guard: chain/launch-agent.sh and
chain/dry-agent.mjs), `ops/**` (open_file, clean_view, load, progress.sh, the three picker callers in agents.zsh and
ops_menu.zsh, and their producers), `docs/**`, `backlog/**` and the plan folder for the cursor. Tests are named
file by file, not as `tests/**`, so the frozen files stay outside (standing decision 3). The list is the test files
and helpers each task names, the review-coverage map a new ops/ file needs, and the nearby process probe
T-MV46V1SL0M3S asks to check (tests/program-dry-launch.test.mjs). `plugin/**`, `lib/**` and `bin/orbit` are left
out: no member names them.

## Operator update points

None during the stage. The installed copy already has every runtime fix the program relies on. The collector is a
test helper the boundary worktree reads from the merged base. An `orbit update` mid-stage would change the runtime
under a running supervisor. After the stage, step 3 of the sequence is the next update point: the operator reviews
the table, releases EN-MV9GSKJYWB8L and runs `orbit update` at an idle point.

## Open risks

- **The known-flake rule is new in a program.** A unit that misreads it could proceed past an unowned red, or stop
  on an owned one. The boundary reads the "Local suites" list on every accepted unit, and the stage report lists
  every red with its owner, so a misreading shows.
- **The ops-ui units may still fire the old flake.** BF-MVFD49CS3MT6's fix must hold. If its case fails again in an
  ops-ui unit, the task is DONE, so the case has no open owner: it is an unowned red, and the ordinary rule applies.
- **One supervisor for nine units.** Its forecast is about USD 3 of its USD 5 allowance. If it exits on budget, the
  run ends `supervisor-exited`, and the playbook retries the remaining units in a new run.
- **The gate's own sample.** A hold or a stop before the ninth unit still leaves the ten-run reading to other
  sources. The "unattended stage" criterion then waits for a stage that completes, and so does a stage whose
  stage-end write holds.
- **The collector's definitions.** The Socrates critique found that the task's dependency-edge rule misses the one
  stall observed so far, which happened inside a job's close, and that a ten-run window is not the 1.35 rule's
  per-PR window. The plan adds an acceptance line for each to unit 1. The table is only as good as that unit's
  pull request, which the boundary that accepts it reads.

## Out of scope

Everything else open on the backlog. BF-MVFD49CS3MT6 is a start condition dispatched before the program, not a
member. RS-MV6CIQ15LUIL (the cost of a flake) is research and not a fixture fix. EN-MV9GSKJYWB8L waits on the
operator's release after this stage. The five CI-lever units come in the first program after it. Tasks minted while
this program runs go through `program mint-slot` and a later program. `.orbit/config.json`, the workflows and the
shard partition do not change during the program.

## Planning inputs

Surveyed on 2026-10-20 at `main` efdc9dd: 355 backlog rows, 83 not DONE. `inputs_sha256`, computed over the sorted
(id, depends_on, status) rows as `program rebase` computes it, is
e3c546c1d5e0507aefa9540b5b45e033b80edb6803840222b50e8050906014ca. There was no open pull request and no live program.
Headroom at planning (`orbit chain headroom --json`):

| Reading | Value | Resets |
|---|---|---|
| Claude 5h window | 15% | 2026-10-20T03:50:00Z |
| Claude 7d window | 6% | 2026-10-26T18:00:00Z |
| Codex 7d window | 33% | 2026-10-25T00:09:42Z |
| GitHub pool | 4838 of 5000 | |
| CI | 0 queued, 0 in progress | |
| Memory, CPU | normal, 73% idle | |

## Landing note

`orbit chain program check` reads each lane plan from `origin/main`, so before this lands it reports
`not landed` for batches/p7-fixtures/PLAN.md. The draft was checked with the local form,
`orbit chain program check batches/2026-10-20-1/PROGRAM.md --local`, with `orbit chain plan-check
batches/p7-fixtures/PLAN.md`, and with `orbit chain program supervise batches/2026-10-20-1/PROGRAM.md --dry-run`,
which reads local plans. The local check reported the program valid and inside the grant, and plan-check reported the
plan inside the standing grant. The dry run ended `program-complete`: one stage, one run and nine units accepted.
After the draft lands, the operator runs `program check`, `program ready` and `init` on the merged tree.

## Decisions

Agent decision (2026-10-20, yolo): one stage of nine units, not two stages split at the ops-ui units. Why: one lane runs every unit in order either way, and with one stage the stage-end hold comes after the last unit. That hold is the first live run of #423's write under yolo, and there it costs a morning release, not the stage's remaining units overnight. The supervisor forecast for nine units, about USD 3, sits inside its USD 5 allowance. Alternatives: two stages, the ops-ui units second (rejected: a mid-program stage-end hold would stop the ops-ui units overnight, for no ordering the plan does not already give); a stage per shared file (rejected: three boundaries and three reports for the same order, at about USD 2.6 a boundary).

Agent decision (2026-10-20, yolo): no unit has `scope.paths`, so the queued-handover gate falls back to the lane's surfaces and every successor waits for its predecessor's merge. Why: the per-unit local-suite record and the stage's CI sample need one local full suite and one pull request CI run at a time, and the three ops-ui units must not overlap. Alternatives: `scope.paths` per unit so independent units pipeline (rejected: two units in flight contend for the local slot and CI, confounding the contention hypothesis the record tests); `scope.paths` on the ops-ui units only (rejected: still lets the rest overlap, for at most minutes saved a unit).

Agent decision (2026-10-20, yolo): `budget_usd` 75, `boundary_usd` 8, `supervisor_usd` 5, `wall_clock_hours` 36, `unattended_mints` 50, `ask_usd_per_question` 0.5, re-plan cycles 2 with cooldown 1, and per unit `agent_minutes` 90. Why: the manager note's USD 2.4 to 2.8 per accepted unit plus the supervisor, the stage-end session and two re-plan boundaries forecast USD 33 to 52, and 75 is the high forecast with one retry run. A budget well above that would never raise the forecast exception, which is the operator's signal. The 36 hours cover a 7.5 to 12 hour stage, a retry and a morning release. 50 mints is the grant's maximum, which the operator widened so agents do not skip follow-up work, and the budget bounds what minting costs. Alternatives: 120 and 48 hours, as program 2026-10-15-1 (rejected: that was fifteen units, and an appetite twice the forecast never signals); 40 and 24 hours (rejected: two discovery boundaries and a retry run would breach it on a healthy stage).

Agent decision (2026-10-20, yolo): the known-flake decision and the configuration freeze are acceptance lines of every unit, beside the standard three, and the plan asks each pull request for a "Local suites" list and a "CI attempts" list. Why: the acceptance list is what the agent restates when it acks the unit, so it is the one plan text certain to reach it, and the lists are the per-unit record the stage report needs, which no event carries today. Alternatives: the plan body only (rejected: the unit brief is chain/briefs/BACKLOG-UNIT.md, so nothing makes the agent read the plan body); a run `decision` only (rejected: start is dispatched in code with no boundary session to log it before unit 1).

Agent decision (2026-10-20, yolo): standing decision 1 is recorded as an exception the operator consents to at `init`, not as a reading of the agent brief. Why: the manager note says the agent brief already makes the pull request's CI the covered evidence for a suite-green criterion, but chain/briefs/AGENT.md (section 3, step 1) and chain/briefs/BACKLOG-UNIT.md (step 5) make the local full suite that evidence, and docs/research/overlap-local-suite.md says CI green cannot excuse local red. The grant says a program never weakens an acceptance criterion, so the consent has to be the operator's and visible. Alternatives: carry the note's wording as written (rejected: it states a rule the brief does not have); drop the decision (rejected: the operator approved it, and without it every owned flake stops a unit, as on program 2026-10-13-1).

Agent decision (2026-10-20, yolo): the freeze also keeps `tests/helpers/ci-timings.mjs`, `tests/helpers/ci-timings-budget.mjs` and `tests/fixtures/ci-timings.json` out of the surfaces, beside the note's `.github/**` and `tests/helpers/ci-shard.mjs`. Why: the note forbids any timing-snapshot change while the stage runs, and the snapshot and its readers decide the shard partition as the shard helper does. Alternatives: only the two paths the note names (rejected: a snapshot change would pass the tripwire silently); `tests/**` with the frozen files caught by review (rejected: the surface grammar has no exclusion, so `tests/**` contains them and the tripwire could not fire).

Agent decision (2026-10-20, yolo): T-MV46V1SL0M3S keeps only the standard acceptance lines, not program 2026-10-13-1's extra line pinning pgrep under two locales. Why: the task says to find the actual cause before changing the fixture or launcher, and that line assumed the cause is the locale. Alternatives: keep the line (rejected: it presumes a diagnosis the task forbids guessing); add a line for the stderr capture (rejected: the task's AC1 already requires a regression for the discovered cause).

Agent decision (2026-10-20, yolo): standing decision 1 is narrowed to a failure that matches the owning task's recorded symptom in a test file the unit's diff leaves unchanged, after the Socrates critique. Why: an open task naming a test proves who owns the flake, not that this failure is the flake, and a unit can break a flaky test for real; the narrowing only shrinks the operator's exception, so every other red keeps the brief's rule. Alternatives: the note's rule as written (rejected: it would let a unit's own regression in a known-flaky test pass on hosted green); require a second local run of the failing test (rejected: a blind retry is what docs/research/overlap-local-suite.md forbids, and it measures the flake rather than the cause).

Agent decision (2026-10-20, yolo): the stage counts as the gate's unattended program stage only through `stage-end`, the stage-end write included, after the Socrates critique. Why: the stage-end write is the step that held program 2026-10-15-1 for 10 h 6 min and the step #423 fixes, so a reading that stops at the last `unit-accepted` would qualify a stage that still needed the operator to finish. Alternatives: end the interval at the last `unit-accepted` (rejected: it narrows the operator's gate without the operator's approval); leave the reading to the operator unstated (rejected: the task asks the plan to say what the stage supplies).

Agent decision (2026-10-20, yolo): unit 1 gains two acceptance lines, a job-close delay with a fixture from run 39280507122 and a per-PR attempts reading or a docs line saying where that reading comes from, after the Socrates critique. Why: the task's dependency-edge rule misses the only stall observed so far, and its docs criterion names the 1.35 attempts-per-PR window that a ten-run table does not compute; a plan may add acceptance lines to a unit (program 2026-10-13-1 did) but never change a task's criterion. Alternatives: change CH-MVFXPHQSKJDS's criteria in this pull request (rejected: a task's criteria are the operator's, and the unit reads the plan anyway); mint a follow-up task (rejected: the stage report needs the stall in the table this stage prints, not in a later program).

Agent decision (2026-10-20, yolo): Socrates (Codex reviewer, profile architect, one turn, 2026-10-20 01:03 UTC) made six findings on this file; batches/2026-10-20-1/PROGRAM.socrates-codex.md holds the critique and batches/2026-10-20-1/PROGRAM.socrates-dispositions.md one disposition per finding. Five are accepted into the plan or this file, and one (the collector's presence-only docs check) is left to the boundary that accepts unit 1, since a program never changes a task's criterion. Alternatives: a Claude reviewer (rejected: the task asks for a cross-provider critique, and the planner is Claude); a second critique round (rejected: each change answers a finding directly, and the pull request review reads the result).
