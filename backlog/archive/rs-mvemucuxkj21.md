---
id: RS-MVEMUCUXKJ21
title: Plan the fixture-reliability program once the stage-end report fix lands
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 2
depends_on:
  - BF-MV99IN272TUE
  - CH-MVEN9TDHONJA
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: a program draft under batches/ (its PROGRAM.md and stage plans) takes the open fixture and terminal-mode tasks named in this file's body that are still TODO when it is planned, orders units that share a test file one after another, stays inside batches/PROGRAM-GRANT.md and the standing grant, and has its Socrates critique and dispositions beside it. Its PROGRAM.md states the launch conditions: BF-MV99IN272TUE, CH-MVEN9TDHONJA and BF-MVEMUCI6SKGA are DONE when it starts. It is checked with `orbit chain program check` and a local `program supervise --dry-run`, and is not launched: the operator starts it. Every task id it names exists in backlog/ or backlog/archive/. The check proves the files exist, the launch conditions are named and the ids resolve; the substance is reviewed in the pull request."
    check:
      command: "d=$(grep -l 'RS-MVEMUCUXKJ21' batches/*/PROGRAM.md | head -1 | xargs dirname) && test -n \"$d\" && ls $d/*socrates* >/dev/null && grep -q 'BF-MVEMUCI6SKGA' $d/PROGRAM.md && grep -q 'BF-MV99IN272TUE' $d/PROGRAM.md && for id in $(grep -ohE '\\b(BF|T|CH)-[A-Z0-9]{12}\\b' $d/*.md | sort -u); do n=$(echo $id | tr A-Z a-z).md; test -f backlog/$n || test -f backlog/archive/$n || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Phase 2 of docs/plans/validation-delivery/next-steps/PLAN.md: the remaining local-suite reliability work runs as a
program instead of one hand dispatch per task. A program removes routine per-task dispatch; flake stops, holds and
routes still need the operator, and attended effort was not measured in the manual window, so how much attention it
saves is an expectation. It is planned once the program boundary can record its own stage-end report
(BF-MV99IN272TUE) and the timing snapshot is refreshed (CH-MVEN9TDHONJA), so the program runs on one balanced
validation configuration.

**Launch conditions** (checked when the operator starts it, named in its PROGRAM.md): BF-MV99IN272TUE,
CH-MVEN9TDHONJA and BF-MVEMUCI6SKGA are DONE. The last matters because a program's units move main under each
other's open pull requests, and until it lands such a proof can be rejected and fall back to a full main run.

