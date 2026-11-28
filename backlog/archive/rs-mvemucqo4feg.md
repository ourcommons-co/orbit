---
id: RS-MVEMUCQO4FEG
title: Measure whether the five-minute PR gate is reachable after in-process program tests, and put macOS placement and runner capacity to the operator with numbers
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 2
depends_on:
  - CH-MVEMUCE0J54R
  - CH-MVEN9TDHONJA
  - EN-MVEUZHA0NGL4
  - CH-MVEUZHEKMQSH
  - CH-MVF6ODMFXRV3
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/gate-reachability.md exists with the sections Measured floor, What bounds ci-ok, Projections, Decisions for the operator and Repository claim checks. Measured floor uses at least three ordinary full-suite pull request runs on the configuration after EN-MVEUZHA0NGL4, CH-MVEUZHEKMQSH and the timing refresh CH-MVF6ODMFXRV3 have all landed (run ids named, none run to measure), with each Ubuntu shard's and macOS's functional and whole-job seconds, run-created to ci-ok, and the longest files per job. Projections are labelled estimates. Every run id, path and line it cites exists, and each claim about the workflow is paired with a grep of the file it describes. The check proves the headings exist; the substance is reviewed in the pull request."
    check:
      command: "f=docs/research/gate-reachability.md; test -f $f && for s in 'Measured floor' 'What bounds ci-ok' 'Projections' 'Decisions for the operator' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The bounded zoom-out chosen by docs/plans/validation-delivery/next-steps/PLAN.md: answer, from ordinary runs after
the first suite-shape change, whether the release gate EN-MV9GSKJYWB8L waits on (one program stage with full-suite
pull request ci-ok under five minutes, no stalls, platform coverage intact) is reachable on the current runners and
placement, before any further option is minted or any capacity is considered.

**Why this is a question now.** No observed configuration met five minutes, and the landed-C3 durations suggest none
would without a change to the suite or its placement. These are observations across changing revisions, not an
invariant lower bound, so the hypothesis to test is "five minutes is out of reach with macOS on pull requests":
- `ci-ok` needs `test-macos` on pull requests (.github/workflows/test.yml, `ci-ok: needs: [..., test, test-macos]`),
  and macOS's functional step took 371 to 472 s in the C3 runs (docs/research/validation-after-optimisation.md,
  delivery table).
- Ubuntu shard 1 holds tests/program-check.test.mjs, 301 to 311 s by itself in runs 39031089836, 39100992661 and
  39104053210 (JSON `per_file_samples`).
- Each Ubuntu shard's per-file sum roughly equals its functional wall time. That is consistent with Node's
  documented `--test-concurrency` default of `os.availableParallelism() - 1`, one file at a time on the 2-vCPU runner
  whose `CI_SHARD` line prints parallelism 2. It is an explanation to confirm from logs, not a measurement.

