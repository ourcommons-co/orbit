---
id: EN-MXIY60G1FQE7
title: "Carry budget state, risk level and authorising principal in the continuation note"
type: EN
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: "Trigger: phase-split dispatch (plan, implement, fix as separate sessions) or a human-agent handoff mid-task."
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "The continuation note a follow-on session receives names its remaining budget, the task's consequence and who authorised the drain."
    check:
      command: "node --test tests/continuation-fields.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/DRAIN.md documents the three fields."
    check:
      command: "grep -q 'authorising principal' docs/DRAIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/state-record.mjs, ac: [AC1] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC1] }
    - { kind: path, ref: tests/continuation-fields.test.mjs, ac: [AC1] }
  effects:
    writes: [lib/state-record.mjs, ops/drain.mjs, tests/continuation-fields.test.mjs]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n15 (handoff fields). Deferred with its trigger: a worker does not need them while each task is one session.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
