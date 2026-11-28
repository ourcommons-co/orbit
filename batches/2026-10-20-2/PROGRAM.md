---
program_version: 1
program: 2026-10-20-2
title: "CI levers, the first program on the affected-test loop: the coverage map for the CI files, three workflow levers, the program.test split and its timing refresh, one unit at a time"
outcome: "The coverage-map change, the three workflow levers, the program.test split and its timing refresh land one unit at a time, and the stage report reads each unit's own pull request run against the 410 to 453 s ordinary ci-ok baseline as one observation, with the collector's table, publications by cause, the attempts-per-PR reading since EN-MV9GSKJYWB8L and whether the stage ran unattended through stage-end."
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
stages:
  - id: ci-levers
    title: "CI levers: the coverage map, scan/adopt/propagation once per job, shard 1's overhead, the macOS parallelism line, the program.test split, then the timing refresh"
    outcome: "Six units land one after another, each pull request's first run being the first observation of its lever, and the stage-end report reads those runs against the ordinary baseline beside the collector's table."
    lanes:
      - plan: batches/p8-ci-levers/PLAN.md
        surfaces: [".github/**", "tests/**", "docs/**", "backlog/**", "batches/p8-ci-levers/**"]
---

# Program 2026-10-20-2

Planned by RS-MVGJYZIKS0QZ on 2026-10-20: step 4 of the sequence for the compound path's steps 6 and 7
(docs/plans/validation-delivery/next-steps/PLAN.md, "Steps 6 and 7"), now that EN-MV9GSKJYWB8L (#470) has made the
pull request's `ci-ok` the suite-green evidence and the installed copy carries it. It is the first program on the
affected-test loop. One stage, one lane, six units. Each unit runs on Codex `gpt-6.1-sol`. The supervisor and
boundary sessions stay on Claude (`chain.supervisorModel`, `chain.programModel`), as in program 2026-10-20-1.
**This draft is not launched: the operator starts it** with `orbit chain program ready` and `init` once the
conditions below hold. `init` records the operator's consent to everything this file says, the standing decision
included.

## Launch conditions

Checked by the operator when the program starts:

- **T-MVG3L1VVIZOK is DONE.** A killed writer leaked `~/.cache/orbit/load-history.jsonl.lock` twice in two days,
  and the second leak held program 2026-10-20-1's lane for the operator (unit 8, 9 min 19 s). No unit here takes
  load samples, but pane renders and `orbit load check` still append to that history. The stage's one unmet
  criterion is an unattended run, so the known cause of its last hold must be gone first. At planning it is TODO.
- **BF-MVGDUK46QF5L is DONE.** A boundary that landed a hold on its own branch left the program worktree off its
  recorded branch, and every later launch failed silently (#471). At planning it is DONE in backlog/archive/.
- **EN-MV9GSKJYWB8L is DONE and the installed copy is updated.** The unit brief then runs `orbit test affected`
  and leaves suite-green to the pull request's `ci-ok`, so no unit runs the local full suite. At planning it is DONE
  (#470), and the installed copy has been at 7850e00 since 2026-10-20 10:25:52 UTC, with #470 and #471 in it.
  If T-MVG3L1VVIZOK's fix changes the runtime, the operator's `orbit update` after it lands is part of this
  condition, at an idle point before `init`.

## Start conditions

- **CI is idle.** `orbit chain headroom` warns `headroom-ci` at four queued-plus-running runs. Start with none, so
  the first unit's run is not queued behind other work.
- **No open pull request edits `.github/workflows/test.yml`, `tests/helpers/ci-shard.mjs` or
  `tests/fixtures/ci-timings.json`.** Every lever unit edits one of them; an open pull request on the other side
  costs a unit a `git merge origin/main` republication and mixes a second change into its lever's first run.
- **RS-MVFUHYLZKKV2's measurement run is not in flight.** The operator's one A4 run is made with CI idle, outside
  any program, before the stage starts or after it ends, and its branch is excluded from the collector's window
  (`--exclude`). It must not overlap a unit's pull request run, which it would slow and which would slow it.

## Why

The five CI-lever tasks came out of the gate study's cross-model critique (docs/research/gate-reachability.md and
its critique), each a small, estimated saving: 21 to 31 s off shard 1 and up to 31 s off macOS from running scan,
adopt and propagation once (CH-MVFUHYDFAKQ8); 15 to 25 s off the Ubuntu bound from weighting shard 1's fixed
overhead (CH-MVFUHYHNNFCR); 20 to 30 s off the worst-shard overshoot from splitting tests/program.test.mjs
(CH-MVFUHYQ30XDT); and the one number that decides whether macOS is CPU-bound or concurrency-limited
(CH-MVFUHYUBL1CI). They share `.github/workflows/test.yml` and `tests/helpers/ci-shard.mjs`, so they run one after
another whichever way they are dispatched. The approved sequence runs them as a program, not padded to ten, for the
stage record. Two things make this the right moment: EN-MV9GSKJYWB8L removed the local full suite, so a unit is a
targeted-test loop plus one CI run; and CH-MVGJES6CDW07 maps the CI files in the coverage map first, so that loop
selects tests/ci-workflow.test.mjs for them instead of nothing.

## Scope

The five members RS-MVGJYZIKS0QZ names, all TODO at planning, and the timing refresh it mints, one task per unit.
Each passes `ops/backlog_cli.mjs ready`. None is BLOCKED, operator-owned, claimed by a live run or held by an open
pull request: there was no open pull request and no live program at planning. Every open dependency is an earlier
unit of the same plan.

Stage `ci-levers`, `batches/p8-ci-levers/PLAN.md`, in order:

1. CH-MVGJES6CDW07 (1 point): map the workflow, the shard helper, the timing snapshot and the CI helpers in
   tests/fixtures/review-coverage.json, so the later units' `orbit test affected` selects their tests.
2. CH-MVFUHYDFAKQ8 (1): run scan, adopt and propagation once per CI job; it also updates the gate study's two
   whole-glob claim checks, as its task says.
3. CH-MVFUHYHNNFCR (1, depends on 2): weight shard 1's fixed overhead in the partition.
4. CH-MVFUHYUBL1CI (1, depends on 2): print macOS's parallelism and Node's default test concurrency.
5. CH-MVFUHYQ30XDT (2): split tests/program.test.mjs.
6. CH-MVGKI0G4ST0U (1, depends on 5), minted here: refresh the timing snapshot from unit 5's own ordinary run, so
   the split files stop taking the median fallback weight. It also measures the two files the current snapshot
   lacks (tests/ci-evidence.test.mjs and tests/ops-test-affected.test.mjs) and recomputes every ceiling, as
   CH-MVF6ODMFXRV3 did when a file was added.

Units 3 and 4 run in the task's order, though only 2 orders them: 3 changes the partition that 5 and 6 then feed,
so the partition's shape settles before the split.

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
| Unit: `agent_minutes`, CI fix rounds, BF-MVFC51PRDC2J reruns | 60, 2, 1 | none, 2 (yolo rule 4), none |

- **Stage `ci-levers`:** 6 of 6 units, USD 60.
- **Forecast, from program 2026-10-20-1's settled spend.** Codex units settle at USD 0 (token-only). That program
  settled about USD 11.5 for nine units: supervisors 2.48 over three runs, five discovery and route boundaries 6.75
  (about 1.35 each), the stage-end session about 2.3. For six units: one supervisor about USD 2, zero to three
  boundaries USD 0 to 4, the stage-end session USD 2.3 to 8 (this report gathers per-job timings from GitHub, so
  more than the last one). USD 4 to 14 in all. The appetite is the plan's foreseen bad path at every session's cap:
  two supervisors (a retry run's included) at USD 5, two re-plan boundaries and the stage-end session at USD 8, and
  three discovery boundaries at USD 8, USD 58, rounded to 60. Discovery boundaries have no count cap, so a fourth at
  its cap, or any session past its cap, is outside what the plan foresaw, and the breach is the operator's signal.
- **Wall clock.** Program 2026-10-20-1's unit cycles took 21 to 36 minutes (median 25), each with a 9-minute local
  suite. Without it, and with CI at about 7 minutes a run, 15 to 30 minutes a unit is expected, so 1.5 to 3 hours for
  the stage plus the stage-end session. The 24 hours cover a retry run and a morning release of a hold.
- **`agent_minutes` 60**, down from 90. The longest cycle observed was 36 minutes including a local suite; without
  it, two CI fix rounds (about 8 minutes each) still fit with 20 minutes to spare.

## Standing decision

One decision, kept from program 2026-10-20-1 as RS-MVGJYZIKS0QZ asks. It is the operator's, recorded here so
`init` records consent to it. The program applies it as written and never extends it.

1. **BF-MVFC51PRDC2J, if it recurs on CI.** If a unit's CI attempt fails only on tests/ops-backlog.test.mjs `view
   writes nothing` as that task records it, and the unit's diff leaves that file alone, the agent reruns the failed
   jobs once (`gh run rerun <run> --failed`) as a known-flake rerun and records one more attempt by cause, a flaky
   retry. It writes the run, the job and the path the assertion printed in the pull request body, and the stage-end
   session adds that note to BF-MVFC51PRDC2J in its own pull request. The rerun is not a CI fix round. That task is
   operator-origin, so this is not found work and not a mid-program re-plan.

Program 2026-10-20-1's other two standing decisions do not carry over. Its known-flake stop (decision 1) excused a
red local full suite, and no unit runs one now (EN-MV9GSKJYWB8L), so it has nothing to apply to. Its configuration
freeze (decision 3) is the opposite of this program's purpose: each unit changes the CI configuration on purpose.

## The stage report

The stage-end boundary session writes it into the program state directory. It carries:

- **The collector's table over the program's runs and the ten before them.** The session runs `node
  tests/helpers/ci-evidence.mjs --last <N> --json` from its boundary worktree, with `--exclude` for
  RS-MVFUHYLZKKV2's branch if that run has been made, raising N until ten ordinary runs created before the first
  unit's first pull request run appear. `--last` counts the newest ordinary runs repository-wide, so the session
  names both cohorts by run id rather than by count: the **baseline**, those ten runs; and the **program**, every
  ordinary run of the six units' pull requests. Any other ordinary run created during the stage (an operator's pull
  request) is listed apart, in neither cohort. The report checks both cohorts are complete (ten baseline runs, one
  first attempt per unit) and prints a table for each, with first-attempt `ci-ok` p50 and p90, flaky reds, and
  dependency-edge and job-close delays over 60 s. The program's runs are one configuration each, not one sample.
- **Per unit, one observation of its lever.** From attempt 1 of the unit's first pull request run, pinned
  (`gh api repos/<owner>/<repo>/actions/runs/<run>/attempts/1/jobs`, since a rerun replaces the latest attempt's
  jobs): first-attempt `ci-ok` seconds; which test job finished last and by how many seconds; shard 1's
  whole-job seconds against shards 2 and 3; and the macOS job's seconds. Each is read against the 410 to 453 s
  ordinary `ci-ok` baseline (docs/research/gate-reachability.md) as one observation of the configuration that unit
  produced, **never as a measured effect**: one shared-runner run cannot separate a lever from runner variance.
  Unit 4's row adds the macOS parallelism line its job printed; unit 6's adds its refreshed partition's predicted
  shard totals beside the source run's observed ones.
- **CI publications per pull request, by cause.** Fix round, flaky retry, evidence or closure commit, main
  integration, provenance rejection. Each unit's "CI attempts" list is checked against GitHub's runs for its pull
  request and the `ci_attempts` code computes on `unit-end`.
- **The 1.35 attempts-per-PR reading** over the accepted implementation units since the installed copy took
  EN-MV9GSKJYWB8L (2026-10-20 10:25:52 UTC), dispatched or programmed, as docs/BATCH.md says to select it: the
  accepted cohort from unit records and merged pull requests, reconciled with the collector's full publication
  lists, cancellations kept separate. The report states the cohort's size; under ten it is a running count, not the
  rule's window.
- **Whether the stage ran unattended** from `stage-start` through `stage-end`, the stage-end write included. The
  session reports what the record shows: the program log's `held`, `boundary-*`, `health`, `wake` and
  `intervention` events, and the operator's pull requests, merges and reruns in that interval. A clean record shows
  no *recorded* operator action; it cannot show that nobody removed a lock or edited a file by hand
  (docs/PROGRAM.md, section 11: zero recorded interventions is not zero operator actions). So the report states the
  criterion as "no recorded operator action, operator attestation pending", and it is met only when the operator
  confirms at review that they took no other action in the interval; without that, it is unproved. The operator logs
  any action taken during the stage with `orbit chain program intervene`, so the record stays complete. This is the
  restated gate's one criterion program 2026-10-20-1 did not meet: its lane hold took the operator's release.
- **Boundary holds and their cause**, with the time each held, and any BF-MVFC51PRDC2J notes the session adds.

## Surfaces

With one lane and one stage, the surfaces are a prediction measured by `surface-check`, not a disjointness
constraint. `.github/**` (the workflow), `tests/**` (the shard helper, the timing reporter and snapshot, the
coverage map, the workflow, inventory and affected-test cases, and the split files, whose names unit 5 chooses),
`docs/**` (docs/BATCH.md, the gate study's claim checks, docs/REVIEW.md if the split renames a covering test),
`backlog/**`, and the plan folder for the cursor. `ops/**`, `chain/**`, `plugin/**`, `lib/**`, `bin/orbit` and
`package.json` stay out: no member names them, and unit 1's acceptance line keeps `orbit test affected`'s reader
unchanged, so an edit there would show as `surface-check.outside`.

## Operator update points

None during the stage. Every member is CI configuration or a test file, which each pull request's CI and the next
unit's worktree read from `main`; nothing changes the installed copy's runtime. Unit 1's map is read from the
worktree by the installed `orbit test affected` (ops/test_affected.mjs), which is why its acceptance line keeps the
entries in that file rather than a second map. An `orbit update` mid-stage would change the runtime under a running
supervisor.

## Open risks

- **A lever that breaks CI on main.** Units 2 to 4 change the workflow. Each merges only on a green `ci-ok`, but a
  change that passes on its pull request and fails on main's push (for example a step that behaves differently on
  `push`) leaves main red, and the next unit's pre-flight stops on `base-red`. Units 2 to 4 also keep every job id,
  the test job's name pattern and `ci-ok`'s `needs` unchanged, so the ruleset, verified reuse and the collector
  read the runs as before.
- **The split's first run is unbalanced on purpose.** Until unit 6 lands, the split files take the median
  fallback weight, so unit 5's own run and unit 6's may show a worse shard balance than unit 4's. The report reads
  them as that configuration, not as the split's effect; unit 6's run is the first on the refreshed partition.
- **Unit 3's overhead rests on few runs.** Only unit 2's own pull request run (and any ordinary run after it) has
  the new step layout. The acceptance line makes the record say so; unit 6 states the source run's shard 1 overhead
  beside it, a second observation.
- **The affected-test loop is new in a program.** A unit's local evidence is now its targeted tests and the plan's
  checks, so a regression elsewhere first shows on CI and costs a fix round. Unit 1 lands first so the CI files at
  least select their own tests. The report's publications by cause show how often that happened.
- **The unattended criterion.** Any hold (a route, an `external` stop, a stage-end write that holds) loses it for
  this stage, though the table and the per-unit observations stand. T-MVG3L1VVIZOK's launch condition removes the
  last hold's known cause; BF-MVGDUK46QF5L removes the silent launch failure that a held boundary caused.
- **One supervisor for six units.** Its forecast is about USD 2 of its USD 5 allowance. If it exits on budget, the
  run ends `supervisor-exited`, and the playbook retries the remaining units in a new run.

## Out of scope

Everything else open on the backlog. RS-MVFUHYLZKKV2 is the operator's one A4 measurement run, made with CI idle
outside any program and excluded from the collector's window. BF-MVGE7RU9ONX8, BF-MVGE7S0GG0PX and the other
fixture tasks go to a later program. A4 itself, a fourth shard and larger runners are decided after this stage, on
measured data. Tasks minted while this program runs go through `program mint-slot` and a later program.

## Planning inputs

Surveyed on 2026-10-20 at `main` f474046: 369 backlog rows, 85 not DONE, before this draft's mint.
`inputs_sha256`, computed over the sorted (id, depends_on, status) rows as `program rebase` computes it, is
af64781501f9d1629b0a87a5eb8e24ab46cb10c3cef2e470762b252e3c99f9b2. There was no open pull request and no live
program. Headroom at planning (`orbit chain headroom --json`):

| Reading | Value | Resets |
|---|---|---|
| Claude 5h window | 7% | 2026-10-20T13:50:00Z |
| Claude 7d window | 13% | 2026-10-26T18:00:00Z |
| Codex 7d window | 2% | 2026-10-27T06:32:25Z |
| GitHub pool | 4882 of 5000 | |
| CI | 1 queued, 0 in progress | |
| Memory, CPU | normal, 87% idle | |

## Landing note

`orbit chain program check` reads each lane plan from `origin/main`, so before this lands it reports
`not landed` for batches/p8-ci-levers/PLAN.md. The local forms read the plans from the working tree but the backlog
records from `origin/main`, so in this checkout both `orbit chain program check batches/2026-10-20-2/PROGRAM.md
--local` and `orbit chain program supervise batches/2026-10-20-2/PROGRAM.md --dry-run` stop on
`CH-MVGKI0G4ST0U: missing ledger record`: the sixth member is minted in this pull request. Found work
BF-MVGL13KIYLQA fixes that. The draft was therefore checked in a scratch clone of the branch whose
`refs/remotes/origin/main` points at the branch head, which changes no shared ref: there `program check` (landed and
`--local`) reported the program valid and inside the grant, and the dry run ended `program-complete`, one stage, one
run and six units accepted. `orbit chain plan-check batches/p8-ci-levers/PLAN.md` reported the plan inside the
standing grant. After the draft lands, the operator runs `program check`, `program ready` and `init` on the merged
tree, where the records are landed.

## Decisions

Agent decision (2026-10-20, yolo): one stage of six units in one lane, in the task's order. Why: the members share the workflow and the shard helper, units 3 and 4 depend on 2 and unit 6 on 5, and the grant pins one lane, so a second stage would only add a stage-end boundary and report between units the lane runs in order anyway. Alternatives: two stages split after the workflow levers (rejected: a mid-program stage-end session, about USD 2.3, and a second chance to hold, for no ordering the plan lacks); unit 4 before unit 3 (rejected: 3 settles the partition that 5 and 6 feed, and 4 is independent of both).

Agent decision (2026-10-20, yolo): Codex `gpt-6.1-sol` for the units, Claude for the supervisor and boundaries, with `models.prefer` null. Why: RS-MVGJYZIKS0QZ asks for program 2026-10-20-1's engine unless the planner finds a reason to change it, and the readings give none: Codex 7d at 2% (resets 2026-10-27T06:32:25Z), Claude 5h at 7% and 7d at 13% (resets 2026-10-26T18:00:00Z); program 2026-10-20-1's Codex units were accepted first time in seven of eight. Alternatives: Claude units, the documented default when `models.prefer` is null (rejected: the operator's task names the engine, and Claude's windows carry the supervisor and boundaries); a mixed lane (rejected: one plan has one engine, and two stages for it is the rejected split above).

Agent decision (2026-10-20, yolo): `budget_usd` 60, `boundary_usd` 8, `supervisor_usd` 5, `wall_clock_hours` 24, `unattended_mints` 50, `ask_usd_per_question` 0.5, re-plan cycles 2 with cooldown 1, and per unit `agent_minutes` 60. Why: program 2026-10-20-1 settled about USD 11.5 for nine units, so six forecast USD 4 to 14; 60 is the plan's foreseen bad path with every session at its cap (two supervisors, two re-plans, the stage-end and three discovery boundaries, USD 58, after the Socrates critique found the first draft's 40 mixed caps with forecasts), so a breach signals something unforeseen. Without the local suite a unit's cycle should be 15 to 30 minutes, so 60 agent minutes leave room for two CI fix rounds. Alternatives: program 2026-10-20-1's 75, 36 hours and 90 minutes (rejected: sized for nine units each with a local suite); 20 and 12 hours (rejected: one retry run and a re-plan would breach it on a healthy stage, and an overnight hold would outlast 12 hours).

Agent decision (2026-10-20, yolo): only program 2026-10-20-1's standing decision 2 carries over, and its note on BF-MVFC51PRDC2J moves from a commit in the unit's pull request to the pull request body, which the stage-end session copies into the task. Why: RS-MVGJYZIKS0QZ keeps decision 2 and says decision 1 has nothing to apply to; a note committed after the rerun would be one more CI publication (an evidence commit) on the very pull request the attempts reading counts. Alternatives: the note committed in the unit's pull request as before (rejected: an extra publication by cause for a note); no note at all (rejected: the task says a note on the task).

Agent decision (2026-10-20, yolo): no configuration freeze, and the lane's surfaces name `.github/**` and `tests/**` whole while `ops/**` and the other runtime roots stay out. Why: every unit changes the CI configuration on purpose, the split's file names are unit 5's to choose, and the one runtime change a unit might make (a second coverage map in ops/test_affected.mjs) would need an `orbit update` mid-stage, which the surfaces then flag. Alternatives: name the test files one by one as program 2026-10-20-1 did (rejected: that served a freeze this program does not have, and the split's new files would show as mismatches); add `ops/**` (rejected: no member names it, and it would hide the one edit worth seeing).

Agent decision (2026-10-20, yolo): unit 1 keeps the new entries in tests/fixtures/review-coverage.json rather than a second map, as an acceptance line. Why: the installed copy's `orbit test affected` reads that file from the worktree (ops/test_affected.mjs), so the later units select their tests at once; a second map needs a code change the installed copy only gets from an `orbit update`, which the program never runs mid-stage. The task offers both forms, so the line chooses between them and changes no criterion. Alternatives: leave the choice to the agent (rejected: the second form would leave units 2 to 6 selecting nothing, the task's own reason for running first); an operator update point after unit 1 (rejected: an update under a running supervisor, and an operator action that loses the unattended criterion).

Agent decision (2026-10-20, yolo): per-unit job timings for the stage report are gathered by the stage-end session from GitHub, not written by each unit. Why: the collector and `gh run view --json jobs` give the same numbers from the first attempt, and asking each unit for them adds agent time and invites an evidence commit, the publication cause the attempts reading counts. Alternatives: a timing list in each pull request body (rejected: duplicate work the report must check against GitHub anyway); per-unit commits of a timing file (rejected: one more publication per unit).

Agent decision (2026-10-20, yolo): the timing-refresh task CH-MVGKI0G4ST0U is a refactor of one point that recomputes every ceiling and keeps a file the source run did not measure on Ubuntu at its current row. Why: the split adds measured files, and tests/ci-timings-budget.test.mjs rejects a file without a ceiling record, as CH-MVF6ODMFXRV3 met; and if CH-MVFUHYDFAKQ8 leaves scan, adopt and propagation as named steps only, the Ubuntu shards print no `CI_TIMING` rows for them. Alternatives: keep the existing ceilings and add only the new files' (rejected: docs/BATCH.md changes ceilings as one recomputed record with a fresh reason); drop rows for unmeasured files (rejected: the snapshot and the ceilings both expect one row per current file).

Agent decision (2026-10-20, yolo): Socrates (Codex reviewer, profile architect, one turn, 2026-10-20 11:08 UTC) made five findings on this file; batches/2026-10-20-2/PROGRAM.socrates-codex.md holds the critique and batches/2026-10-20-2/PROGRAM.socrates-dispositions.md one disposition per finding. All five are accepted into this file or the plan: the appetite's arithmetic, unit 2's exactly-once count beside the isolated performance steps, attempt 1 pinned for the per-unit timings, the collector's cohorts named by run id, and the unattended reading made "no recorded operator action" until the operator attests. Alternatives: a Claude reviewer (rejected: the task asks for a cross-provider critique, and the planner is Claude); a second critique round (rejected: each change answers a finding directly, and the pull request review reads the result).
