---
id: BF-MWN8V617UR31
title: "The bounded headless dispatch test clears its folder while the run's monitor is still verifying, failing the macOS suite"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The test 'headless YOLO dispatch selects and records a bounded small Codex profile' (tests/router-dispatch-decision.test.mjs) returns only once every run under its state root has written exit.json and that run's monitor has exited, whether its assertions pass or fail, so the fixture's removal never meets the monitor's verification or a successor run. It waits through a helper in that file (`settled`) and still passes."
    check:
      command: "grep -q 'async function settled' tests/router-dispatch-decision.test.mjs && node --test --test-name-pattern 'headless YOLO dispatch selects' tests/router-dispatch-decision.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence. The race shows on the macOS runner, so the macOS evidence is the next full macOS run."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: tests/helpers/provider-launch.mjs }
    - { kind: doc, ref: docs/research/test-reliability.md }
  outputs:
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs, ac: [AC1] }
  effects:
    writes: ["tests/router-dispatch-decision.test.mjs"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 79.630625, session: 9d1c8043-e524-45c3-b023-2eb2000e51dc, usage: { input: 454, cache_creation: 489903, cache_read: 61932475, output: 157911 }, context_pct: 49 }
---

The full macOS suite fails in this test's teardown, so `version.yml` cuts no version.

## What is wrong

Requested full run 44474853884 on main `d0c27e66` (2026-11-19) failed twice on the same test, in its after hook, not its assertions:

```
not ok 6383 - headless YOLO dispatch selects and records a bounded small Codex profile
  location: tests/router-dispatch-decision.test.mjs:344:1
  failureType: 'hookFailed'
  error: "ENOTEMPTY: directory not empty, rmdir '.../T/orbit-backlog-jZj3AA/qualification'"   (attempt 1)
  error: "ENOTEMPTY: directory not empty, rmdir '.../T/orbit-backlog-JbaHRA'"                  (attempt 2)
```

The test came with #1377. It launches `ops/dispatch_headless.mjs launch` with a bounded small profile, waits for the run's `exit.json`, asserts and returns. For a run with a recovery record the monitor carries on after `exit.json`: `completeWorker` (ops/dispatch_headless.mjs) runs `verifyCompletion` (the task's acceptance check, a `node --test` process), records the attempt, and may launch one successor run. The fixture's after hook (tests/helpers/backlog-fixture.mjs:17) removes the folder under it. The other tests in the file launch unbounded runs, whose monitors do nothing after `exit.json`.

## Root-cause hypothesis

`exit.json` is not the end of a bounded run's writes; the monitor's exit is. Confirmed by reading `completeWorker`, and by the two failures above naming first the state folder (`qualification`), then the root. On a fast machine the verification usually finishes before the hook runs, which is why the first full run of the day passed it.

## How

Wait, in a `finally` after the assertions, for every run folder under the state root: its `exit.json`, then its monitor's exit (`waitExit` from tests/helpers/provider-launch.mjs on the pid in `run.json`), repeating until no new run folder has appeared. R3 of docs/research/test-reliability.md: every process a test starts is reaped before its folder goes.

## Out of scope

The shared `sandbox` teardown in tests/helpers/backlog-fixture.mjs, which hundreds of backlog tests use and which starts no process of its own. The managed-child fixture's supervisor (BF-MWMI9L64BYMN, fixed in the same pull request).

Agent decision (2026-11-19, yolo): wait in the test for the runs it started, and leave the shared fixture's removal as it is. Why: only this test starts a bounded run; the monitor's pid is in run.json, so the wait is exact and bounded. Alternatives: end every process that names the folder in the shared `sandbox` teardown (rejected: a process probe in the teardown of every backlog test, for one test's writer); `rmSync` with retries (rejected: it reaps nothing, and Morse's answer to q-40ed9930-2895-4a33-a261-d37f469987f0 ruled it out under R3 and R4).
