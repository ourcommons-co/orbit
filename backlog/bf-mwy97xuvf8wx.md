---
id: BF-MWY97XUVF8WX
title: Hook envelopes can terminate shared harness version probes before enrollment or fallback
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A 7 second first Codex version read survives the configured durable-plan hook envelope; an explicit durable-plan fallback completes when a version probe times out. Named enclosing-hook regressions fail before the fix; bounded timeout failures leave no poisoned version cache.
    check:
      command: "grep -q 'a slow first Codex version read survives the durable-plan hook envelope' tests/durable-plan-codex-capability.test.mjs && node --test tests/durable-plan-codex-capability.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/harness-version.mjs }
  outputs:
    - { kind: path, ref: lib/durable-plan-codex-capability.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/hooks/hooks.json, ac: [AC1] }
  effects:
    writes: [ lib/durable-plan-codex-capability.mjs, plugin/hooks/hooks.json, tests/durable-plan-codex-capability.test.mjs ]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1584)

The spec block was complete. Two things changed.

AC1's check ran two whole test files, which pass today with nothing done; its text asks for "named enclosing-hook
regressions" but named none. It now requires the tests 'a slow first Codex version read survives the durable-plan
hook envelope' (tests/durable-plan-codex-capability.test.mjs) and 'Morse enrollment completes or falls back when a
version probe times out' (tests/morse-claude.test.mjs). It fails today.

The tier hint said standard beside a high consequence (it writes plugin/hooks/hooks.json); it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

The shared harness version probe permits 15 s, but Morse SessionStart hooks have a 15 s total envelope and Codex durable-plan generated hooks have only 5 s. A slow first launch can be killed by the outer hook before enrollment or a timeout fallback is returned. Align the hook and child latency budgets, with enclosing-hook regressions.


## Evidence and scope

Found during T-MWY2FDUHFAZW's sibling search. `hookConfiguration()` in lib/durable-plan-codex-capability.mjs emits `timeout: 5`, while plugin/hooks/hooks.json gives Morse SessionStart `timeout: 15`. Both enclose work that can spend 15 seconds reading the version alone. The direct discovery/enrollment tests do not enforce those provider hook envelopes. Investigate caller budgets and preserve bounded, best-effort behavior; do not change the shared bound to conceal the mismatch.

## Tests that prove it

- Reproduce with the actual configured enclosing timeout and a seven-second fixture executable, not just a direct function call.
- Inject a never-answering version probe and assert that the enclosing hook can report its fallback and finish enrollment without storing null as a successful cache entry.
- Run the regression on parent code first, record the cause and consult the routed design map before fixing it.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Do not recreate retired subsystems to satisfy historical examples.
