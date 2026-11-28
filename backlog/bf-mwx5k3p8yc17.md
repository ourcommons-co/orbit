---
id: BF-MWX5K3P8YC17
title: Report the unreadable gate-store line during activated routing
type: BF
kind: bugfix
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "When an automatic resolver has a current activation and its gate store ends in a torn line after passing records, it reports gate-store-unreadable with the line number, keeps G1 unavailable and refuses the automatic choice."
    check: { command: "grep -qF 'activated routing names an unreadable gate-store line' tests/router-gates.test.mjs && node --test --test-name-pattern='activated routing names an unreadable gate-store line' tests/router-gates.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: interface, ref: lib/router/gates.mjs storeGates }
    - { kind: fixture, ref: tests/helpers/practical-router.mjs fixtureActivation }
  outputs:
    - { kind: interface, ref: lib/router/launch-site.mjs activated gate-store diagnostic, ac: [AC1] }
  effects:
    writes: [lib/router/gates.mjs, lib/router/activation.mjs, lib/router/launch-site.mjs, tests/router-gates.test.mjs]
    changes: [cli-surface]
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1584)

Routing fields only. The spec said low and small, but three of its four writes are under lib/router/, which is on
the Router's high severity list: it is now `consequence: high`, `complexity: ordinary` (a small task is one a
cheap worker may take, and a high-consequence one is not) and a frontier tier hint. The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Its one check names its test and greps for it first; it fails today.

While tracing BF-MWX40RXLG9J8, a temporary project with a single malformed line in
`.orbit/router/gates.jsonl` reproduced `TypeError: warn is not a function` from
`activationGates(main, 'codex', null)`. The same call to `storeGates(main, harness)`
runs before the activation is applied. Its unreadable-line path calls a missing warning callback.
The automatic resolver already supplies a warning sink in its branch for projects without an activation.

Extend the torn-line resolver case in `tests/router-gates.test.mjs` using a current activation.
Prove the failure on the parent first. Check the reported file and line, the refused automatic
choice, and recovery after G1 is recorded again with current G2–G4 exceptions. Keep the rule
that records preceding an unreadable line no longer count. This task needs no live gate changes.
