---
id: T-MX3G931ORURJ
title: Diagnose intermittent MINT work-type selection failure in the sibling PTY fixture
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A controlled scheduling regression reproduces the MINT work-type selection failure and fails before the fix. After repair the real sibling producer exits, fzf retains raw input and three down keys plus enter select BF exactly once. Escape and producer-error cancellation still mint nothing. Preserve terminal ownership and teardown refusal checks; do not merely repeat input, raise deadlines or skip the case."
    check:
      command: "rg -q 'MINT work type under controlled scheduling' tests/ops-backlog.test.mjs && node --test --test-name-pattern='sibling producer: MINT|MINT work type under controlled scheduling' tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: tests/ops-backlog.test.mjs }
    - { kind: path, ref: tests/helpers/sibling-producer-fixture.mjs }
  outputs:
    - { kind: interface, ref: Deterministic MINT work-type selection after the sibling producer exits, ac: [AC1] }
  effects:
    writes: [tests/ops-backlog.test.mjs, tests/helpers/sibling-producer-fixture.mjs, tests/helpers/sibling-producer-pty.py]
    changes: []
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Diagnose and repair the intermittent MINT work-type selection failure observed during EN-MWEN51J3RT79's
local affected validation. This is in the drain's CI flake-killer scope, separate from archive/drop.

## Evidence

The 147-file affected run reported
`sibling producer: MINT work type retains raw mode after Node exits; selects BF` failed after 3960 ms.
An unchanged named diagnostic run passed (one case, 1603 ms; 2220 ms overall). The exact failed assertion
and cause are unconfirmed; preserve the full first-run diagnostics before choosing a repair. No MINT
production code was changed by EN-MWEN51J3RT79. An isolated pass is not a diagnosis.

The test starts the real backlog_mint.mjs types producer through siblingPicker, waits for the bug-fix
row, sends three down keys plus enter and checks the minted type and opened tab. Adjacent cases assert
Escape and producer-error cancellation. Trace producer exit, terminal raw state, input delivery and
selection separately to locate the failure before editing.

## Tests that prove it

Follow the bugfix template: capture a controlled reproduction, write one root-cause hypothesis, prove
the regression red against its parent and green after repair. Add the new named test beside the existing
MINT sibling cases and retain both cancellation controls. Search other siblingPicker users for the
confirmed cause and record them as found work. T-MX3FYWXSQ9B8 covers a distinct persistent-view EOF
readiness/teardown failure; do not assume they share a cause.
