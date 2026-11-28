---
id: T-MW8JQ94TJESY
title: "Router: cover unattended launchers with one routing interface"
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
    text: Route headless/drain, BATCH units and background turns, scheduled
      Einstein, unattended review and design-map maintenance through one
      interface. Preserve role restrictions, explicit overrides, engine
      snapshots and interactive behavior; integrate the existing child tasks
      rather than replacing them.
    check:
      command: node --test tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/ROUTER.md describes practical unattended behavior, its prerequisites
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
      ref: lib/router/unattended.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - lib/router/unattended.mjs
      - lib/router/dispatch.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be4f-74a7-7781-9eb1-8e2e759afd1a, usage: { input: 433463, cache_read: 45481728, output: 75291 }, context_pct: 89.6 }
---

Route headless/drain, BATCH units and background turns, scheduled Einstein, unattended review and design-map maintenance through one interface. Preserve role restrictions, explicit overrides, engine snapshots and interactive behavior; integrate the existing child tasks rather than replacing them.

Part of the operator-approved practical-routing implementation (2026-11-09). Reuse existing Router tasks for receipts, Mirror, spend reporting, child routing, concurrency and diagnostics; this task owns only the uncovered unattended work.

Implementation delivered by #1208, merge d224ae851dc2e78b09ce635d9cacfbc65b235ec0. Required ci-ok run 42563898145 passed for head 29e8afc82a5c99640c281cf63f676a612a083bf2; all three Ubuntu shards passed. The integrated local affected run passed 4,717 tests with one skip; the final fixture-only correction passed 130 tests. This task owns the implemented behavior, not operator activation. Remaining policy-specific live-provider qualification and operator activation belong to T-MW8JQAKLWJ1P; DeepSeek tool-cycle evidence belongs to T-MW8JQ8MQBBOG. Existing child ownership and receipt tasks retain their unfinished acceptance. Proposed closure is conditional on this reconciliation PR passing final-head ci-ok; AC3 remains unset locally.

Rollback: set router.mode to fixed for future launches; retain recorded attempts and unresolved paid reservations.
