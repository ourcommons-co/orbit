---
id: T-MWITGRNSMIV7
title: "Test a routed headless parent end to end: activation, registered parent and its brief's delegation section"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MWIJUJ0841W7
  - T-MWINU9DKL4C8
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A test helper writes a practical-policy activation (as tests/helpers/practical-router.mjs practicalFixture does) into the headless dispatch fixture of tests/router-dispatch-decision.test.mjs, with stand-in harnesses that answer --version with the activation's builds and a routed decision for a granted profile. A test runs `dispatch_headless.mjs launch` through it and asserts run.json names `router_parent`, the parent file exists with owner attached, and brief.md ends with the 'Delegating read-only sub-work' section; the same launch with no activation has neither."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's launch-site or test notes name the end-to-end routed-parent test."
    check: { command: "grep -q 'tests/router-dispatch-decision.test.mjs' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs }
    - { kind: path, ref: tests/helpers/practical-router.mjs }
  outputs:
    - { kind: path, ref: tests/router-dispatch-decision.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC2] }
  effects:
    writes: [tests/router-dispatch-decision.test.mjs, tests/helpers/practical-router.mjs, docs/ROUTER.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a20144-3be1-73e1-9736-9101f00758e9, usage: { input: 82809, cache_read: 1915008, output: 9397 }, context_pct: 36.7 }
---

Found while building T-MWIJUJ0841W7. No test runs a routed headless launch with a practical-policy activation, which
is the only case where ops/dispatch_headless.mjs registers a Router parent (`activation && result.routed`), so the
parent registration and the delegation section it now appends to brief.md are tested only at unit level
(`delegationBrief` in tests/router-child-request.test.mjs). The existing headless fixture routes from a gate file
with no activation, and its stand-in harnesses do not answer `--version`, so the activation's build checks fail.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on T-MWINU9DKL4C8 for ordering only (lane order). It needs none of that task's behaviour.

AC2's check greps for the test file's path since 2026-11-21: the phrase 'routed headless parent' was already in docs/ROUTER.md (the delegation brief), so the old check passed before any work.

Agent decision (2026-11-22, yolo): run the same granted Claude profile in two scratch projects and publish the activation record only for the positive case. Why: both launches must route successfully to isolate what grants parent authority. Alternatives: use a fixed-mode control (rejected: routing would also change); reuse the activated run's worktree (rejected: its parent and recovery records would carry over).
