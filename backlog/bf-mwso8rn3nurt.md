---
id: BF-MWSO8RN3NURT
title: KEEP AWAKE reports a helper that exits before it is ready at once, not after five seconds
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`control('on')` whose launched helper exits before it publishes a port returns Failed as soon as the exit is seen (well under the five-second deadline), with a detail that says the helper exited before it was ready, and leaves the record Failed so On works again. The case 'a helper that exits before it is ready is reported at once' in tests/keep-awake.test.mjs launches a process that exits immediately through the fixture system, asserts the detail and that the call took under two seconds, and fails on the code before the fix (5195 ms on this machine, 'keep-awake helper failed to start')."
    check:
      command: "grep -q 'a helper that exits before it is ready is reported at once' tests/keep-awake.test.mjs && node --test tests/keep-awake.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "A helper still alive and not ready at the deadline is still reported as it is today, and one that published its port and then exited between two polls is judged by its record, not by the exit alone. The case 'a live helper that is not ready keeps the readiness timeout' in tests/keep-awake.test.mjs holds both and passes after the fix."
    check:
      command: "grep -q 'a live helper that is not ready keeps the readiness timeout' tests/keep-awake.test.mjs && node --test tests/keep-awake.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/keep_awake.mjs" }
    - { kind: path, ref: "lib/morse/service.mjs" }
    - { kind: path, ref: "tests/keep-awake.test.mjs" }
    - { kind: path, ref: "tests/helpers/keep-awake-fixture.mjs" }
  outputs:
    - { kind: interface, ref: "control('on'): the early-exit failure, distinct from the readiness timeout", ac: [AC1, AC2] }
  effects:
    writes: ["ops/keep_awake.mjs", "tests/keep-awake.test.mjs", "tests/helpers/keep-awake-fixture.mjs", "backlog/bf-mwso8rn3nurt.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20712-897b-7102-b16a-2f59644df187, usage: { input: 59956, cache_read: 1525120, output: 5984 }, context_pct: 15.2 }
---

KEEP AWAKE's On waits its full five seconds for a helper that has already died, then says only that it failed to
start. Recorded as found work by BF-MWOCDBYN0GZH (#1425), which fixed the same pattern in the backlog observer.

## What is wrong

Verified on origin/main 520756af. `control` (ops/keep_awake.mjs:203) calls `system.launch(record.id)`, drops the child
it returns, and polls the record for a port every 25 ms until `Date.now() + 5000`. Nothing looks at the child. Probe
run while minting, with the fixture system and `launch` replaced by a process that exits at once: `{ state: 'Failed',
detail: 'keep-awake helper failed to start; choose On to retry' }` after 5195 ms.

`lib/morse/service.mjs` is the model: it checks the launched process on every poll and throws `... exited before
acknowledging readiness`, a different message from `has not acknowledged readiness`.

## Root-cause hypothesis

The launch result is discarded, so an exit cannot be told from a slow start. Confirming evidence: the probe above.

## How

Follow templates/kinds/bugfix.md. Keep the child that `launch` returns and watch its exit. The order matters: read the
record before acting on the exit, so a helper that published its port is not called failed. A stand-in system whose
`launch` returns nothing must keep today's behaviour. The helper is launched detached and unref'd: watching must not
keep the caller alive.

## Edge cases

- `launch` errors at spawn (ENOENT): the child emits `error` and no exit; report it the same way, at once.
- The record changes owner meanwhile: 'keep-awake startup ownership changed' wins, as today.
- `supervise` returns early because the record is not its own (it exits 0): the same early-exit message.

## Tests that prove it

Both named cases in tests/keep-awake.test.mjs, beside 'failed supervisor launch and boot inspection are truthful and
recoverable in one caller', through tests/helpers/keep-awake-fixture.mjs: real processes, no macOS power tools.

## Reproduction and cause

Before the production fix, `node --test --test-name-pattern='a helper that exits before it is ready is reported at once' tests/keep-awake.test.mjs` failed in 5348 ms: expected `helper exited before it was ready`, received `keep-awake helper failed to start; choose On to retry`.

Hypothesis: `control` discards `system.launch(record.id)` at ops/keep_awake.mjs:203; its polling loop checks only the record and deadline. Observing the returned child's exit/error after reading the record should distinguish early death from a live readiness timeout. Confirmation requires the regression to return within two seconds while the live-helper case retains the five-second timeout; either failing would refute the approach.

## Fix and review

The controller retains the unref'd ChildProcess, observes asynchronous spawn errors, and checks exitCode/signalCode on every existing poll. Ownership and port checks remain first. The temporary error listener is removed on every completion path; no process handle is ref'd. Existing Failed persistence makes explicit On retries work. Real-process tests cover exit 0, ENOENT, a live silent helper, absent launch handles, port publication on exit, and ownership replacement on exit.

Sibling search: the assertion startup loop in ops/keep_awake.mjs already checks liveChild and childError; lib/morse/service.mjs checks readiness before process liveness. No additional unfixed sibling identified in these startup paths.

Agent decision (2026-11-23, yolo): use ChildProcess exitCode/signalCode and a temporary error listener inside the existing poll. Why: this preserves detached/unref'd lifetime and record precedence with a small change. Alternatives: race readiness against an exit promise (rejected: can misclassify a published port); add a process-inspection poll (rejected: unnecessary OS probing when the child handle already supplies exit evidence).

Lesson: none; the invariant is captured by regression tests.
