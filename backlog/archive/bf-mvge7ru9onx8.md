---
id: BF-MVGE7RU9ONX8
title: PTY teardown fixture's absence probe fails on EPERM when the reaped session's PID is reused by another user's process
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The `PTY teardown: <harness> reports its deadline and reaps a writing session killed mid-exec` cases (tests/ops-ui.test.mjs, from BF-MVEPBTQN4A6M) prove the session and its process group are gone without failing when the PID or group id has been reused by a process the test cannot signal. The probe no longer treats EPERM from `process.kill(target, 0)` as an error; it proves absence of the session it started (for example by matching the reused process's start time, parent or command against the recorded session, or by recording the session's start time and comparing), so a surviving session is still a failure. A regression injects an EPERM probe result for a reused id and passes, and a live session left running still fails."
    check:
      command: node --test --test-name-pattern='PTY teardown' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-2-affected-loop-0-1, unit: 4, model: "claude-opus-5-5[1m]", pr: 535, cost_usd: 1.98, cycle_minutes: 14, ci_attempts: 1, first_pass: true }
---

Found on 2026-10-20 by the managing session's local full suite on the T-MV46V1SL0M3S landing tree (181866b,
`orbit load run --priority side -- env -u NO_COLOR npm test`, 07:49:39Z to 07:59:15Z): exit 1, one failure,
`PTY teardown: ops-ui reports its deadline and reaps a writing session killed mid-exec` at
tests/ops-ui.test.mjs:762, `Error: kill EPERM` from `absent` at :665 (`process.kill(target, 0)` for `pid` and
`-pid`). The probe accepts only ESRCH as absence. EPERM means a process or process group with that id exists but
belongs to another user, so after the reaped session's PID or group id was recycled the test failed although the
session was gone. The test arrived in program 2026-10-20-1 unit 7 (BF-MVEPBTQN4A6M, PR #461) and passed in every
unit's suite and in CI; the reuse window is the busy local machine. Unrelated to the tree's own change (the
launcher's pgrep probes).

## Tests that prove it

- An injected EPERM for a reused id: the probe reports the session absent.
- A session deliberately left alive: the test still fails.
