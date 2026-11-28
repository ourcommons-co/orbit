---
id: T-MW8JQ8MQBBOG
title: "Router: add native DeepSeek execution profiles and worker homes"
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-09
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: Register DeepSeek Flash and Pro on Codex with dedicated provider homes and
      native none/low/high/max efforts. Prove a bounded tool-use cycle and
      provider/model/effort receipts without modifying the interactive Codex
      home.
    check:
      command: node --test tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/ROUTER.md describes practical DeepSeek behavior, its prerequisites
      and rollback with unknown evidence left unknown.
    check:
      command: grep -q 'Practical unattended routing' docs/ROUTER.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: Final-head ci-ok passes; record run id, head SHA and result in the PR
      body. Local suite-green stays unset.
    check:
      command: npm test
      expected_exit: 0
type: EN
kind: feature
spec:
  inputs:
    - kind: doc
      ref: docs/plans/model-routing.md
  outputs:
    - kind: interface
      ref: chain/harnesses.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - chain/harnesses.mjs
      - lib/router/launch.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
---

Register DeepSeek Flash and Pro on Codex with dedicated provider homes and native none/low/high/max efforts. Prove a bounded tool-use cycle and provider/model/effort receipts without modifying the interactive Codex home.

Part of the operator-approved practical-routing implementation (2026-11-09). Reuse existing Router tasks for receipts, Mirror, spend reporting, child routing, concurrency and diagnostics; this task owns only the uncovered DeepSeek work.

Implementation landed in #1208 (ci-ok 42563898145 passed at head 29e8afc82a5c99640c281cf63f676a612a083bf2). Native Codex 0.166.0 checks now pass real tool cycles for Flash none/low and v4 Pro high/max with exact provider/model/effort receipts and unchanged operator configuration. See docs/plans/model-routing-checkpoint-handoff.md, landed implementation section. The rollout fix adds the required catalogue field and narrowly migrates the exact generated previous schema. Proposed closure is conditional on final-head CI for this reconciliation; AC3 remains unset locally. Broader native child/recovery qualification belongs to T-MW8JQAKLWJ1P and the existing child tasks.

Rollback: set router.mode to fixed for future launches; retain recorded attempts and unresolved paid reservations.
