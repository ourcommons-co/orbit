---
id: BF-MX56I5VH9U25
title: Use a qualified native Claude alias in orbit router requalify probe and report guard denial reasons
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "nativeProbe({ harness: 'claude', ... }) selects a Claude profile with a qualified native agentAlias (role: 'review' -> opus-high), asserts agentAlias(choice.model) before spawning claude, includes recorded guard denial reasons when the allow-count assertion fails, and passes an end-to-end stubbed PreToolUse/SubagentStart/SubagentStop regression test in tests/router-practical.test.mjs that fails on the parent commit with child-model-alias-unqualified and passes after the fix."
    check:
      command: node --test tests/router-practical.test.mjs tests/router-child-guard.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/router/probes/native.mjs
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: path
      ref: lib/router/children.mjs
    - kind: path
      ref: tests/helpers/practical-router.mjs
    - kind: path
      ref: tests/router-practical.test.mjs
    - kind: path
      ref: tests/router-child-guard.test.mjs
  outputs:
    - kind: path
      ref: lib/router/probes/native.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/router-practical.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/probes/native.mjs
      - tests/router-practical.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.139756, session: 7eb6580b-4d67-4145-9290-11210148adc0, usage: { input: 40, cache_creation: 75214, cache_read: 1421722, output: 12677 }, context_pct: 8.8 }
---

Running `orbit router requalify` against Claude fails with `Expected values to be strictly equal: 0 !== 1` in `lib/router/probes/native.mjs:123`.

Root cause confirmed from live requalify evidence (`guard.jsonl` + `claude-stdout.jsonl`): commit `ef5ccaa` (`T-MWZ0GD8QMW4F`) intentionally removed `'fable'` from `AGENT_ALIASES` in `lib/router/profiles.mjs:73-74` (`['opus', 'sonnet', 'haiku']`) because Claude Code's moving `fable` family alias drifted from 5.1 to 5.2. However, `lib/router/probes/native.mjs:69` builds its probe spec via `childSpec({ harness, mechanism, scope: ['input.txt'], ... })` from `tests/helpers/practical-router.mjs:86`, which defaults to `role: 'extract'`. On the `extraction` tier, the only Claude profile is `fable-low` (`claude-fable-5-1[1m]`), whose `agentAlias(...)` is `null`. When Claude invokes `Agent` for `orbit-child:one`, `nativeChild()` in `lib/router/children.mjs:561-570` denies it with `router: child-model-alias-unqualified`, leaving zero `allow` events in `guard.jsonl`, and `lib/router/probes/native.mjs:123` throws bare `0 !== 1` without printing the guard denial reasons.

Fix:
1. In `lib/router/probes/native.mjs`, import `agentAlias` from `../profiles.mjs`. For `harness === 'claude'`, pass `role: 'review'` in `childSpec(...)` (matching `tests/router-child-guard.test.mjs:15`, which selects `opus-high` with qualified alias `'opus'`), while keeping `harness === 'codex'` on its default `role: 'extract'` (`sol-low`).
2. For `mechanism === 'native'`, assert `agentAlias(choice.model)` is non-null right after `choice` is selected (before spawning `claude`), with a clear message naming `choice.profile` and `choice.model`.
3. On line 123 (`assert.equal(events.filter(e => e.decision === 'allow').length, 1, ...)`), include the formatted `events` (decision + reason) in the assertion message so any future guard denial surfaces its actual reason code instead of opaque `0 !== 1`.

Tests that prove it:
- Add a deterministic regression test in `tests/router-practical.test.mjs` next to the existing `nativeProbe` tests (lines 1144-1190) using a stub `claude` CLI (no live provider calls) that reads the hook config passed by `nativeProbe` (`--settings` / `guard.mjs` + `ORBIT_ROUTER_ASSIGNMENT`), invokes the PreToolUse guard for `orbit-child:missing` (expecting `deny` / `child-decision-missing`) and `orbit-child:one` (expecting `allow` with `updatedInput.model === 'opus'`), then invokes the `SubagentStart` and `SubagentStop` hooks with a transcript containing the `input.txt` marker. Confirm this test fails on the parent commit (reproducing `child-model-alias-unqualified`) and passes after the fix.
- Also assert a failure-mode case where the stub triggers only denied guard calls and `nativeProbe` throws an error message containing the recorded guard denial reason rather than bare `0 !== 1`.

## Root cause (recorded by the fixing agent)

Hypothesis: the probe's native child uses the default `extract` role, which routes to `fable-low`
(`claude-fable-5-1[1m]`). Fable has no qualified Agent alias, so the guard denies `orbit-child:one` and no `allow` event
is recorded. A stubbed client that drives the probe's own `--settings` hooks would confirm it if the guard's answer for
`orbit-child:one` is `child-model-alias-unqualified` naming a Fable model. An `allow`, or another reason, would refute it.

Reproduction (parent commit 67a8c04, regression test added first, fix not applied):
`node --test --test-name-pattern='^R1: (the|a) native Claude probe' tests/router-practical.test.mjs` failed both
new tests with `0 !== 1`. The stub's record of the guard answers was
`deny router: child-decision-missing ...` for `orbit-child:missing` and
`deny router: child-model-alias-unqualified: the assigned model "claude-fable-5-1[1m]" has no Agent alias qualified for its exact release`
for `orbit-child:one`. That confirms the hypothesis (`lib/router/probes/native.mjs:69` → `lib/router/children.mjs:561`).

Fix: the native probe requests its child with `role: 'review'`, which routes to `opus-high` (alias `opus`), while the
Codex probe keeps `extract`. It asserts `agentAlias(choice.model)` before spawning `claude`. The allow-count assertion
now names every recorded guard decision and reason. After the fix, both regression tests pass. The happy path goes end
to end through PreToolUse, SubagentStart and SubagentStop, with the receipt `confirmed` and `updatedInput.model === 'opus'`.

Siblings: none. `nativeProbe` is the only runtime caller that builds a native Claude child spec (`grep childSpec( lib ops plugin bin`).
