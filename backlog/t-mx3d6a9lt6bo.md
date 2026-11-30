---
id: T-MX3D6A9LT6BO
title: Diagnose the worktree refresh start-to-start idle-clock assertion
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22cf1-47e3-7413-888c-3b7190287646, usage: { input: 55769, cache_read: 1312384, output: 5681 }, context_pct: 16.3 }
---

The sibling test 'worktree picker refresh: delayed real enumeration publishes repeated rows and Escape restores the terminal' still bounds trace[2].at - trace[0].at >= 2900. T-MX35Z0U9132M proved that producer completion is not fzf keyboard-idle readiness; this sibling instead measures from the initial started trace. fzf is already raw before the git wrapper starts. Scheduling that wrapper before its started record could allow the real idle clock to accrue outside the measured interval. This is a source-level hypothesis, not a reproduced sibling failure; the sibling passed the targeted run so far.

Reproduce first by controlling that precise scheduling boundary, using real enumeration/publications, the existing gate trace and input acknowledgements. State the hypothesis and confirming/refuting evidence before fixing. Do not manufacture host load. Reuse the gate validator from the dependency only after a parent failure demonstrates the mismatch; preserve generation order, terminal restoration and the actual idle>=3 production predicate. If refuted, record why and route rather than changing the bound speculatively.

Tests that prove it: add the named scheduling regression next to the existing delayed-real-enumeration case in tests/ops-ui.test.mjs. Run it on the parent before the fix. Retain a negative control bypassing the production gate that the same validator rejects after real publications. Run affected tests and the refresh criterion; suite-green comes from CI.

## Diagnosis hypothesis (before code changes)

Parent: aebda6a. The initial wrapper can be scheduled out after fzf is raw but before
its started record (tests/helpers/worktree-refresh-fixture.mjs:72). The bound at
tests/ops-ui.test.mjs:3699 excludes that accrued keyboard idle time. Hold only this
boundary for 3500 ms; use real enumeration and three publications, with filter input
acknowledged only after generation 1 starts. Confirmation: the original >=2900
assertion fails after ordered publications, while the trace shows an idle>=3 tick
preceding the automatic reload. Refutation: the bound still holds because fzf resets
its idle clock at initial publication, or the proposed boundary cannot be reached.
No production changes or host load are needed to test this hypothesis.

## Parent reproduction and confirmed cause

Before replacing any assertion, ran on parent aebda6a with only the scheduling
injection and named reproducer added:
`node --test --test-name-pattern 'worktree picker refresh: scheduling before initial producer trace preserves the gate' tests/ops-ui.test.mjs`
Exit 1: `automatic reload preserves the three-second idle gate` at the copied
bound (tests/ops-ui.test.mjs:3715). Generation 0 started at 1796050393645;
generation 1 started at 1796050394679: 1034 ms, below 2900. The gate tick at
1796050394215 reported idle=4. All six ordered start/completion records and all
three real publications were present; input acknowledgement at 1796050394699
followed generation 1 start; terminal-restored was present. This confirms the
hypothesis: wrapper scheduling before its trace excludes idle time already
counted by fzf. Production ops/agents.zsh uses the correct idle>=3 predicate.

Agent decision (2026-12-01, yolo): replace the sibling's timestamp inference with the existing actual-gate validator after reproducing the mismatch. Why: gate ticks measure the production contract and retain ordered real publications. Alternatives: lower the 2900 ms bound (rejected: any fixed bound still measures the wrong clock); change production idle timing (rejected: the three-second predicate is correct and must stay intact).

The fix reuses assertAutomaticWorktreeGate for the original sibling and the named
pre-trace scheduling regression; the regression also retains the input ordering
check. The existing real-publication bypass negative control still exercises this
same validator. Search of nearby callers and tests found no additional equivalent
start-to-start idle assertion outside the sibling being fixed; no found work minted.

## Validation and proposed closure

- Parent reproducer: failed the original bound as recorded above.
- Fixed targeted regression, original sibling and bypass negative control: 3/3 pass.
- AC1's exact refresh criterion: exit 0, 19/19 tests pass on Darwin with real zsh/fzf (193151 ms).
- AC1 marked locally. Closure is proposed conditional on the final PR head's ci-ok
  and merge; AC2 remains locally unset. No local full-suite run; CI evidence is
  recorded in the PR body without an evidence-only commit.
- Durable invariant retained in the named test: producer timestamps are not fzf's
  idle clock; validate the real gate tick and acknowledged input order.
