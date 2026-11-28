---
id: BF-MUZ3K8GI8I0Z
title: Stop showing a run whose supervisor died as live in Ops, BACKLOG claims and the pre-flight
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "One liveness predicate in chain/run.mjs (extend `runIsLive` or add beside it) treats a run as live only when its last lifecycle event is `supervisor-start` AND its supervisor is alive by `pidAlive` (the pid and start time in run.json or the `supervisor-start` line, the same check chain/program-runtime.mjs `reconcileRuns` already uses), with the probe injectable for tests. A run whose program log holds a `run-ended` for its run id is not live either. Named tests reproduce the reported case: a log ending at `handover-ready` with no `supervisor-stop` and a dead pid reads not live; a live pid reads live; a `supervisor-stop` reads not live. Each fails on the code before the fix."
    check:
      command: "node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "ops/chain_watch.mjs `isLive` (the Chain runs tiles, the PROGRAMS row's live count and the run picker) uses the shared predicate, so a run whose supervisor died shows as ended or stalled, not as live under its last state such as `handing over`. A test in tests/ops-chain-watch.test.mjs covers a dead-supervisor fixture run, and the existing wall-clock-grace tests still pass."
    check:
      command: "node --test tests/ops-chain-watch.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "ops/batch_claims.mjs stops claiming a dead run's unended units (so BACKLOG's in-flight count and the dispatch guard drop them), and chain/ready.mjs's `live-run` WARN no longer names a run whose supervisor is gone. Tested in the suites that cover each."
    check:
      command: "node --test tests/ready.test.mjs tests/ops-chain-watch.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Seen by the operator on 2026-10-08 in Ops → PROGRAMS: run `2026-10-08-1-research-0-1` showed `handing over · 2/9`
as a live chain run beside its successor `2026-10-08-1-research-0-3`, about two hours after its supervisor (pid
29447) had died. The operator: "the status never seems accurate".

Cause: the run log ends at `handover-ready` (unit 2, 02:38Z) with one `supervisor-start` and no `supervisor-stop`.
The program runtime noticed: `reconcileRuns` checks the supervisor pid and logged `run-ended` with
`launch-failed: supervisor gone`. But the views read the run log alone. ops/chain_watch.mjs `isLive` counts a run
as live until its wall clock plus `GRACE_HOURS` has passed (25 hours here), and chain/run.mjs `runIsLive`, used by
ops/batch_claims.mjs, has no time bound at all. So the dead run's units 3–9 stayed claimed in flight, and the
pre-flight warned `live-run` for it.

Agent decision (2026-10-08, yolo): criteria written by the planning session of program 2026-10-08-2, which found
this while answering the operator, and the task is added as a unit of that program's `views` stage. Why: it is the
same kind of view inaccuracy as BF-MUYZQOBK12P7, which is in that stage. Alternatives: leave it for a later
program.

Agent decision (2026-10-08, yolo): use the program's matching `run-started` PID and timestamp for existing
member runs, and the matching Claude session registry record for older standalone runs, alongside explicit
supervisor identity in `run.json` or `supervisor-start`. Why: current launchers already publish those identities;
requiring new metadata would misclassify existing live runs. Alternatives: change only new launches, or treat
an unclosed log as live. Missing identity is not live; unreadable member program logs are reported by claims
and pre-flight, and leave the tile stopped. The tile's existing wall-clock grace remains an additional limit.

Validation: eight named regression cases failed against the original implementation before the fix. Coverage
includes handover-ready without supervisor-stop, PID probes and reuse, restarts, program settlement, missing or
malformed program logs, legacy session lookup, tile counts and selection, claims, and pre-flight warnings.

All acceptance checks passed. The full suite passed all 1,306 tests with
`npm test -- --test-concurrency=4` (exit 0). The first unrestricted run exposed two older menu fixtures without
supervisor identity (corrected) and an unrelated one-second backlog-map timing limit under concurrent load;
the timing check and menu checks also passed in isolation. No assertions or test cases were disabled.
