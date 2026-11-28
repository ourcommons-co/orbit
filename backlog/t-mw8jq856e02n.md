---
id: T-MW8JQ856E02N
title: "Router: use bounded Jev advice for unresolved complexity"
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-09
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Use the System One client with the routing rubric for unresolved
      complexity only: one request, five seconds, cached by task, policy and
      model, confidence 0.8 and margin 0.2. Missing credentials, malformed
      output, insufficient information and timeout keep the capable default."
    check:
      command: node --test tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/ROUTER.md describes practical advice behavior, its prerequisites and
      rollback with unknown evidence left unknown.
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
      ref: lib/router/advice.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - lib/router/advice.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be4f-74a7-7781-9eb1-8e2e759afd1a, usage: { input: 433463, cache_read: 45481728, output: 75291 }, context_pct: 89.6 }
---

Use the System One client with the routing rubric for unresolved complexity only: one request, five seconds, cached by task, policy and model, confidence 0.8 and margin 0.2. Missing credentials, malformed output, insufficient information and timeout keep the capable default.

Part of the operator-approved practical-routing implementation (2026-11-09). Reuse existing Router tasks for receipts, Mirror, spend reporting, child routing, concurrency and diagnostics; this task owns only the uncovered advice work.

Implementation delivered by #1208, merge d224ae851dc2e78b09ce635d9cacfbc65b235ec0. Required ci-ok run 42563898145 passed for head 29e8afc82a5c99640c281cf63f676a612a083bf2; all three Ubuntu shards passed. The integrated local affected run passed 4,717 tests with one skip; the final fixture-only correction passed 130 tests. This task owns the implemented behavior, not operator activation. Remaining policy-specific live-provider qualification and operator activation belong to T-MW8JQAKLWJ1P; DeepSeek tool-cycle evidence belongs to T-MW8JQ8MQBBOG. Existing child ownership and receipt tasks retain their unfinished acceptance. Proposed closure is conditional on this reconciliation PR passing final-head ci-ok; AC3 remains unset locally.

Rollback: set router.mode to fixed for future launches; retain recorded attempts and unresolved paid reservations.
