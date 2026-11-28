---
id: BF-MUZFXCV0UCXG
title: Write supervisor-stop when a member run's supervisor exits, and settle its real cost
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When a program member run's headless supervisor process exits without having logged `supervisor-stop`, the code that launched or reconciles it (chain/program-start.mjs or chain/program-runtime.mjs `reconcileRuns`) appends one `supervisor-stop` to the run log with a reason naming the exit (for example `supervisor-exited`), once, so the run log alone says the run ended. A test in tests/program.test.mjs reproduces the report (a log ending at `handover-ready` with a dead supervisor pid) and fails on the code before the fix."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "A supervisor that exits this way settles its measured cost, read from its own session usage the way agents' `unit-end.usage` is, instead of the full `limits.supervisor_usd` allowance; `cost_unknown` is set only when no usage can be read. Tested with a fixture supervisor log."
    check:
      command: "node --test tests/program.test.mjs tests/chain-usage.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "The reconcile no longer logs a `launch-failed: supervisor gone` retry for a run whose supervisor stopped after its last unit's `handover-ready` (a normal end), and a member run's supervisor stops at handover rather than idling up to `hang_minutes`: chain/briefs/SUPERVISOR.md and the supervisor's exit path agree, pinned by a test."
    check:
      command: "node --test tests/program.test.mjs tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1, unit 5 (run 2026-10-08-1-research-0-5): "member-run supervisors end without
supervisor-stop: each run settles a $5 allowance (observed about $0.40), logs a launch-failed retry, and idles up to
hang_minutes after handover-ready (BF-MUZ3K8GI8I0Z covers only the views)".

Seen by the operator too: run 2026-10-08-1-research-0-1 (supervisor pid 29447) and -0-5 (pid 27932) both ended at
`handover-ready` with no `supervisor-stop`, while the program log recorded `run-ended` with
`launch-failed: supervisor gone`. Program 2026-10-08-1 settled four $5 supervisor allowances, about $20 for work
that cost about $1.60. BF-MUZ3K8GI8I0Z makes the views read liveness from the pid; this task makes the run log
itself correct and the accounting honest.

Agent decision (2026-10-08, yolo): minted by program 2026-10-08-2's planning session after the operator asked that found follow-ups no longer be skipped for the mint cap; program 2026-10-08-1 had reached its three slots and would have held this discovery. Criteria written by that session. Alternatives: leave it held for a brainstorm or /unblock.

Agent decision (2026-10-09, yolo): recover missing supervisor stops in program reconciliation, using the existing
Claude session usage reader and the supervisor's published session ID. Preserve normal terminal reasons with
`supervisor-exited` detail; retain `launch-failed` for an exit before terminal handover. End member supervisors
at terminal handover while keeping program settlement dependent on the worker's final usage. Why: the program
already owns exit reconciliation and serialises settlement, so this covers supervisor crashes without another
monitor process. Alternatives: add a supervisor wrapper or continue reserving the full supervisor allowance.

Regression evidence: all five new BF-MUZFXCV0UCXG cases failed against the original implementation (missing stop,
missing usage, delayed terminal handover and brief mismatch) and passed after the fix. Missing or malformed
telemetry remains unknown; reconciliation never substitutes zero or another session's cost.

Validation (2026-10-09): AC1 `node --test tests/program.test.mjs` passed (216 tests); AC2
`node --test tests/program.test.mjs tests/chain-usage.test.mjs` passed (234); AC3
`node --test tests/program.test.mjs tests/batch-briefs.test.mjs` passed (231); AC4 `npm test` passed (1,354).
All commands exited 0. Backlog lint also passed after closing the task.
