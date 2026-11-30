---
id: BF-MWY9OKYAUTU5
title: Dry supervisor timeout test still assumes its stub started before the deadline
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Controlled delayed startup proves the dry supervisor timeout test observes a running stub before asserting its termination; a never-ready case reports bounded startup failure and cleans up. Preserve the 2 s production timeout and signal cleanup assertions. Named regressions fail on the parent.
    check:
      command: "grep -q 'dry supervisor stub readiness: delayed startup is observed before the timeout is asserted' tests/program-dry-launch.test.mjs && grep -q 'dry supervisor never-ready stub' tests/program-dry-launch.test.mjs && node --test --test-name-pattern='dry supervisor stub readiness|dry supervisor never-ready stub' tests/program-dry-launch.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/program-dry-launch.test.mjs }
  outputs:
    - { kind: path, ref: tests/program-dry-launch.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/program-dry-launch.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1584)

The spec block and routing fields were right. One check changed.

Both name patterns in AC1 already match tests: #996 (2026-10-30) added 'dry supervisor stub readiness: …' and
'dry supervisor never-ready stub: …' to tests/program-dry-launch.test.mjs, so the check passed with nothing done.
The defect below is that the hung-stub test still fails under concurrent load: it asserts that a stub was
running, but nothing holds the 2 s deadline until the stub has started. AC1 now requires a new test, 'dry
supervisor stub readiness: delayed startup is observed before the timeout is asserted', which delays the stub's
start under control and fails on the parent commit. It fails today.

During T-MWY2FDUHFAZW's concurrent affected-test run, tests/program-dry-launch.test.mjs:117 failed because p.nodes() contained no dry-agent child before the 2 s supervisor deadline. The isolated case passed. This repeats the evidence recorded in archived T-MVUHPREOXJPW; the current timeout case still lacks a controlled readiness boundary.


## Tests that prove it

Use controlled delayed publication of the stub identity to reproduce the failure before fixing it; an isolated pass alone is not proof. Add a never-ready failure mode with explicit diagnosis and no surviving child. Follow the bugfix template: record the hypothesis, consult the routed design map, retain parent-failing regressions, and run affected tests. Do not raise the production timeout just to hide startup scheduling variability.


## Outcome (2026-11-30)

WONTFIX: the PROGRAM dry-launch subsystem and tests/program-dry-launch.test.mjs are removed at HEAD. The delayed-startup regression has no surviving PROGRAM launch path to fix.
