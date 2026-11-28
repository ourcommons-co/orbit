---
id: T-MVUHPREOXJPW
title: Observe a running dry stub before supervisor timeout and signal tests
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With controlled delayed stub startup, the dry-supervisor timeout and signal cases prove a running child before asserting its termination, pass after a minimal fixture repair, and fail on the parent. Preserve the production timeout and all SIGTERM, SIGINT and SIGHUP cleanup assertions."
    check:
      command: "rg -qF 'dry supervisor stub readiness' tests/program-dry-launch.test.mjs && node --test --test-name-pattern='dry supervisor stub readiness|hung dry stub|on a dry supervisor' tests/program-dry-launch.test.mjs"
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    done: true
    text: "A named never-ready dry stub case fails with a bounded startup diagnostic, cleans up the supervisor and any child it started, and cannot falsely claim that it exercised a running stub."
    check:
      command: "rg -qF 'dry supervisor never-ready stub' tests/program-dry-launch.test.mjs && node --test --test-name-pattern='dry supervisor never-ready stub' tests/program-dry-launch.test.mjs"
      expected_exit: 0
      timeout_s: 120
  - id: AC3
    covers: suite-green
    text: "The final PR head has a passing required ci-ok; record run id, head SHA and result in the PR body."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: 10dde62ec24d4a36ab71ac620e1f9d11, usage: { input: 225205, cache_creation: 0, cache_read: 1988416, output: 18670 } }
---

Found in T-MVTYS1IBRLHL's concurrent affected run on 70cac95d.
`tests/program-dry-launch.test.mjs` line 110, "a hung dry stub is bounded by its
supervisor deadline and leaves no child alive", failed at line 116 because
`p.nodes().find(...)` found no running stub after the two-second timeout.
The SIGINT case at line 122 failed at line 135 after the five-second startup
poll with "a stub was running when its supervisor was terminated". Durations
were 3228 and 6284 ms. Only a PATH allowance comment changed in this file.
Focused reruns passed (3210 and 1094 ms respectively).

Hypothesis: child startup/preload publication can lag the supervisor's deadline
or the fixture's readiness bound under load, so the test claims a running-child
termination without having exercised one. Verify with controlled delay before
stub publication and recorded supervisor/child identity. Separate the startup
failure case from termination of a proven running stub; do not extend the
production timeout or merely lengthen/retry the readiness wait. Preserve the
blocked preload boundary (the child never reaches ack or its event loop).
Scope is this fixture and its minimal process-boundary controls; only change
production supervision if failing-parent evidence proves a production fault.

## Tests that prove it

- Add named `dry supervisor stub readiness` cases using the real supervisor and
  a controlled process-boundary stub, with failing-parent evidence. Assert the
  published child identity, recorded timeout/signal result and no live child.
- Add `dry supervisor never-ready stub`: bounded startup diagnosis and owned
  process cleanup, without an undefined PID being treated as successful cleanup.
- Follow the bugfix template: reproduce, localise, state the supported cause,
  consult the routed design map before a minimal repair, run retained regressions
  and affected tests, and search for adjacent readiness assumptions. Use scratch
  HOME and repositories and strip inherited ORBIT_* values.

Mint checks require the new named regressions so an empty name-pattern match or
an isolated pass of the existing cases cannot discharge the reported boundary.

## Agent decisions

Agent decision (2026-10-30, yolo): Keep the production 2 s supervisor timeout and 5 s signal readiness wait, and distinguish readiness from never-ready by observing the preload-published child identity rather than by lengthening waits. Why: the reported failure is a fixture claim made without observing a running stub, not a production timeout fault. Alternatives: extend the supervisor timeout to 5 s (rejected: changes the deadline being exercised and masks startup races); retry the readiness poll until identity appears (rejected: converts a missing child into a silent pass and hides the never-ready case).
