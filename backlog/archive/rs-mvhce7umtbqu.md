---
id: RS-MVHCE7UMTBQU
title: "Plan the unit-turnaround program: cut the gap from ci-ok to the next unit's start in the chain loop"
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 2
depends_on: [BF-MVGL13KIYLQA]
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: a program draft under batches/ (its PROGRAM.md and one stage plan) whose units are the turnaround units this planning unit mints (below), one lane, one after another, inside batches/PROGRAM-GRANT.md and the standing grant, with its Socrates critique and dispositions beside it. Its PROGRAM.md states the launch conditions (BF-MVGL13KIYLQA DONE and the installed copy at or past #490, CI idle, no program live), which parts of the loop each unit's change reaches during the stage and which only after the next `orbit update`, and what the stage report carries (below). It is checked with `orbit chain program check` (`--local` before landing) and a local `program supervise --dry-run`, and is not launched: the operator starts it. Every task id it names exists in backlog/ or backlog/archive/."
    check:
      command: "d=$(grep -l 'RS-MVHCE7UMTBQU' batches/*/PROGRAM.md | head -1 | xargs dirname) && test -n \"$d\" && ls $d/*socrates* >/dev/null && grep -q 'BF-MVGL13KIYLQA' $d/PROGRAM.md && grep -q 'orbit update' $d/PROGRAM.md && for id in $(grep -ohE '\\b(BF|T|CH|RS|EN|NF)-[A-Z0-9]{12}\\b' $d/*.md | sort -u); do n=$(echo $id | tr A-Z a-z).md; test -f backlog/$n || test -f backlog/archive/$n || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The next program after the compound path's step 4 (docs/plans/validation-delivery/next-steps/PLAN.md, "Steps 6 and
7", result). Program 2026-10-20-2's six units spent 20 % of the stage, about 4 minutes per unit, between a pull
request's `ci-ok` and the next unit's `unit-start` (docs/plans/validation-delivery/next-steps/unit-cycle-2026-10-20-2.md):
up to 75 s before the agent's next poll saw green, about 50 s writing the final-head evidence into the PR body before
`unit-end`, about 45 s of handover, acceptance and launch bookkeeping, about 30 s of agent boot, and about 50 s of the
new agent's backlog refresh. That is Orbit's own code and briefs, it costs no runner minutes, and halving it saves
about what the whole macOS lever would (macos-options.md, deferred). A program, not dispatches: many small units on
one configuration, and the record wanted is a stage-level before-and-after reading.

**The 1.35 attempts-per-PR rule became readable on 2026-10-20 at 23:40Z:** 12 publications over the ten accepted
implementation units since the installed copy took EN-MV9GSKJYWB8L (#473, #477–#482, #488, #489, #490), **1.20**, under
1.35, with one flaky retry (#490's, on BF-MVHBIAXJUL0X) and one fix round (#482's, on BF-MVGQ727RULME, now fixed). The
affected-test loop stays.

**Members: none exist yet; this planning unit mints them** in its own branch, which is why it depends on
BF-MVGL13KIYLQA: until that lands, `program check --local` and `supervise --dry-run` read the backlog from
`origin/main` and fail on members minted in the plan's own pull request (the last planner needed a scratch clone).
Candidate units, each with its phase in the unit-cycle note and its expected saving per unit; the planner gives each
testable criteria, keeps or drops it, and orders them:

1. **The measurement first:** a `turnaround` reading in the stage report, per unit: `ci-ok` completed to `unit-end`,
   `unit-end` to `agent-launched`, `agent-launched` to `agent-start`, `agent-start` to `unit-start`, from the run log
   and GitHub, with program 2026-10-20-2 as the baseline (the note's table). Where it lives (the program boundary's
   report tooling, or chain/briefs/PROGRAM.md's report section) decides whether it reads within this stage or only in
   the next program.
2. **Seeing green sooner:** chain/briefs/AGENT.md:196 waits with `--interval 60`, and with required checks the agent
   queues auto-merge and polls for `MERGED` (AGENT.md:208); the Codex units polled `gh run view` every 60 to 75 s.
   A shorter interval, or the supervisor watching the run and telling the agent. Saving 0 to 45 s. The account's one
   GitHub API pool (AGENT.md:196's reason for 60 s) bounds this.
3. **The evidence write after the handover:** the `gh pr edit --body-file` of final-head evidence runs between green
   and `unit-end`. Move it after `handover-ready`, or let the boundary record it from the run it already verifies at
   `unit-accepted` (`ci: success`, `merge_sha`). Saving about 50 s. docs/BATCH.md's rule stays: CI evidence in the PR
   body, no evidence-only commit.
4. **Launching the successor sooner:** `unit-end` to `agent-launched` was about 45 s (`handover-written`,
   `handover-ready`, the agent's exit and `agent-usage`, the program's `unit-accepted`, then launch). Find what waits
   on what in chain/run.mjs and chain/program.mjs and shorten it without two agents in flight. Saving up to 30 s.
5. **The backlog refresh:** AGENT.md step 3 (readiness per scope task, then `backlog-refreshed`) took about 50 s per
   unit. Have the supervisor compute it between units and hand it in the launch prompt or handover, or batch the
   readiness calls. Saving about 40 s.
6. **Agent boot** (about 30 s, chain/launch-agent.sh): measure only, unless the planner finds a cheap cut.

Target: the turnaround from about 240 s to about 120 s per unit. Not members: the macOS options (macos-options.md,
deferred until CI is again the largest wait); BF-MVHBIAXJUL0X, BF-MVGE7RU9ONX8 and the other fixture flakes (a later
fixture program); BF-MVGL13KIYLQA (the prerequisite, dispatched first).

**What each unit reaches during the stage, to establish before ordering.** Unit agents work in worktrees cut from
`main` and read the briefs through the run's root (chain/program.mjs:404 runs the supervisor with `cwd: root`), so a
brief change on `main` can reach the units after it; the supervisor, the boundaries and `orbit chain` itself run from
the installed copy, which `orbit update` refreshes only at an idle point, never under a live program. So a code
change in chain/ lands during the stage but is observed by the next program, after the operator's `orbit update`;
a brief change may be observed by the following units. The planner states which is which per unit in PROGRAM.md,
orders in-stage-observable units early, and says what the stage report can read itself and what the next program
reads. Where an answer needs the run's root pinned down, say so rather than guess.

**Different from program 2026-10-20-2.** The units change the loop the program runs on, so each unit's own cycle is
the last one on the old loop and the following units' cycles are the first observations of its change, where it
reaches them; the report reads them as one observation each against the baseline, never as a measured effect. No
configuration freeze on CI, but `.github/**` and tests/helpers/ci-shard.mjs stay outside every lane surface so a unit
that touches CI shows in `surface-check.outside`. Keep standing decision 2 (BF-MVFC51PRDC2J, if it recurs on CI: one
known-flake rerun, recorded by cause, a note on the task) and add BF-MVHBIAXJUL0X to it on the same terms.

**The stage report carries:** the `turnaround` reading per unit, by phase, against the baseline; the collector's table
over the program's runs and the ten before it (`node tests/helpers/ci-evidence.mjs --last 10`); CI publications per
pull request by cause; the rolling attempts-per-PR count over the accepted units since EN-MV9GSKJYWB8L (12 over 10 at
this task's minting); whether the stage ran unattended from `stage-start` through `program-stop` (log and operator
attestation, as program 2026-10-20-2 recorded it); and, for each unit, whether its change was observable in-stage.

## Tests that prove it

- AC1's command: the draft exists with its critique, names the prerequisite and the `orbit update` reach, and every id
  resolves. The substance is reviewed in the pull request.

## Outcome (2026-10-21)

Program draft batches/2026-10-21-1/PROGRAM.md with stage plan batches/p9-turnaround/PLAN.md, five units in one
lane: EN-MVHE446NTQ2U (the turnaround reading), CH-MVHE44B5PLFQ (the close-out in one shell), CH-MVHE44FJD8NV
(the unit start in one shell), CH-MVHE44JZ54HR (the 30-second merge poll), EN-MVHE44OFXYJS (the boundary inside
the launch), all minted here; Socrates critique and dispositions beside the program file. Checked with
`orbit chain program check --local` (valid, inside the grant) and `program supervise --dry-run`
(`program-complete`, five units accepted) in this worktree, since BF-MVGL13KIYLQA (#494) is landed and installed.
Not launched: the operator starts it.

## Agent decisions

Agent decision (2026-10-21, yolo): one stage of five units, Codex `gpt-6.1-sol` units with the Claude supervisor and boundaries, `budget_usd` 60, `wall_clock_hours` 24, `agent_minutes` 60, the configuration program 2026-10-20-2 ran on. Why: the turnaround is read against that program's baseline, so the same engine and limits keep the comparison honest; `models.prefer` was null (Claude 5h 7%, 7d 19%; Codex 7d 3%). Alternatives: Claude units, the brief's reading of a null preference (rejected: a different engine's turn latency confounds the before-and-after reading); two stages, briefs then code (rejected: an extra stage-end boundary for one unit).
Agent decision (2026-10-21, yolo): candidate 3 and the agent-side part of candidate 4 are one brief unit (close-out in one shell, handover drafted during the CI wait), candidate 5 is reframed as the unit start in one shell, the supervisor-side part of 4 is a chain-code unit placed last, candidate 6 is measure-only, and the supervisor-watches-and-tells and supervisor-computes-readiness forms are dropped. Why: the run log shows the phases are model turns, not the commands the task names; the supervisor has no channel into the agent but the run log, read only at the gate; and work moved after `handover-ready` saves nothing while the successor waits for the predecessor's pid. Alternatives: the boundary records the evidence from `unit-accepted` (rejected: installed-copy code, observed next program only, and the body still needs a writer); launch the successor on `handover-ready` (rejected: two agents in flight, and the program settles the agent at its exit).
Agent decision (2026-10-21, yolo): the turnaround reading is a script (chain/turnaround.mjs) the stage-end session runs by path after merging the base into its boundary worktree, with a PROGRAM.md brief line for the next program, not a field of `orbit chain program report`. Why: the report command runs from the installed copy and would read only next program; a script in the tree reads in this stage. Alternatives: extend `program status --json` metrics (rejected: installed-copy code); a hand computation in the stage report (rejected: the next program needs it again).
Agent decision (2026-10-21, yolo): lane surfaces name `chain/**`, `docs/**`, `tests/fixtures/**` and the test files the units edit by name, with `backlog/**` shared and `tests/helpers/**` and `.github/**` left out. Why: the surface grammar is a path or `path/**`, so `tests/**` would cover tests/helpers/ci-shard.mjs, which the task wants outside every lane surface. Alternatives: `tests/**` whole (rejected: hides a CI edit); only the two new test files (rejected: four units edit tests/batch-briefs.test.mjs and would wait on a boundary session).
Agent decision (2026-10-21, yolo): the standing decision keeps BF-MVFC51PRDC2J's one known-flake rerun and adds BF-MVHBIAXJUL0X on the same terms, the note in the pull request body copied to the task by the stage-end session. Why: the task asks for it, and #490 took the one flaky retry in the attempts count on that assertion. Alternatives: fix BF-MVHBIAXJUL0X as a member (rejected: a fixture task for the later fixture program); no rerun for it (rejected: a known flake would cost a unit a stop and the stage its unattended run).
Agent decision (2026-10-21, yolo): Socrates (Codex, profile architect, one turn, 2026-10-21 00:55 UTC) made six findings; all six are accepted into the member tasks, the plan and the program file, with one disposition per finding in batches/2026-10-21-1/PROGRAM.socrates-dispositions.md. Why: each finding was checked against chain/run.mjs, chain/headroom.mjs and the run log and held. Alternatives: a Claude reviewer (rejected: the program brief asks for the other provider); a second critique round (rejected: each change answers a finding directly, and the pull request review reads the result).
