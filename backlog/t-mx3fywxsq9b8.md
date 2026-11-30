---
id: T-MX3FYWXSQ9B8
title: Diagnose and fix stalled-EOF PTY failure under concurrent load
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
    text: "A controlled scheduling regression reproduces the stalled-EOF PTY failure, fails before the fix and passes afterward. The stalled case sends no input, reports missing noncanonical readiness, exits through the driver's bounded deadline and reaps its shell; delayed readiness still sends exactly one EOF after cbreak. Preserve unknown-ownership refusal, caller-kill teardown and existing negative controls."
    check:
      command: "rg -q 'stalled EOF under controlled scheduling' tests/agent-deck-recovery.test.mjs && node --test --test-name-pattern='stalled EOF|EOF readiness' tests/agent-deck-recovery.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/agent-deck-recovery.test.mjs }
    - { kind: path, ref: tests/helpers/pty-run.py }
  outputs:
    - { kind: interface, ref: Bounded stalled-EOF readiness and owned-shell teardown under controlled scheduling, ac: [AC1] }
  effects:
    writes: [tests/agent-deck-recovery.test.mjs, tests/helpers/pty-run.py, tests/helpers/ops-menu-pty.mjs]
    changes: []
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Diagnose and fix the persistent-view stalled-EOF test failure observed while running the 147-file affected
selection for EN-MWEN51J3RT79. This falls within the drain's CI flake-killer scope. Do not change worktree
archive/drop behaviour, increase deadlines without a cause, skip the negative control, or accept an isolated
pass as proof of a fix.

## Evidence

On the task branch at 674428b6036634c4aa7885b84e57bc425a7d1e78, the affected selection run with
`node --test --test-concurrency=4` reported a failure in
`persistent view: stalled EOF readiness fails with progress diagnostics and reaps the shell`, after
22159.812875 ms. A named diagnostic rerun of that unchanged case passed (one test, 12910 ms overall).
The failure's exact assertion and cause remain unconfirmed; retain the full failed-run diagnostics before
choosing a fix. The test's viewRun uses a 12-second driver deadline and a 16-second caller timeout.
The stalled fixture stays canonical, never entering builtin read; the delayed control waits until cbreak.

Related: archived T-MVUBVYXRWJHR introduced the noncanonical readiness gate and its stalled negative control.
BF-MVT5KLOACDTI addresses a different worktree-picker startup/publication deadline. Neither is an open task
for this persistent-view failure. The killed-holder trash-deletion scheduling failure found in the same
worktree run is corrected in EN-MWEN51J3RT79 using the existing priority fixture; it is not this defect.

## Tests that prove it

Follow the bugfix template. Capture a minimal controlled reproduction and one root-cause hypothesis before
edits, then prove the new regression red against the parent and green after repair. Retain the existing
stalled-readiness diagnostic, zero-input assertion, exact-one-EOF delayed case, owned-shell absence and
teardown refusal cases. Run the affected test files and record the host, scheduling control and outcomes.
Search adjacent PTY callers for the confirmed cause before changing a shared helper.