**Members** (take those still TODO when planning; check claims and dependencies then; as of 2026-10-20
BF-MVDFWPHUUV2J landed in #432 and BF-MVD9FJJZGLYK in #419):
- First unit: CH-MVFXPHQSKJDS, the CI evidence collector, so the stage's end session can print the restated gate's
  ten-run table into the stage report. It shares no file with the fixture units.
- Fired in this effort's local full suites: T-MV46V1SL0M3S (pgrep exit 3, #411's attempt 07) and BF-MV8253FXXRAX
  (file-opener window, #412's attempt 08).
- Found by source review, not yet observed failing: BF-MVBQBCTS9FW7, BF-MVC2RIQE4V7R, BF-MVC2RIVBAL7X.
- Negative-path hygiene, seen in a controlled probe: BF-MVCBI89SXSQ7. A terminal-mode product defect in three Ops
  pickers, found by analogy: T-MVCBNBORMWYQ. Found since: BF-MVEPBTQN4A6M (drain the PTY master in the pty-run and
  ops-ui harness teardowns).

Put the ones that fired first and the tests/ops-ui.test.mjs units last. Shared files to serialise:
tests/ops-ui.test.mjs (BF-MVC2RIQE4V7R, T-MVCBNBORMWYQ, BF-MVEPBTQN4A6M), tests/ops-load.test.mjs (BF-MVC2RIVBAL7X).

**This is the qualifying stage under the restated gate (2026-10-20).** The earlier "not the qualification stage"
rested on five minutes, which the gate no longer names (EN-MV9GSKJYWB8L's decision of 2026-10-20). Qualification
reads the ten most recent ordinary first-attempt runs on the configuration from any source; this program is their
expected supplier, not the sole one, so a hold at a boundary cannot sink the evidence. What the stage uniquely gives is
the first live run of the program loop since 2026-10-16 (including #423's stage-end write under yolo), attempts
computed by code, and the per-unit local-suite record below, which cannot be collected once EN-MV9GSKJYWB8L lands. The
plan states the program's finite limits explicitly, inside the grants, rather than borrowing the manual validation
effort's uncapped policy.

**Record for later** (in the program's report, not as extra runs): per unit, each local full suite's outcome, the
failing test's owner and the load the slot's records show for it (the plan's hypothesis that the local flakes are
contention-driven is consistent with the evidence, not proven); publications per pull request by cause (fix round,
evidence or closure commit, main integration, provenance rejection); boundary holds and their cause.

## Manager notes (2026-10-20)

From the approved sequence for steps 6 and 7 (docs/plans/validation-delivery/next-steps/PLAN.md, "Steps 6 and 7").
The draft's PROGRAM.md carries each of these, so `program init` records the operator's consent to them:

- **Start conditions**, beside the launch conditions: BF-MVFD49CS3MT6 merged (three members edit
  tests/ops-ui.test.mjs; an open pull request on both sides costs one a `git merge origin/main` republication, which
  counts as an attempt), and CI idle (`headroom-ci` warns at four queued-plus-running runs).
- **A standing decision line for known-flake stops**: a unit whose local full suite fails only on a test another open
  task owns records the command, revision, failing test, log and task, and proceeds on its green `ci-ok` run; nothing
  else changes (docs/research/overlap-local-suite.md's rule stands for every other red). The agent brief already makes
  the pull request's CI the covered evidence for a suite-green criterion, so the ruling weakens no criterion.
- **BF-MVFC51PRDC2J, if it recurs in a unit's run**: a known-flake rerun, one more attempt recorded by cause, and a
  note on the task naming the path its assertion now prints. It is an operator-origin task, so not found work, and
  not a mid-program re-plan.
- **The configuration freeze as a tripwire**: `.github/**` and `tests/helpers/ci-shard.mjs` stay out of every lane
  surface, so a unit touching them shows in `surface-check.outside`; no workflow, shard-helper or timing-snapshot
  change merges while the stage runs (the operator's discipline for operator pull requests).
- **Engine and budget**: Codex for units, Claude for the supervisor and boundaries, as program 2026-10-15-1; budget
  boundaries at the observed USD 2.4 to 2.8 per accepted unit (docs/research/delivery-baseline.md), not that
  program's 0.79, since fixture units are discovery-heavy and each `found` launches a boundary. One lane.
- **What the stage report must carry**: the collector's ten-run table, per unit the local full suite's outcome and the
  failing test's owner, publications per pull request by cause, boundary holds and their cause, and the caveat that a
  one-lane overnight program is the most favourable CI sample (one run at a time, off-peak), unlike the daytime
  dispatches after EN-MV9GSKJYWB8L.
- **Stage-end is the first live run of #423's fix under yolo**; `supervise --dry-run` uses stubs. A hold there costs a
  morning release, not the evidence.

## Tests that prove it

- `orbit chain program check` on the draft, and a local `program supervise --dry-run` (the check reads lane plans
  from origin/main, so before landing use the documented local form).
- A Socrates critique of the draft, cross-provider, with dispositions beside it.

Agent decision (2026-10-19, yolo): one program for the remaining fixture tasks after BF-MV99IN272TUE, rather than nine manual dispatches or a program now. Why: each is one to three points, routine dispatch was operator effort in the manual window, and a program before the boundary fix repeats the hand-done stage-end holds (10 h 6 min of program 2026-10-15-1's 22 h 12 min). Alternatives: dispatch each by hand (rejected: a supervised dispatch per task); launch a program now (rejected: every stage boundary would hold for the operator until BF-MV99IN272TUE lands).
Agent decision (2026-10-19, yolo): name BF-MVEMUCI6SKGA as a launch condition in the program draft rather than a dependency of this planning task, after the plan's Socrates critique. Why: planning can proceed while the provenance fix is in review, and the launch is where overlapping pull requests start to depend on it. Alternatives: make it a dependency of this task (rejected: lengthens the chain for work that does not need it yet); leave it implicit (rejected: the critique found the plan's prose and this task's dependencies disagreed).
Agent decision (2026-10-20, yolo): this program is the qualifying stage under the restated gate, and qualification reads the ten most recent ordinary first-attempt runs from any source, with the program as their expected supplier. Why: the "not the qualification stage" line rested on five minutes, withdrawn on 2026-10-20 with the operator's approval of the manager's plan; decoupling the reading from the program keeps a boundary hold from sinking the evidence. Alternatives: qualify on the program's runs alone (rejected: the delay criterion depends on GitHub-side scheduling the program cannot control); skip the program and qualify on dispatched units (rejected: loses the first live run of the program loop since 2026-10-16 and the per-unit local-suite record, uncollectable once EN-MV9GSKJYWB8L lands).
Agent decision (2026-10-20, yolo): CH-MVFXPHQSKJDS, the CI evidence collector, is the program's first unit rather than a dispatch before it. Why: it shares no file with the fixture units, the stage report needs its table, and a dispatch would be a third unit in flight on the local slot. Alternatives: dispatch it now (rejected: a third local full suite queued behind the two step-1 dispatches); leave the reading to the end-stage session by hand (rejected: the gate study's data was hand-collected once already, and the 1.35 window needs the same reading weekly).
Agent decision (2026-10-20, yolo): the draft is program 2026-10-20-1 with one stage, batches/p7-fixtures/PLAN.md, of nine units in the order collector, fired, source-review, ops-ui, with no `scope.paths` so each unit waits for its predecessor's merge. Why: one lane runs them in order either way, a single stage puts the first live stage-end write after the last unit, and strict serialisation keeps one local suite and one CI run in flight for the record and the CI sample. Alternatives: two stages split at the ops-ui units (rejected: a mid-program stage-end hold would stop the ops-ui units overnight); `scope.paths` so independent units pipeline (rejected: two units in flight contend for the slot and CI, confounding the contention hypothesis).
Agent decision (2026-10-20, yolo): standing decision 1 is recorded as an exception the operator consents to at `init`, narrowed after the Socrates critique to a failure matching the owner's recorded symptom in a test file the unit's diff leaves unchanged. Why: chain/briefs/AGENT.md and BACKLOG-UNIT.md make the local full suite the suite-green evidence, so the manager note's "the brief already makes CI the covered evidence" is not what the brief says, and ownership alone does not show the red is the known flake. Alternatives: carry the note's wording as written (rejected: it states a rule the brief does not have, and lets a unit's own regression in a flaky test pass); drop the decision (rejected: the operator approved it, and without it every owned flake stops a unit).
Agent decision (2026-10-20, yolo): the stage counts as the gate's unattended stage only through `stage-end`, and unit 1 carries two extra acceptance lines (a job-close delay from run 39280507122, and a per-PR attempts reading), both after the Socrates critique. Why: the stage-end write is the step that held program 2026-10-15-1, and the task's delay rule and ten-run window miss the one observed stall and the 1.35 rule's per-PR window. Alternatives: end the interval at the last `unit-accepted` (rejected: narrows the operator's gate without approval); edit CH-MVFXPHQSKJDS's criteria (rejected: a task's criteria are the operator's, and a plan line reaches the unit).
