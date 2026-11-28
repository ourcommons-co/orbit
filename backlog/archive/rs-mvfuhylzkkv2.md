---
id: RS-MVFUHYLZKKV2
title: Measure --test-concurrency=2 on the Ubuntu shards from one unmerged draft-branch run
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: once the operator approves one measurement run, a draft pull request, never merged, adds --test-concurrency=2 to the Ubuntu functional step only, runs once, and is closed. docs/research/gate-reachability.md gains a section with that run's id, each shard's functional and whole seconds against the same partition's ordinary runs, any test that failed only under concurrency, and whether the 2-vCPU runner is CPU-bound. It replaces the study's assumed 1.3 to 1.6 speedup, and says whether A4 could reach the gate. Nothing is minted for A4 here; the ten-run rule still governs minting it."
    check:
      command: grep -q '^## A4 measured' docs/research/gate-reachability.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the cross-model critique of RS-MVEMUCQO4FEG's gate study (docs/research/gate-reachability.critique-fable.md,
finding 3): A4's 1.3 to 1.6 speedup is an assumed factor, which cannot show the gate reached. One draft-branch run,
never merged, would measure it and expose main to nothing; it is not the "mint" RS-MVEMUCQO4FEG's ten-run rule
guards.

**Approved for one run (2026-10-20).** This is a run made to measure. Two rules bear on it: RS-MVEMUCQO4FEG's brief,
"Do not run a suite or benchmark to make them" (about its three floor runs, so not this run directly), and the
operator's standing instruction to the session managing the validation-speed effort, "Don't run extra full suites or
benchmarks to manufacture measurements". The operator approved the manager's plan for steps 6 and 7 on 2026-10-20,
which names this one run; that approval is the operator's words for it. **When**: after EN-MV9GSKJYWB8L lands and the
installed copy is updated, with CI idle, and outside any program, so the run neither enters the qualification window
nor delays a unit. Exclude its branch from the CI evidence collector's window (CH-MVFXPHQSKJDS, `--exclude`).

## Tests that prove it

- The heading check above; the substance is reviewed in the pull request that records the run.

Agent decision (2026-10-20, yolo): run this measurement once, after EN-MV9GSKJYWB8L lands, outside any program and with CI idle, under the operator's approval of the manager's plan. Why: nothing acts on A4's number before the CI-lever stage, and until then every pull request run is in the restated gate's window, which a run made to measure must not enter. Alternatives: run it now (rejected: a measurement run inside the qualification window, and nothing uses the number for two days); close it (rejected: A4's effect stays an assumed 1.3 to 1.6 and the larger-runner question cannot be decided).

## Result (2026-10-20, managing session)

Run 39433878931 on draft #485 (closed unmerged, CI idle, no program live): `--test-concurrency=2` sped the Ubuntu
shards' functional time 1.50 to 1.71 times in total (1.19 to 2.08 per shard), with every test passing as in the
ordinary run. The 2-vCPU runner is CPU-bound for the process-heavy files (tests/program.test.mjs, tests/run.test.mjs),
not for the rest. macOS (343 s whole) now bounds `ci-ok` (369 s); without macOS on the pull request path it would
have been near 272 s. Recorded in docs/research/gate-reachability.md, "A4 measured". AC2's suite-green evidence is
this pull request's required `ci-ok` run, named in its body; the closure stands on it.
