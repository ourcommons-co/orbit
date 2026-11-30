---
id: T-MX3D6A9LT6BO
title: Diagnose the worktree refresh start-to-start idle-clock assertion
status: TODO
owner: agent
stream: implement
kind: bugfix
type: BF
points: 2
depends_on: [T-MX35Z0U9132M]
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Confirm or refute whether scheduling the initial git wrapper before its started trace lets the delayed-real-enumeration test fail its start-to-start >= 2900 bound after valid publications. Retain a named parent-failing regression if confirmed, validate actual production gate ticks, and retain a bypass negative control; route with evidence if refuted. Do not weaken production's three-second idle condition.
    check:
      command: "grep -qF 'worktree picker refresh: scheduling before initial producer trace preserves the gate' tests/ops-ui.test.mjs && node --test --test-name-pattern 'worktree picker refresh' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/ops-ui.test.mjs, from: T-MX35Z0U9132M }
    - { kind: path, ref: tests/helpers/worktree-refresh-fixture.mjs, from: T-MX35Z0U9132M }
    - { kind: path, ref: ops/agents.zsh }
  outputs:
    - { kind: path, ref: tests/ops-ui.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/ops-ui.test.mjs, tests/helpers/worktree-refresh-fixture.mjs]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

The sibling test 'worktree picker refresh: delayed real enumeration publishes repeated rows and Escape restores the terminal' still bounds trace[2].at - trace[0].at >= 2900. T-MX35Z0U9132M proved that producer completion is not fzf keyboard-idle readiness; this sibling instead measures from the initial started trace. fzf is already raw before the git wrapper starts. Scheduling that wrapper before its started record could allow the real idle clock to accrue outside the measured interval. This is a source-level hypothesis, not a reproduced sibling failure; the sibling passed the targeted run so far.

Reproduce first by controlling that precise scheduling boundary, using real enumeration/publications, the existing gate trace and input acknowledgements. State the hypothesis and confirming/refuting evidence before fixing. Do not manufacture host load. Reuse the gate validator from the dependency only after a parent failure demonstrates the mismatch; preserve generation order, terminal restoration and the actual idle>=3 production predicate. If refuted, record why and route rather than changing the bound speculatively.

Tests that prove it: add the named scheduling regression next to the existing delayed-real-enumeration case in tests/ops-ui.test.mjs. Run it on the parent before the fix. Retain a negative control bypassing the production gate that the same validator rejects after real publications. Run affected tests and the refresh criterion; suite-green comes from CI.
