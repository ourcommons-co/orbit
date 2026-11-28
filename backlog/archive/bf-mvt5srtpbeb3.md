---
id: BF-MVT5SRTPBEB3
title: REFRESH interruption fixtures wait for child activity before signalling
type: BF
kind: bugfix
status: WONTFIX
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'REFRESH interruption fixtures wait for complete child readiness before sending SIGINT, SIGTERM or SIGHUP. A named regression forces a delay between publishing child.pid and creating child.activity, fails before the fix and passes afterward without weakening descendant-stop or unchanged-task assertions. Missing readiness or early child exit is bounded and diagnosed.'
    check:
      command: "grep -q 'REFRESH interruption waits for child activity' tests/refresh-check-timeout.test.mjs && node --test tests/refresh-check-timeout.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Synchronize the REFRESH interruption test fixture on complete child readiness. Keep this fix in
`tests/refresh-check-timeout.test.mjs`; it changes test coordination, not production signal handling.

Found during T-MVT0BS6Z0UWD's PR #884, CI run 40827546520, macOS job 123294033484 on
head `cbcc0aff18b239c1b2fa86fb1725e07fb002cc28`. Its only failing test was
`REFRESH SIGTERM stops its active bounded check and descendants without closing` at line 219:
`stopped()` line 158 asserted `child started` because `child.activity` did not exist. The whole program
test file passed; all three Ubuntu shards passed. Isolated local reproduction command
`node --test --test-name-pattern 'REFRESH SIGTERM stops its active bounded check and descendants without closing' tests/refresh-check-timeout.test.mjs`
passed on the unchanged test, confirming this observation is intermittent, not a deterministic reproduction.

Root-cause hypothesis: `interrupt()` waits only for `child.pid` (around line 115), but the worker writes
that file before `child.started`, `child.activity` and its signal-handler setup (around lines 142-146).
The parent can send the interruption during that gap and correctly kill the child before activity exists.
Use a readiness publication after all startup facts the assertions depend on, and wait for that publication
with the existing bounded failure behavior. Confirm with a forced gap; refute if readiness was already
complete before the observed kill. Do not simply raise sleeps, retry the assertion, or drop it.

## Tests that prove it

- Add `REFRESH interruption waits for child activity` beside the existing interruption cases. Force the
  PID-before-activity scheduling gap with a fixture handshake or injected delay, and run the regression
  against the parent before fixing the wait. Cover SIGINT, SIGTERM and SIGHUP while preserving expected
  exit status, unchanged task/marks and stopped descendant assertions.
- Exercise missing readiness or an early child exit, proving the wait fails with a useful diagnostic
  instead of hanging or declaring the child ready.
- Run the complete timeout test file and use final-head CI for suite-green. The named-test existence
  guard intentionally fails until the regression is implemented.

Related work: T-MVSVUVCCYK0F owns teardown waiting after signals; BF-MVRU3BTRVF7N owns raw ps probe
conversion; T-MVT0BRXN1J26 owns expected-exit validation in REFRESH. None is a prerequisite for this
startup synchronization fix.

Operator decision (2026-10-29, at the Tranche 2 review): WONTFIX as a duplicate of BF-MVT54VPBTEHR (same race,
same fixture, same fix shape), minted an hour apart from different PRs' CI runs. The evidence above (run, job,
head, failing case) is copied into that task's "Further occurrences" section; the fix lands there.
