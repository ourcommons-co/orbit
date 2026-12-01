---
id: BF-MWX5K3P8YC17
title: Report the unreadable gate-store line during activated routing
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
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
actuals: { model: gpt-6-astra, harness: codex, session: 01a23075-aa31-7842-8720-639fba0bc156, usage: { input: 48769, cache_read: 329344, output: 3913 }, context_pct: 24.2 }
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

## Reproduction and root-cause hypothesis

Parent: `4d6e8c229ac86e3e037aebba7d3af4aa6a8d01ab`. Before changing runtime code,
`node --test --test-name-pattern='activated routing names an unreadable gate-store line' tests/router-gates.test.mjs`
failed (exit 1): the resolver printed `launch-site: warn is not a function` instead of the file and line diagnostic.
The assertion failed at tests/router-gates.test.mjs:382.

Hypothesis: lib/router/gates.mjs:109 unconditionally calls its warning callback after readGates invalidates
records preceding a malformed line. lib/router/activation.mjs:201 omits that callback, and
lib/router/launch-site.mjs:209 and :211 both read activated gates. Passing a shared warning sink through
activationGates, allowing silent library reads, and reading activated gates once should confirm the hypothesis:
the same regression must report the exact file and line once, keep G1 missing, and recover only after a new G1.
If it still throws or recovers using the old G1, the hypothesis is refuted.

## Agent decisions

Agent decision (2026-12-01, yolo): Make the store warning sink optional and forward the resolver's existing sink through activationGates, reading activated gates once. Why: existing library callers omit the sink and must still return fail-closed gate evidence. Alternatives: require a sink at every caller (rejected: broadens the change to unrelated launch surfaces); log globally from storeGates (rejected: bypasses callers' diagnostic capture).

The operator-reviewed dispatch requires an open PR with green ci-ok; merge and auto-merge are withheld.

## Confirmed cause and verification

The regression passes after forwarding the warning sink through activationGates and supplying a no-op default
for library reads. The resolver reads activated gates once, so one launch emits one diagnostic. readGates and
effectiveActivationGates are unchanged: malformed lines still invalidate preceding records, and activation
exceptions never replace G1. Recording G1 again restores routing with current G2–G4 exceptions while preserving
the malformed bytes in the append-only store.

Sibling search: reviewed every storeGates and activationGates caller in lib/, ops/ and tests/. The omitted-sink
calls in activation preview, dispatch harness selection, children and unattended launch paths share this cause
and are covered by the optional sink; no independent out-of-scope defect was established.

AC1 passed with its exact check command. AC2 remains locally unset and is conditional on final-head ci-ok;
the full suite is not run locally, per AGENTS.md. Closure in this branch is proposed until CI and operator merge.

## Local affected-test result and found work

All 108 selected files ran: 2,884 tests, 2,871 passed, 13 failed. Twelve failures passed unchanged in isolated
rechecks (two mint deadline cases, seven PTY cases, drain fetch contention, a child-slot race and one cached
ledger dispatch). The remaining cached-dispatch test also fails with the parent runtime: it exceeds the existing
five-second dispatch bound. Captured separately as T-MX4EZPZJ22RV; no timeout or unrelated fixture was changed.
The new gate-store regression and its complete test file passed. Scan passed all 13 checks.

Agent decision (2026-12-01, yolo): Capture the independently reproduced cached-dispatch timeout as T-MX4EZPZJ22RV and keep its repair outside this fix. Why: the parent runtime fails identically and the assigned gate-store regression passes. Alternatives: widen the production timeout (rejected: changes routing policy without evidence); expand this PR into fixture reliability work (rejected: unrelated to the missing warning sink).
