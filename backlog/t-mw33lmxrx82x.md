---
id: T-MW33LMXRX82X
title: "Router: the launch log carries the admission label and qualification authority"
kind: feature
status: DONE
owner: agent
stream: implement
points: 1
depends_on:
  - T-MW1QPL50NFJN
  - BF-MW33DBOAT759
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A launch line in `.orbit/router/launches.jsonl` from a decision file carrying `admission` and `qualification` holds both as the decision states them, so a launch of an `operator-exception` qualification is labelled `operator-exception` with its reference; a decision file with neither logs them as null, never as a gate or incumbent (T48)."
    check: { command: "node --test tests/router-launch-log.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's sentence on what a line of `launches.jsonl` holds names the admission label and the qualification's authority and reference."
    check: { command: "grep -q 'launches.jsonl.*authority' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/launch-log.mjs }
    - { kind: interface, ref: ".orbit/router/launches.jsonl", from: T-MW1QPL50NFJN }
  outputs:
    - { kind: path, ref: lib/router/launch-log.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC2] }
  effects:
    writes: [lib/router/launch-log.mjs, lib/router/launch-site.mjs, ops/dispatch_headless.mjs, tests/router-launch-log.test.mjs, docs/ROUTER.md]
    changes: [run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fe1d-3f6e-7dd3-a90e-ddfaff9a503c, usage: { input: 69133, cache_read: 726144, output: 4640 }, context_pct: 31.9 }
---

R22 and T48 in the [Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests)
say an `operator-exception` qualification is labelled in the decision, the inspection and the launch log. EN-MW2S37ACPR36
carries the label into the decision, `inspect()`, the stored assignment and the decision file `orbit plan route --out`
writes (`admission`, `qualification: { id, authority, reference }`). The launch log does not exist yet, and the fields
T-MW1QPL50NFJN lists for a line leave these two out. Without this, `orbit router report` cannot tell a granted model from a
proven one.

Add the two to the launch line at each site, read from the decision file with no new source. If T-MW1QPL50NFJN takes them
in itself, close this as done there.

Tests that prove it: each launch site over a stub harness and a decision file with and without the labels, asserting the
line written. Rollback: revert; the log simply has no label.

## Practical-routing amendment (2026-11-09)

Record exception authority and reference alongside provider, native effort and policy version. An activation exception is not passing empirical evidence.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Reconciliation, 2026-11-17

Read against main before building: AC1 looks shipped (`admission` and `qualification` are logged at lib/router/launch-log.mjs:88-89, tested in tests/router-launch-log.test.mjs:30). AC2 is open: its docs grep finds nothing.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on BF-MW33DBOAT759 for ordering only (both write lib/router/launch-site.mjs, ops/dispatch_headless.mjs and tests/router-launch-log.test.mjs). It needs none of that task's behaviour.

## Implementation reconciliation, 2026-11-21

The current main already copies admission and qualification from the decision in `launchRecord()`.
This task adds explicit T48 assertions through interactive, BATCH and headless launches, including absent labels,
and documents the fields beside provider, native effort and policy version. A malformed decision logs null labels.
Closure is proposed conditional on the final PR head's `ci-ok`; AC3 remains locally unset until CI supplies evidence.

Agent decision (2026-11-21, yolo): retain the existing shared launch-record implementation and complete its documentation and launch-site coverage. Why: current main already implements the requested fields without another source. Alternatives: duplicate label extraction in each launcher (rejected: creates divergent sources); close without added assertions (rejected: existing coverage does not prove labelled and unlabelled decision files at every launch site).