**Start when** at least three ordinary full-suite pull request runs exist after EN-MVEUZHA0NGL4 (cheaper dry
runs), CH-MVEUZHEKMQSH (three Ubuntu shards) and CH-MVF6ODMFXRV3 (the timing refresh that rebalances the shards on
post-#431 durations) have landed, so the floor measured is the reshaped, balanced Linux suite's.
Any ordinary unit supplies them; the fixture-reliability program is no longer needed for this. Do not run a suite or
benchmark to make them. (Reassessed 2026-10-19 after A1's decision point; see the plan's Reassessment section.)

**What to write.**
1. Measured floor and What bounds ci-ok: per job, which one finished last and by how much, on each run.
2. Projections: arithmetic on those runs for option A3 (narrow chain-isolation) and A4 (`--test-concurrency=2` on
   the Ubuntu shards), each labelled an estimate, with the run-to-run spread beside it, per platform. A5 is already
   minted (CH-MVEUZHEKMQSH) and measured, not projected. A4 changes only the Ubuntu shards. A3 also shortens the macOS
   job, which runs the whole suite
   (tests/chain-isolation.test.mjs took 69 to 82 s of macOS's per-file sum in the recorded runs, JSON `per_file_samples`), so estimate its
   macOS effect too, through macOS's observed overlap rather than one-for-one.
3. Decisions for the operator, each with a recommendation and deciding none of them: macOS placement (the 6b trial
   on pull requests, or post-submit with verified reuse; include the cost the trial removed, the next unit's wait on
   main's macOS run, about 7.5 to 8 minutes before #400, and whether the next unit's base gate could accept Linux
   green with macOS pending), larger hosted runners (option E), whether the gate's wording should name the platform
   that bounds it, and whether option B stays deferred.
4. Mint, as found work through the backlog CLI, only the A3/A4 options the projection shows can bring the bounding
   job under the gate. Mint A4 only once hosted CI has gone ten ordinary full runs without a flaky red, since it
   brings concurrent file scheduling (the condition the local flakes fail under) into CI.

Agent decision (2026-10-19, yolo): wait for the timing refresh CH-MVF6ODMFXRV3 as well. Why: #431 halved program.test, which the partition still weighs at its old duration, so runs before the refresh measure an imbalance rather than the floor. Alternatives: measure now and project a rebalance (rejected: after A1 the plan refreshed before measuring, and a projection is weaker than runs); count runs from #431 (rejected: same imbalance).

Agent decision (2026-10-19, yolo): after A1's decision point, start this task after A2's technical half and three shards land, rather than after the fixture-reliability program. Why: A1 showed the critical path is program.test's dry runs and the shard count, so the floor worth measuring is the reshaped one, and ordinary units supply the runs sooner than a program. Alternatives: start now on post-refresh runs (rejected: it would measure a floor two minted changes are about to move); keep waiting for the fixture program (rejected: that program no longer gates speed).

**Also record**, for the qualification launch plan, each of these runs' publications per pull request split by
cause (hosted fix round, evidence or closure commit, main integration, provenance rejection), as
docs/plans/validation-delivery/next-steps/PLAN.md found the 1.70 latest-ten figure to be all green publications.

## Tests that prove it

- Repository claim checks: a grep for each claim about the workflow or runner paired with a grep of the file it
  describes (for example the `ci-ok` needs line), so the report and the workflow cannot drift apart.
- The suite, with tests/scan.test.mjs, keeps the report free of project names and paths.

Agent decision (2026-10-19, yolo): one research task after A1 and the snapshot refresh decides which suite-shape options get minted, rather than minting A3, A4 and A5 now. Why: their value depends on the measured floor after A1, and A4 interacts with the open fixture flakes. Alternatives: mint all three now (rejected: commits effort before the floor is known and invites running A4 before the contention fixtures are fixed); skip the analysis and go straight to qualification (rejected: no observed configuration met five minutes, and every observed macOS job alone exceeded it).

## Result (2026-10-20)

docs/research/gate-reachability.md, with its data in docs/research/gate-reachability.json: the first three ordinary full-suite pull request runs after EN-MVEUZHA0NGL4,
CH-MVEUZHEKMQSH and CH-MVF6ODMFXRV3 had landed (39268647848 for #440, 39272705714 for #441, 39275670375 for #442),
none run to measure. Five minutes is not reachable in the current configuration in either macOS placement; by
estimate only, it becomes possible with macOS after merge plus A4 or a fourth Ubuntu shard. macOS bounds `ci-ok`
on every run. The four decisions carry recommendations, and none is decided. No A3 or A4 task was minted: A3
cannot reach the gate, and A4's precondition (ten ordinary runs without a flaky red) is not met. The study's claim
checks run in tests/operator-docs.test.mjs, which also pins its figures to the recorded runs.

An independent fact-check found no wrong figure in the tables and corrected the retry counts, the main-side reuse
count and window, an unmeasured causal claim, two projections' spreads, an assumed speedup range and the headline's
scope; all are fixed in the study, PLAN.md and BF-MVFEMGJCLAEA.

Agent decision (2026-10-20, yolo): count #440, #441 and #442 as the three runs and cite #438's own run as context only. Why: the criterion counts runs on the configuration after the refresh landed, and #438's run preceded its merge. Alternatives: count #438 (rejected: stretches the criterion); wait for more runs (rejected: three is what the criterion asks, and more would only narrow spreads the study already reports).
Agent decision (2026-10-20, yolo): mint no A3 or A4 option, and record the fourth-shard arithmetic for comparison without minting it. Why: the task mints only options that bring the bounding job under the gate, A3 cannot, A4 is gated by the flake rate, and a fourth shard helps only if macOS moves, which is the operator's call. Alternatives: mint A4 now (rejected: the task forbids it before ten flake-free runs); mint a fourth shard (rejected: its value depends on an undecided placement).
Agent decision (2026-10-20, yolo): mint the main-side reuse failure (BF-MVFEMGJCLAEA) as found work. Why: it costs a 7-minute main matrix on most merges and blocks readiness item 5, and it is outside this study's scope. Alternatives: fix it in this pull request (rejected: a workflow and judge change in a measurement study); leave it in prose only (rejected: no agent would pick it up).

## Found work

- BF-MVFEMGJCLAEA: Main-side verified reuse fails on 'proof exceeds transport limit' in ordinary merges, so main
  reruns the matrix.

## Validation

- AC1: the heading check passes; the substance is for review in the pull request. tests/operator-docs.test.mjs runs
  the study's claim checks and pins its figures to docs/research/gate-reachability.json.
- AC2: `orbit load run --priority side -- env -u NO_COLOR npm test` on ca66303: exit 0, 2,489/2,489 passed,
  0 skipped, 532.1 s.

Lesson: none.
