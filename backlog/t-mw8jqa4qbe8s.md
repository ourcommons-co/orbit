---
id: T-MW8JQA4QBE8S
title: "Router: execute one persistent stronger recovery attempt"
status: DONE
owner: agent
stream: implement
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-09
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: Connect verified implementation failure to exactly one mapped stronger
      successor within the original grant. Persist the shared drain/router
      allowance, preserve branch, PR, diagnostics, acceptance and usage, fence
      the predecessor and refuse escalation for infrastructure, missing inputs,
      permission refusals, pending CI or exhausted budgets.
    check:
      command: node --test tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/ROUTER.md describes practical recovery behavior, its prerequisites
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
      ref: lib/router/attempts.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - lib/router/attempts.mjs
      - lib/router/completion.mjs
      - ops/dispatch_headless.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be4f-74a7-7781-9eb1-8e2e759afd1a, usage: { input: 434158, cache_read: 45713152, output: 75429 }, context_pct: 89.9 }
---

Connect verified implementation failure to exactly one mapped stronger successor within the original grant. Persist the shared drain/router allowance, preserve branch, PR, diagnostics, acceptance and usage, fence the predecessor and refuse escalation for infrastructure, missing inputs, permission refusals, pending CI or exhausted budgets.

Part of the operator-approved practical-routing implementation (2026-11-09). Reuse existing Router tasks for receipts, Mirror, spend reporting, child routing, concurrency and diagnostics; this task owns only the uncovered recovery work.

Implementation delivered by #1208, merge d224ae851dc2e78b09ce635d9cacfbc65b235ec0. Required ci-ok run 42563898145 passed for head 29e8afc82a5c99640c281cf63f676a612a083bf2; all three Ubuntu shards passed. The integrated local affected run passed 4,717 tests with one skip; the final fixture-only correction passed 130 tests. This task owns the implemented behavior, not operator activation. Remaining policy-specific live-provider qualification and operator activation belong to T-MW8JQAKLWJ1P; DeepSeek tool-cycle evidence belongs to T-MW8JQ8MQBBOG. Existing child ownership and receipt tasks retain their unfinished acceptance. Proposed closure is conditional on this reconciliation PR passing final-head ci-ok; AC3 remains unset locally.

Rollback: set router.mode to fixed for future launches; retain recorded attempts and unresolved paid reservations.
