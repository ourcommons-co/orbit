---
id: T-MWIJUJ0841W7
title: Tell a routed headless parent it may delegate read-only sub-work to Router children
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MWIJUIRWORYB
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`delegationBrief` (lib/router/children.mjs) renders a 'Delegating read-only sub-work' section: when delegating is worth it (bounded extraction, summarising, investigation over named paths), the grant's child count, `orbit router child template`, `orbit router child run`, the exit codes (0 accepted, 3 held) and how to read the result, read-only contracts only, and that a child's answer is evidence. tests/router-child-request.test.mjs asserts its content and that every command it names is one ops/router.mjs accepts."
    check: { command: "node --test tests/router-child-request.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "ops/dispatch_headless.mjs appends the section to the run's brief.md after it registers the parent and before the monitor starts the session from that file, only when a parent was registered and the harness is not Mirror (whose turn is prepared earlier). The end-to-end test of a routed headless parent needs an activation fixture the suite lacks; it is T-MWITGRNSMIV7."
    check: { command: "grep -q 'delegationBrief' ops/dispatch_headless.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "For a Claude parent the section also gives the native rule (`mechanism: native`, `orbit router child request`, the Agent description `orbit-child:<key>`, the prompt equal to the contract summary) and states that other Agent calls are denied while the launch is routed; for a Codex parent it names managed children only. tests/router-child-request.test.mjs asserts both."
    check: { command: "node --test tests/router-child-request.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md says a routed headless parent's brief carries the delegation section and what it contains."
    check: { command: "grep -q 'Delegating read-only sub-work' docs/ROUTER.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/router/children.mjs }
  outputs:
    - { kind: path, ref: lib/router/children.mjs, ac: [AC1, AC3] }
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
  effects:
    writes: [ops/dispatch_headless.mjs, lib/router/children.mjs, docs/ROUTER.md, tests/router-child-request.test.mjs]
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 41.848196, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 784, cache_creation: 1252911, cache_read: 133454758, output: 256541 }, context_pct: 61.3 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

Four routed headless parents in orbit-dev (`.orbit/router/parents/*.json`, 2026-11-10 to 11-13) each had a grant for
two children and used none. No brief, skill or help text tells an agent that `orbit router child request|run` or
`orbit-child:<key>` exist; they appear only in code and docs/ROUTER.md. The brief is built before dispatch decides the
route (`_task_brief` in ops/agents.zsh, ops/task_brief.mjs), so task_brief can't know the session will be a parent;
dispatch_headless can, after `registerParent`.

The section is only useful once a parent can read a child's result (T-MWIJUIRWORYB). The native rule for Claude
parents depends on read-only enforcement (T-MWIJUIHEA218); until that lands, name managed children only.

Agent decision (2026-11-16, yolo): append the section to brief.md after the parent is registered instead of moving registration before the brief is written. Why: the monitor reads brief.md when it starts the session, which is after registration, so appending keeps the existing launch order and its recovery and attempt bookkeeping untouched. Alternatives: register the parent before brief.md is written (rejected: reorders admission, attempt and assignment writes for no gain); build the section into ops/task_brief.mjs (rejected: the brief is assembled before routing decides whether there is a parent)

Agent decision (2026-11-16, yolo): test the section at unit level and mint the end-to-end routed-parent test as T-MWITGRNSMIV7. Why: no fixture runs a routed headless launch under a practical-policy activation, and building one (activation, version-answering harness stubs, a routed decision for a granted profile) is its own task. Alternatives: build the fixture here (rejected: doubles this change's scope); leave the wiring untested and unrecorded (rejected: hides the gap)

Found work: T-MWITGRNSMIV7, test a routed headless parent end to end.
Found work: BF-MWITONUOGFG9, the Codex trust case fails on unchanged main against codex-cli 0.169.0 (local only; CI skips it).
