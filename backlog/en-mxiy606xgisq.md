---
id: EN-MXIY606XGISQ
title: "Hash-chain Orbit's ledgers so a compromised worker cannot quietly rewrite history"
type: EN
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: "Trigger: a second operator, an untrusted worker class (third-party skills in drains), or any sign of ledger tampering. The bounded-worker task does most of this first."
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "launches.jsonl, attempts.jsonl and the yolo logs carry a running hash per row, and a verifier reports the first row whose hash breaks."
    check:
      command: "node --test tests/ledger-chain.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/DRAIN.md documents the chain and its verifier."
    check:
      command: "grep -q 'hash chain' docs/DRAIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/ledger-chain.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ledger-chain.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
  effects:
    writes: [lib/ledger-chain.mjs, tests/ledger-chain.test.mjs, docs/DRAIN.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Row 01-n12b (tamper-evident ledgers). Deferred with its trigger.

**Verified 2026-12-11.** No ledger is hash-chained, and workers run as the operator's user, so they can write ~/.orbit today.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
